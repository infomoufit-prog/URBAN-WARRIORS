export async function runSepaAutoSandbox({clubId,execute=false,limit=3,rpc,stripe}) {
 const candidates=await rpc('app_sepa_auto_sandbox_candidates_r298',{p_club_id:clubId,p_fee_id:null,p_limit:limit});
 const rows=Array.isArray(candidates)?candidates:[];
 const totals={eligible:rows.length,submitted:0,skipped:0,needs_review:0};
 if(!execute)return totals;
 for(const row of rows){
   let claim;
   try{
     if(!/^acct_[A-Za-z0-9]+$/.test(row.stripe_account_id)||!/^mandate_[A-Za-z0-9]+$/.test(row.stripe_mandate_id)){totals.skipped++;continue;}
     const remote=await stripe('mandates/'+row.stripe_mandate_id,'GET',{},row.stripe_account_id);
     if(remote?.livemode!==false||remote.id!==row.stripe_mandate_id||remote.status!=='active'||remote.type!=='multi_use'||remote.payment_method!==row.stripe_payment_method_id){totals.skipped++;continue;}
     claim=await rpc('app_sepa_auto_sandbox_claim_r298',{p_club_id:clubId,p_fee_id:row.fee_id,p_mandate_id:row.mandate_id});
     if(!claim){totals.skipped++;continue;}
     if(claim.club_id!==clubId||claim.fee_id!==row.fee_id||claim.stripe_account_id!==row.stripe_account_id||claim.stripe_mandate_id!==remote.id||
       claim.stripe_payment_method_id!==remote.payment_method||claim.currency!=='eur'||!Number.isSafeInteger(claim.amount_minor)||claim.amount_minor<1)throw Error('sandbox_claim_mismatch');
     const intent=await stripe('payment_intents','POST',{
       amount:claim.amount_minor,currency:'eur',customer:claim.stripe_customer_id,payment_method:claim.stripe_payment_method_id,
       confirm:true,off_session:true,'payment_method_types[0]':'sepa_debit',mandate:claim.stripe_mandate_id,
       'metadata[attempt_id]':claim.attempt_id,'metadata[kind]':'club_fee','metadata[payment_method]':'sepa_debit','metadata[fee_id]':claim.fee_id
     },claim.stripe_account_id,{idempotencyKey:'kombax-sepa-auto-sandbox-'+claim.attempt_id});
     if(intent?.livemode!==false||!/^pi_[A-Za-z0-9]+$/.test(intent?.id||''))throw Error('sandbox_intent_mismatch');
     const sent=['processing','succeeded'].includes(intent.status);
     const saved=await rpc('app_sepa_auto_sandbox_record_r298',{p_club_id:clubId,p_attempt_id:claim.attempt_id,p_pi:intent.id,p_state:sent?'submitted':'needs_review'});
     if(saved!==true)throw Error('sandbox_result_not_recorded');
     if(sent)totals.submitted++;else totals.needs_review++;
   }catch{
     totals.needs_review++;
     // The quota remains reserved when transport or confirmation is uncertain, so another run cannot debit it again.
     if(claim?.attempt_id)await rpc('app_sepa_auto_sandbox_record_r298',{p_club_id:clubId,p_attempt_id:claim.attempt_id,p_pi:null,p_state:'needs_review'}).catch(()=>null);
   }
 }
 return totals;
}
