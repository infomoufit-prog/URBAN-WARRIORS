import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {authenticatedUser,cors,env,json,safeError,serviceRpc,stripe} from '../_shared/stripe.ts';
import {configuredStripeMode} from '../_shared/stripe-environment-handler.ts';

function assertShowcaseSession(session:any,prepared:any,mode:boolean|null){
  if(mode===null||session?.livemode!==mode||session?.amount_total!==Number(prepared.amount_minor)||String(session?.currency||'').toLowerCase()!==String(prepared.currency||'').toLowerCase())throw new Error('SHOWCASE_SESSION_MODE_OR_AMOUNT_MISMATCH');
}

function assertEventSession(session:any,prepared:any,mode:boolean|null,expiry:number,tierId:string){
  const validId=/^cs_[A-Za-z0-9_]+$/.test(String(session?.id||''));
  const pi=session?.payment_intent;
  if(mode===null||session?.livemode!==mode||session?.amount_total!==Number(prepared.amount_minor)||String(session?.currency||'').toLowerCase()!==String(prepared.currency||'').toLowerCase()||session?.mode!=='payment'||session?.expires_at!==expiry||!validId||
    (prepared.stripe_checkout_session_id&&session.id!==prepared.stripe_checkout_session_id)||
    session?.metadata?.attempt_id!==String(prepared.attempt_id)||session?.metadata?.kind!=='event_ticket'||
    String(session?.metadata?.ticket_category_id||'')!==tierId||
    (pi!=null&&(typeof pi!=='string'||!/^pi_[A-Za-z0-9_]+$/.test(pi))))throw new Error('EVENT_SESSION_MODE_OR_AMOUNT_MISMATCH');
}

