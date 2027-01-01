// Real disposable PostgreSQL only. No DB URL, no production or actual identities.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openIsolatedPg} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Requires pinned embedded PG; never remote');
const source=await fs.readFile(new URL('../../supabase/deploy/core_2027_owner_commercial_operations_REVIEW.sql',import.meta.url),'utf8');
const fixture=await fs.readFile(new URL('./owner-commercial-operations-fixture.sql.reference',import.meta.url),'utf8');
const undo=await fs.readFile(new URL('../../supabase/rollbacks/core_2027_owner_commercial_operations_DISABLE_REVIEW.sql',import.meta.url),'utf8');
const {db,secondConnection:other}=await openIsolatedPg({label:'kx-owner-commercial-operations'});
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const ok=a=>{assert.ok(a);n++};const deny=async(p,re)=>{await assert.rejects(p,re);n++};
const auth=async(c,uid=U(1),aal='aal2',live=true,owner=true,admin=true)=>c.query("select set_config('kx.uid',$1,false),set_config('kx.aal',$2,false),set_config('kx.live',$3,false),set_config('kx.owner',$4,false),set_config('kx.admin',$5,false)",[uid,aal,String(live),String(owner),String(admin)]);
const read=async(c,type='club',id=U(10))=>(await c.query('select public.app_kx_owner_commercial_operations_read_review($1,$2) r',[type,id])).rows[0].r;
const decide=async(c,a)=>(await c.query('select public.app_kx_owner_commercial_operations_decide_review($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) r',a)).rows[0].r;
const args=(type,id,kind,row,decision,req,ack=false)=>[type,id,kind,row.id,row.revision,decision,'Comprobación de contrato aislada',U(req),true,ack];
const pick=(data,key,id)=>data[key].find(r=>r.id===U(id));
try{
 await db.exec(fixture);
 await db.query("insert into public.kombax_platform_admins values($1,true,'owner'),($2,true,'admin')",[U(1),U(2)]);
 await db.query("insert into public.clubes values($1,'Club uno',true,'enterprise'),($2,'Club dos',true,'premium'),($3,'Club inactivo',false,'club')",[U(10),U(11),U(12)]);
 await db.query("insert into public.perfiles_kombax_directos values($1,'federacion','activo','verificado','verified','normal','Fed QA','federation'),($2,'marca','activo','verificado','verified','normal','Marca QA','brand_growth'),($3,'federacion','borrador','no_iniciada','draft','normal','Fed pendiente',null),($4,'competidor','activo','verificado','verified','normal','Comp',null)",[U(20),U(21),U(22),U(23)]);
 for(const [id,t,subject,state] of [[30,'club',10,'borrador'],[31,'club',11,'publicado'],[32,'perfil_directo',20,'publicado'],[33,'perfil_directo',21,'borrador'],[34,'perfil_directo',22,'borrador'],[35,'club',12,'borrador'],[36,'club',11,'cancelado']]){
  await db.query("insert into public.kombax_eventos_publicos values($1,$2,$3,30,'none',false,now()+interval '1 day',$4,$5,$6,null)",[U(id),'Evento QA '+id,state,t,t==='club'?U(subject):null,t==='perfil_directo'?U(subject):null]);
  if(id!==32)await db.query("insert into kombax_commercial.service_access(id,subject_type,subject_id,service_code,status,source) values($1,'event',$2,'events_ticketing','requested','user_request')",[U(id+10),U(id)]);
 }
 // Independent entitlement and one separate non-ticket service excluded from the selected projection.
 await db.query("insert into kombax_commercial.entitlements_r64(subject_type,subject_id,entitlement_code,status,scope_id) values('event',$1,'EVENT_TICKETING','active',$1)",[U(31)]);
 await db.query("insert into kombax_commercial.service_access(id,subject_type,subject_id,service_code,status,source) values($1,'event',$2,'content_promotion','requested','user_request')",[U(99),U(30)]);
 for(const [provider,app,t,sub,status,ready] of [[50,60,'club',10,'submitted',false],[51,61,'club',11,'verified',true],[52,62,'federacion',20,'draft',false],[53,63,'marca',21,'submitted',true],[54,64,'federacion',22,'submitted',false]]){
  await db.query("insert into public.kombax_showcase_marcas(id,nombre,estado,verificada,sujeto_tipo,club_id,perfil_directo_id,fixture_policy,fixture_base,fixture_compliance) values($1,$2,'publicada',$3,$4,$5,$6,$3,$3,$3)",[U(provider),'Escaparate QA '+provider,ready,t,t==='club'?U(sub):null,t==='club'?null:U(sub)]);
  await db.query("insert into kombax_marketplace.seller_applications(id,provider_id,status,compliance_statement,marketplace_statement) values($1,$2,$3,$4,$4)",[U(app),U(provider),status,ready]);
 }
 await db.exec(source);
 eq((await db.query("select has_function_privilege('authenticated','public.app_kx_owner_commercial_operations_read_review(text,uuid)','execute') a,has_function_privilege('anon','public.app_kx_owner_commercial_operations_read_review(text,uuid)','execute') b,has_schema_privilege('authenticated','kx_owner_commercial_operations_review','usage') c,has_table_privilege('authenticated','kx_owner_commercial_operations_review.audit','select') d")).rows[0],{a:true,b:false,c:false,d:false});
 await db.exec('set role authenticated');await other.query('set role authenticated');
 await auth(db,U(2),'aal2',true,false,true);await deny(read(db),/OWNER_AAL2_REQUIRED/);
 await auth(db,U(1),'aal1');await deny(read(db),/OWNER_AAL2_REQUIRED/);
 await auth(db,U(1),'aal2',false);await deny(read(db),/OWNER_AAL2_REQUIRED/);
 await auth(db);await auth(other);
 await deny(read(db,'direct_profile',U(23)),/OWNER_COMMERCIAL_SUBJECT_INVALID/);
 let a=await read(db),row=pick(a,'ticketing',40),seller=pick(a,'sellers',60);
 eq(a.gate_enabled,false);eq(a.ticketing.length,1);eq(a.sellers.length,1);eq(row.included_by_plan,true);eq(row.commercial_access_effective,true);
 eq(row.paid_status,'unconfirmed');eq(row.checkout_ready,'not_checked');eq(seller.selling_ready,false);
 ok(!JSON.stringify(a).includes('Escaparate QA 51'));ok(!JSON.stringify(a).includes('Evento QA 31'));
 let fed=await read(db,'direct_profile',U(20));eq(fed.ticketing.length,0);eq(fed.sellers[0].id,U(62));let brand=await read(db,'direct_profile',U(21));eq(brand.ticketing[0].id,U(43));eq(brand.sellers[0].id,U(63));
 let pending=await read(db,'direct_profile',U(22));eq(pending.ticketing[0].commercial_access_effective,null);
 await deny(decide(db,args('club',U(10),'ticketing',row,'active',100,true)),/OWNER_COMMERCIAL_REVIEW_OFF/);
 await db.exec('reset role');await db.exec('update kx_owner_commercial_operations_review.gate set enabled=true where singleton');await db.exec('set role authenticated');
 await deny(decide(db,args('club',U(11),'ticketing',row,'active',101,true)),/OWNER_COMMERCIAL_SCOPE/);
 await deny(decide(db,args('club',U(11),'seller',seller,'suspended',102)),/OWNER_COMMERCIAL_SCOPE/);
 await deny(decide(db,args('club',U(10),'ticketing',{...row,revision:'stale'},'active',103,true)),/OWNER_COMMERCIAL_STALE/);
 await deny(decide(db,args('club',U(10),'ticketing',row,'active',104,false)),/OWNER_COMMERCIAL_ACTIVATION_NEEDS_REVIEW/);
 await deny(decide(db,args('direct_profile',U(22),'ticketing',pending.ticketing[0],'active',105,true)),/OWNER_COMMERCIAL_ACTIVATION_NEEDS_REVIEW/);
 let inactive=await read(db,'club',U(12));await deny(decide(db,args('club',U(12),'ticketing',inactive.ticketing[0],'active',106,true)),/OWNER_COMMERCIAL_ACTIVATION_NEEDS_REVIEW/);
 let second=await read(db,'club',U(11));await deny(decide(db,args('club',U(11),'ticketing',pick(second,'ticketing',46),'active',107,true)),/OWNER_COMMERCIAL_ACTIVATION_NEEDS_REVIEW/);
 const activation=args('club',U(10),'ticketing',row,'active',108,true);
 let pair=await Promise.all([decide(db,activation),decide(other,activation)]);
 eq(pair.map(x=>x.reused).sort(),[false,true]);eq(pair[0].data.status,'active');eq(pair[0].billing_activation_performed,false);eq(pair[0].verification_performed,false);
 await deny(decide(db,[...activation.slice(0,5),'cancelled',...activation.slice(6)]),/OWNER_COMMERCIAL_REQUEST_CONFLICT/);
 await deny(decide(db,args('club',U(10),'ticketing',row,'suspended',109)),/OWNER_COMMERCIAL_STALE/);
 row=pick(await read(db),'ticketing',40);let suspended=await decide(db,args('club',U(10),'ticketing',row,'suspended',110));
 eq(suspended.data.status,'suspended');eq(suspended.data.commercial_access_effective,true);eq(suspended.data.included_by_plan,true);eq(suspended.data.ticketing_configured,false);
 let otherTicket=pick(second,'ticketing',41);let upgraded=await decide(db,args('club',U(11),'ticketing',otherTicket,'active',111,true));eq(upgraded.data.independent_entitlement,true);
 let down=await decide(db,args('club',U(11),'ticketing',upgraded.data,'suspended',112));eq(down.data.commercial_access_effective,true);eq(down.data.independent_entitlement,true);
 await deny(decide(db,args('club',U(10),'seller',seller,'verified',113)),/OWNER_COMMERCIAL_SELLER_TRANSITION/);
 let review=await decide(db,args('club',U(10),'seller',seller,'needs_information',114));eq(review.data.status,'needs_information');eq(review.data.selling_ready,false);
 await deny(decide(db,args('direct_profile',U(20),'seller',fed.sellers[0],'under_review',115)),/OWNER_COMMERCIAL_SELLER_TRANSITION/);
 let brandseller=brand.sellers[0];await deny(decide(db,args('direct_profile',U(21),'seller',brandseller,'verified',116)),/OWNER_COMMERCIAL_SELLER_TRANSITION/);
 let verified=pick(second,'sellers',61);let limited=await decide(db,args('club',U(11),'seller',verified,'suspended',117));eq(limited.data.status,'suspended');eq(limited.data.selling_ready,false);eq(limited.verification_performed,false);
 await db.exec('reset role');await other.query('reset role');
 eq((await db.query('select count(*)::int n from kx_owner_commercial_operations_review.audit')).rows[0].n,6);
 eq((await db.query('select count(*)::int n from kombax_commercial.service_events')).rows[0].n,4);
 eq((await db.query('select count(*)::int n from kombax_marketplace.seller_events')).rows[0].n,2);
 eq((await db.query('select count(*)::int n from kombax_payments.connected_accounts')).rows[0].n,0);
 eq((await db.query("select count(*)::int n from public.kombax_eventos_publicos where ticketing_enabled")).rows[0].n,0);
 // Emergency rollback serializes with already-running gate SHARE lock, retains all auditing.
 await db.exec('begin');await db.exec('select enabled from kx_owner_commercial_operations_review.gate where singleton for share');
 let waiting=false;const disabling=other.query(undo).then(()=>{waiting=true;});await new Promise(r=>setTimeout(r,150));eq(waiting,false);await db.exec('commit');await disabling;eq(waiting,true);
 eq((await db.query('select enabled from kx_owner_commercial_operations_review.gate')).rows[0].enabled,false);
 eq((await db.query("select has_function_privilege('authenticated','public.app_kx_owner_commercial_operations_read_review(text,uuid)','execute') a")).rows[0].a,false);
 eq((await db.query('select count(*)::int n from kx_owner_commercial_operations_review.audit')).rows[0].n,6);
 console.log('PASS '+n+' native scoped commercial review checks; AAL2, subject isolation, idempotency, exact legacy bodies, legal verification denied, no payment or config mutation, rollback race');
}finally{await db.close()}