const validUuid=(value:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const SUPPORTED_LOCALES=new Set(['es','en','fr','pt','it','de','th','fil']);
const STRIPE_LOCALE:Record<string,string>={es:'es',en:'en',fr:'fr',pt:'pt',it:'it',de:'de',th:'th',fil:'fil'};
const CHECKOUT_COPY:Record<string,{ticket:string;fee:string;payment:string;soldBy:string}>={
  es:{ticket:'Entrada KOMBAX Events',fee:'Gastos de gestión KOMBAX',payment:'Pago KOMBAX',soldBy:'Vendido por'},
  en:{ticket:'KOMBAX Events ticket',fee:'KOMBAX service fee',payment:'KOMBAX payment',soldBy:'Sold by'},
  fr:{ticket:'Billet KOMBAX Events',fee:'Frais de service KOMBAX',payment:'Paiement KOMBAX',soldBy:'Vendu par'},
  pt:{ticket:'Bilhete KOMBAX Events',fee:'Taxa de serviço KOMBAX',payment:'Pagamento KOMBAX',soldBy:'Vendido por'},
  it:{ticket:'Biglietto KOMBAX Events',fee:'Commissione di servizio KOMBAX',payment:'Pagamento KOMBAX',soldBy:'Venduto da'},
  de:{ticket:'KOMBAX Events-Ticket',fee:'KOMBAX-Servicegebühr',payment:'KOMBAX-Zahlung',soldBy:'Verkauft von'},
  th:{ticket:'บัตร KOMBAX Events',fee:'ค่าบริการ KOMBAX',payment:'การชำระเงิน KOMBAX',soldBy:'จำหน่ายโดย'},
  fil:{ticket:'KOMBAX Events ticket',fee:'KOMBAX service fee',payment:'KOMBAX payment',soldBy:'Ibinebenta ni'}
};
function normalizeLocale(value:unknown){const raw=String(value||'').trim().toLowerCase().replace('_','-');const base=raw.split('-')[0];return SUPPORTED_LOCALES.has(raw)?raw:SUPPORTED_LOCALES.has(base)?base:'es';}

Deno.serve(async(request:Request)=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(request.method!=='POST')return json(405,{ok:false,error:'method_not_allowed'});
  const cfg=env();if(!cfg.supabaseUrl||!cfg.publishableKey||!cfg.secretKey||!cfg.stripeConnectKey||!cfg.appUrl)return json(503,{ok:false,error:'connect_not_configured'});
  const user=await authenticatedUser(request);if(!user?.id)return json(401,{ok:false,error:'auth_required'});
  let body:any={};try{body=await request.json()}catch{return json(400,{ok:false,error:'invalid_json'})}
  const requestedKind=String(body.kind||''),isShowcaseCart=requestedKind==='showcase_cart';
  const kind=isShowcaseCart?'showcase_order':requestedKind,referenceId=String(body.reference_id||''),requestId=String(body.request_id||crypto.randomUUID());
  const tierId=kind==='event_ticket'?String(body.ticket_category_id||'').trim():'';
  if(tierId&&!validUuid(tierId))return json(400,{ok:false,error:'invalid_ticket_category'});
  const requestedTicketQty=Number(body.quantity??1);
  if(kind==='event_ticket'&&(!Number.isInteger(requestedTicketQty)||requestedTicketQty<1||requestedTicketQty>20))return json(400,{ok:false,error:'invalid_ticket_quantity'});
  const items=Array.isArray(body.items)?body.items.map((x:any)=>({product_id:String(x?.product_id||''),quantity:Math.max(1,Math.min(100,Math.floor(Number(x?.quantity)||1))),variant:x?.variant&&typeof x.variant==='object'&&!Array.isArray(x.variant)?x.variant:null})):[];
  const userLocale=normalizeLocale(body.user_locale),copy=CHECKOUT_COPY[userLocale]||CHECKOUT_COPY.es;
  if(!['club_fee','showcase_order','event_ticket'].includes(kind)||!validUuid(requestId))return json(400,{ok:false,error:'invalid_checkout'});
  if(isShowcaseCart){if(items.length<1||items.length>50||JSON.stringify(items).length>100000||items.some((x:any)=>!validUuid(String(x?.product_id||''))))return json(400,{ok:false,error:'invalid_cart'});}
  else if(!validUuid(referenceId))return json(400,{ok:false,error:'invalid_checkout'});
  try{
    if(kind==='showcase_order'||kind==='event_ticket'){
      await serviceRpc('app_kombax_checkout_adult_gate_r629',{p_actor_id:user.id,p_kind:kind});
    }
    if(kind==='showcase_order'){
      const productIds=isShowcaseCart?[...new Set(items.map((x:any)=>String(x.product_id)))]:[referenceId];
      for(const productId of productIds)await serviceRpc('app_showcase_checkout_gate_r627',{p_actor_id:user.id,p_product_id:productId});
    }
    if(kind==='event_ticket'){
      await serviceRpc('app_event_ticket_checkout_gate_r628',{p_actor_id:user.id,p_event_id:referenceId});
    }
    const prepared=isShowcaseCart
      ?await serviceRpc('app_stripe_checkout_prepare_cart_internal_r83',{p_actor_id:user.id,p_items:items,p_request_id:requestId})
      :kind==='event_ticket'&&tierId
        ?await serviceRpc('app_stripe_checkout_prepare_ticket_category_r266',{p_actor_id:user.id,p_event_id:referenceId,p_category_id:tierId,p_quantity:requestedTicketQty,p_request_id:requestId})
        :await serviceRpc('app_stripe_checkout_prepare_internal_v259',{p_actor_id:user.id,p_kind:kind,p_reference_id:referenceId,p_quantity:Number(body.quantity||1),p_request_id:requestId});
    const account=String(prepared.stripe_account_id||'');
    if(!/^acct_[A-Za-z0-9]+$/.test(account))throw new Error('CONNECTED_ACCOUNT_REQUIRED');
    const showcaseMode=kind==='showcase_order'?configuredStripeMode(cfg.stripeConnectKey):null;
    if(kind==='showcase_order'){
      if(showcaseMode===null||String(prepared.currency||'').toLowerCase()!=='eur')throw new Error('SHOWCASE_MODE_OR_CURRENCY_UNAVAILABLE');
      await serviceRpc('app_kx_showcase_bind_attempt_mode_v1',{p_attempt_id:prepared.attempt_id,p_actor_id:user.id,p_stripe_account:account,p_livemode:showcaseMode});
    }
    const eventMode=kind==='event_ticket'?configuredStripeMode(cfg.stripeConnectKey):null;
    let eventExpiry=0;
    if(kind==='event_ticket'){
      if(eventMode===null||String(prepared.currency||'').toLowerCase()!=='eur'||Number(prepared.ticket_quantity)!==requestedTicketQty||String(prepared.ticket_category_id||'')!==tierId)throw new Error('EVENT_MODE_OR_ORDER_MISMATCH');
      const bound=await serviceRpc('app_kx_event_bind_attempt_mode_v1',{p_attempt_id:prepared.attempt_id,p_actor_id:user.id,p_event_id:referenceId,p_category_id:tierId||null,p_quantity:requestedTicketQty,p_stripe_account:account,p_livemode:eventMode});
      eventExpiry=Number(bound?.expires_at);
      if(!Number.isSafeInteger(eventExpiry)||eventExpiry<=0||String(bound?.session_id||'')!==String(prepared.stripe_checkout_session_id||''))throw new Error('EVENT_BIND_INCOMPLETE');
    }
    await serviceRpc('app_stripe_payment_method_gate_internal_r80',{p_stripe_account_id:account,p_method:'card',p_use_case:kind==='event_ticket'?'event_ticketing':kind==='showcase_order'?'showcase_checkout':'club_fee_card'}).catch(async error=>{
      // R79 rolling deploy: if the R80 gate is not installed yet, preserve the existing checkout behaviour.
      if(kind==='club_fee'&&/function|schema cache|PGRST202|404/i.test(String(error?.message||error)))return null;
      throw error;
    });
    let stockReservation:any=null;
    if(kind==='showcase_order'){
      const reservationItems=isShowcaseCart?items:[{product_id:referenceId,quantity:Math.max(1,Math.min(100,Math.floor(Number(body.quantity)||1))),variant:null}];
      const stock=await serviceRpc('app_kx_showcase_reserve_stock_v1',{p_attempt_id:prepared.attempt_id,p_actor_id:user.id,p_items:reservationItems});
      if(!stock?.reservation_id)throw new Error('SHOWCASE_STOCK_RESERVATION_REQUIRED');
      stockReservation=await serviceRpc('app_kx_showcase_begin_stock_checkout_v1',{p_attempt_id:prepared.attempt_id,p_actor_id:user.id,p_reservation_id:stock.reservation_id});
      if(stockReservation?.reservation_id!==stock.reservation_id||!Number.isSafeInteger(stockReservation.expires_at))throw new Error('SHOWCASE_STOCK_RESERVATION_REQUIRED');
    }
    function assertStockSession(session:any){if(stockReservation&&(session?.expires_at!==stockReservation.expires_at||session?.metadata?.kx_stock_hold_id!==stockReservation.reservation_id))throw new Error('SHOWCASE_STOCK_SESSION_MISMATCH');}
    if(prepared?.stripe_checkout_session_id){const existing=await stripe(`checkout/sessions/${prepared.stripe_checkout_session_id}`,'GET',{},account);if(kind==='showcase_order'){assertShowcaseSession(existing,prepared,showcaseMode);assertStockSession(existing);}if(kind==='event_ticket'){assertEventSession(existing,prepared,eventMode,eventExpiry,tierId);if(existing.status!=='open'||!existing.url)return json(409,{ok:false,error:'event_checkout_already_completed_or_expired'});}return json(200,{ok:true,url:existing.url,session_id:existing.id,reused:true});}
    const attemptId=String(prepared.attempt_id);
    const form:Record<string,unknown>={
      mode:'payment',success_url:`${cfg.appUrl}/?payment=success&payment_kind=${encodeURIComponent(kind)}&session_id={CHECKOUT_SESSION_ID}`,cancel_url:`${cfg.appUrl}/?payment=cancelled&payment_kind=${encodeURIComponent(kind)}`,
      'payment_intent_data[metadata][attempt_id]':attemptId,'metadata[attempt_id]':attemptId,'metadata[kind]':kind,
      ...(kind==='event_ticket'?{'expires_at':String(eventExpiry),'payment_intent_data[metadata][kind]':'event_ticket',...(tierId?{'metadata[ticket_category_id]':tierId,'payment_intent_data[metadata][ticket_category_id]':tierId}:{})}:{}),
      'payment_intent_data[metadata][seller_amount_minor]':String(prepared.seller_amount_minor||prepared.amount_minor||0),
      'payment_intent_data[metadata][buyer_service_fee_minor]':String(prepared.buyer_service_fee_minor||0),
      'payment_intent_data[metadata][platform_percentage_fee_minor]':String(prepared.platform_percentage_fee_minor||0),
      'customer_email':user.email||undefined,'locale':STRIPE_LOCALE[userLocale]||'auto','billing_address_collection':'auto'
    };
    if(stockReservation){form.expires_at=String(stockReservation.expires_at);form['metadata[kx_stock_hold_id]']=stockReservation.reservation_id;form['payment_intent_data[metadata][kx_stock_hold_id]']=stockReservation.reservation_id;}
    if(kind==='event_ticket'){
      const qty=Number(prepared.ticket_quantity);
      const unit=Number(prepared.ticket_unit_amount_minor);
      const buyerFeeTotal=Number(prepared.buyer_service_fee_minor);
      const buyerFeeUnit=buyerFeeTotal/qty;
      if(!Number.isSafeInteger(qty)||qty!==requestedTicketQty||!Number.isSafeInteger(unit)||unit<=0||!Number.isSafeInteger(buyerFeeUnit)||buyerFeeUnit<0||qty*(unit+buyerFeeUnit)!==Number(prepared.amount_minor)||qty*unit!==Number(prepared.seller_amount_minor))throw new Error('EVENT_CHECKOUT_TOTAL_MISMATCH');
      form['line_items[0][quantity]']=String(qty);
      form['line_items[0][price_data][currency]']=prepared.currency||'eur';
      form['line_items[0][price_data][unit_amount]']=String(unit);
      form['line_items[0][price_data][product_data][name]']=prepared.name||copy.ticket;
      if(buyerFeeUnit>0){
        form['line_items[1][quantity]']=String(qty);
        form['line_items[1][price_data][currency]']=prepared.currency||'eur';
        form['line_items[1][price_data][unit_amount]']=String(buyerFeeUnit);
        form['line_items[1][price_data][product_data][name]']=copy.fee;
      }
    }else if(isShowcaseCart&&Array.isArray(prepared.items)&&prepared.items.length){
      prepared.items.forEach((line:any,index:number)=>{
        form[`line_items[${index}][quantity]`]=String(Math.max(1,Number(line.quantity||1)));
        form[`line_items[${index}][price_data][currency]`]=prepared.currency||'eur';
        form[`line_items[${index}][price_data][unit_amount]`]=String(Math.max(0,Number(line.unit_amount_minor||0)));
        form[`line_items[${index}][price_data][product_data][name]`]=String(line.name||copy.payment).slice(0,120);
        if(prepared.seller_name)form[`line_items[${index}][price_data][product_data][description]`]=`${copy.soldBy}: ${prepared.seller_name}`;
      });
    }else{
      form['line_items[0][quantity]']='1';
      form['line_items[0][price_data][currency]']=prepared.currency||'eur';
      form['line_items[0][price_data][unit_amount]']=String(prepared.amount_minor);
      form['line_items[0][price_data][product_data][name]']=prepared.name||copy.payment;
    }
    const applicationFee=Math.max(0,Number(prepared.platform_fee_minor||0));
    if(applicationFee>0)form['payment_intent_data[application_fee_amount]']=String(applicationFee);
    if(prepared.collect_shipping===true){
      form['shipping_address_collection[allowed_countries][0]']='ES';
      form['shipping_address_collection[allowed_countries][1]']='PT';
      form['shipping_address_collection[allowed_countries][2]']='FR';
      form['phone_number_collection[enabled]']='true';
    }
    if(prepared.seller_name&&!isShowcaseCart)form['line_items[0][price_data][product_data][description]']=`${copy.soldBy}: ${prepared.seller_name}`;
    const session=await stripe('checkout/sessions','POST',form,account,{idempotencyKey:`kombax-checkout-${attemptId}`});
    if(kind==='showcase_order'){assertShowcaseSession(session,prepared,showcaseMode);assertStockSession(session);}
    if(kind==='event_ticket'){
      assertEventSession(session,prepared,eventMode,eventExpiry,tierId);
      const attached=await serviceRpc('app_kx_event_attach_attempt_v1',{p_attempt_id:attemptId,p_actor_id:user.id,p_stripe_account:account,p_livemode:eventMode,p_session_id:session.id,p_payment_intent_id:session.payment_intent||null,p_expires_at:eventExpiry});
      // The service records the provider session for reconciliation, but can deny delivery after revocation.
      if(attached!==true)return json(409,{ok:false,error:'event_ticket_authorization_changed'});
      if(session.status!=='open'||!session.url)return json(409,{ok:false,error:'event_checkout_already_completed_or_expired'});
    }else await serviceRpc('app_stripe_attempt_attach_internal_v259',{p_attempt_id:attemptId,p_checkout_session_id:session.id,p_payment_intent_id:session.payment_intent||null,p_setup_intent_id:null});
    return json(200,{ok:true,url:session.url,session_id:session.id,request_id:requestId});
  }catch(error){console.error('stripe-checkout',safeError(error));return json(422,{ok:false,error:'checkout_failed',detail:safeError(error)});}
});
