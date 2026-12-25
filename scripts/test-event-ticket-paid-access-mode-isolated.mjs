import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [buyer,manager,outsider,event,club,account,liveOrder,liveAttempt,demoOrder,demoAttempt,unknownOrder,unknownAttempt,manualOrder,manualAttempt,liveTicket,liveTicket2,demoTicket,unknownTicket,manualTicket,liveToken,liveToken2,demoToken,unknownToken,manualToken]=Array.from({length:24},(_,i)=>id(i+1));
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++};const fail=async(f,re)=>{await assert.rejects(f,re);n++};
const q=s=>db.exec(s);
try{
await q(`create role anon;create role authenticated;create schema auth;create schema extensions;create schema kombax_payments;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function extensions.digest(v text,a text) returns bytea language sql immutable as $$select decode(md5(v),'hex')$$;
create table public.kombax_eventos_publicos(id uuid,nombre text,slug text,fecha_inicio timestamptz,fecha_fin timestamptz,lugar_nombre text,municipio text,provincia text,pais text,banner_url text,cartel_url text,organizador_nombre text,ticket_contact_email text,ticket_contact_phone text,ticket_accent text,ticket_use_event_banner boolean,ticket_doors_open_text text,ticket_access_point text,ticket_instructions text,ticket_logo_entity_ids uuid[],estado text);
create table kombax_payments.event_ticket_orders(id uuid primary key,event_id uuid,order_number text,buyer_user_id uuid,seller_subject_type text,seller_subject_id uuid,seller_name text,paid_at timestamptz,status text,refund_state text,checkout_total_minor integer,amount_total_minor integer,buyer_service_fee_minor integer,currency text,quantity integer,unit_amount_minor integer,ticket_tier_name text,ticket_tier_color text,ticket_tier_entry_point text,ticket_tier_instructions text,stripe_payment_intent_id text,stripe_checkout_session_id text,created_at timestamptz default now(),expires_at timestamptz default now()+interval '1 hour');
create table kombax_payments.connected_accounts(id uuid primary key,subject_type text,subject_id uuid,stripe_account_id text,charge_model text);
create table kombax_payments.payment_attempts(id uuid primary key,kind text,actor_user_id uuid,connected_account_id uuid,event_ticket_order_id uuid,order_id uuid,cuota_id uuid,stripe_livemode boolean,stripe_checkout_expires_at bigint,status text,stripe_payment_intent_id text,stripe_checkout_session_id text,currency text,amount_minor int,seller_amount_minor int,buyer_service_fee_minor int);
create table kombax_payments.webhook_events(stripe_event_id text,event_type text,stripe_account_id text,livemode boolean,payload jsonb,status text,processed_at timestamptz);
create table kombax_payments.event_tickets(id uuid primary key,order_id uuid,event_id uuid,holder_user_id uuid,ticket_index integer,ticket_code text,ticket_token uuid,status text,used_at timestamptz,used_by uuid,updated_at timestamptz);
create table kombax_payments.event_ticket_checkin_audit(event_id uuid,ticket_id uuid,actor_user_id uuid,outcome text,scan_fingerprint text,used_at timestamptz);
create function public.app_kombax_evento_entidades_v160(uuid) returns table(id uuid,rol text,nombre text,logo_url text,estado text) language sql as $$select null::uuid,null::text,null::text,null::text,null::text where false$$;
create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql stable as $$select auth.uid()='${manager}'::uuid$$;
create function kombax_payments.can_event_ticket_action_r6252(uuid,uuid,text) returns boolean language sql stable as $$select $2='${manager}'::uuid$$;
insert into public.kombax_eventos_publicos(id,nombre,estado,ticket_logo_entity_ids) values('${event}','Evento QA','publicado','{}');
insert into kombax_payments.connected_accounts values('${account}','club','${club}','acct_fixture','direct');
`);
for(const [ord,attempt,mode,suffix,refund_state] of [[liveOrder,liveAttempt,true,'live','not_required'],[demoOrder,demoAttempt,false,'demo','not_required'],[unknownOrder,unknownAttempt,null,'unknown','not_required'],[manualOrder,manualAttempt,true,'manual','manual_review']]){
 await db.query("insert into kombax_payments.event_ticket_orders(id,event_id,order_number,buyer_user_id,seller_subject_type,seller_subject_id,seller_name,paid_at,status,refund_state,checkout_total_minor,amount_total_minor,buyer_service_fee_minor,currency,quantity,unit_amount_minor,stripe_payment_intent_id,stripe_checkout_session_id) values($1,$2,$3,$4,'club',$5,'Club QA',now(),'paid',$6,4200,4000,200,'EUR',2,2000,$7,$8)",[ord,event,'KXT-'+suffix,buyer,club,refund_state,'pi_'+suffix,'cs_'+suffix]);
 await db.query("insert into kombax_payments.payment_attempts values($1,'event_ticket',$2,$3,$4,null,null,$5,12345,'succeeded',$6,$7,'EUR',4200,4000,200)",[attempt,buyer,account,ord,mode,'pi_'+suffix,'cs_'+suffix]);
 if(mode!==null){const p={id:'evt_'+suffix,type:'checkout.session.completed',account:'acct_fixture',livemode:mode,data:{object:{id:'cs_'+suffix,livemode:mode,payment_status:'paid',status:'complete',payment_intent:'pi_'+suffix,amount_total:4200,currency:'eur'}}};await db.query("insert into kombax_payments.webhook_events values($1,$2,'acct_fixture',$3,$4::jsonb,'processed',now())",[p.id,p.type,mode,JSON.stringify(p)]);}
}
for(const [ticket,order,token,code,index] of [[liveTicket,liveOrder,liveToken,'LIVE-1',1],[liveTicket2,liveOrder,liveToken2,'LIVE-2',2],[demoTicket,demoOrder,demoToken,'DEMO-1',1],[unknownTicket,unknownOrder,unknownToken,'UNKNOWN-1',1],[manualTicket,manualOrder,manualToken,'MANUAL-1',1]])await db.query("insert into kombax_payments.event_tickets values($1,$2,$3,$4,$5,$6,$7,'active',null,null,now())",[ticket,order,event,buyer,index,code,token]);
// Exact live function definitions are installed below to exercise the replacement in isolation.
await q(`CREATE OR REPLACE FUNCTION public.app_kombax_my_event_tickets_r6253(p_limit integer DEFAULT 100)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'order_id',o.id,'order_number',o.order_number,'event_id',o.event_id,'event_name',e.nombre,'event_slug',e.slug,'event_date',e.fecha_inicio,'event_end',e.fecha_fin,
    'venue',e.lugar_nombre,'municipio',e.municipio,'province',e.provincia,'country',e.pais,'banner_url',e.banner_url,'poster_url',e.cartel_url,
    'organizer_name',coalesce(nullif(e.organizador_nombre,''),o.seller_name),'organizer_contact_email',e.ticket_contact_email,'organizer_contact_phone',e.ticket_contact_phone,
    'ticket_accent',e.ticket_accent,'ticket_use_event_banner',e.ticket_use_event_banner,'ticket_doors_open_text',e.ticket_doors_open_text,
    'ticket_access_point',e.ticket_access_point,'ticket_instructions',e.ticket_instructions,
    'ticket_logos',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'role',x.rol,'name',x.nombre,'logo_url',x.logo_url) order by array_position(e.ticket_logo_entity_ids,x.id))
      from public.app_kombax_evento_entidades_v160(e.id) x where x.id=any(e.ticket_logo_entity_ids) and x.estado='aceptada'),'[]'::jsonb),
    'quantity',o.quantity,'unit_amount',o.unit_amount_minor/100.0,'amount_total',o.amount_total_minor/100.0,'currency',o.currency,
    'status',case when o.status='pending_payment' and o.expires_at<=now() then 'cancelled' else o.status end,'seller_name',o.seller_name,'created_at',o.created_at,'paid_at',o.paid_at,
    'event_cancelled',e.estado='cancelado','refund_state',o.refund_state,'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'ticket_code',t.ticket_code,'ticket_token',case when e.estado='cancelado' then null else t.ticket_token end,'status',case when e.estado='cancelado' and t.status='active' then 'cancelled' else t.status end,'ticket_index',t.ticket_index,'used_at',t.used_at) order by t.ticket_index) from kombax_payments.event_tickets t where t.order_id=o.id),'[]'::jsonb)
  ) order by o.created_at desc),'[]'::jsonb)
  from (select * from kombax_payments.event_ticket_orders where buyer_user_id=auth.uid() order by created_at desc limit least(greatest(p_limit,1),200)) o
  join public.kombax_eventos_publicos e on e.id=o.event_id;
$function$;`);
await q(`CREATE OR REPLACE FUNCTION public.app_kombax_event_ticket_checkin_r6252(p_event_id uuid, p_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();v_raw text:=trim(coalesce(p_code,''));v_token text;v_ticket kombax_payments.event_tickets;v_outcome text;v_fp text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not kombax_payments.can_event_ticket_action_r6252(p_event_id,v_uid,'checkin') then raise exception 'EVENT_TICKET_CHECKIN_REQUIRED'; end if;
  perform 1 from public.kombax_eventos_publicos where id=p_event_id and estado<>'cancelado' for share;
  if not found then return jsonb_build_object('ok',false,'outcome','cancelled','message','Evento cancelado.');end if;
  if v_raw='' or char_length(v_raw)>160 then raise exception 'EVENT_TICKET_CODE_INVALID'; end if;
  v_token:=regexp_replace(v_raw,'^KXEVT:','','i');v_fp:=encode(extensions.digest(v_raw,'sha256'),'hex');
  begin
    select * into v_ticket from kombax_payments.event_tickets t
      where t.ticket_token::text=v_token or upper(t.ticket_code)=upper(v_raw) for update;
  exception when invalid_text_representation then
    select * into v_ticket from kombax_payments.event_tickets t where upper(t.ticket_code)=upper(v_raw) for update;
  end;
  if v_ticket.id is null then
    insert into kombax_payments.event_ticket_checkin_audit(event_id,actor_user_id,outcome,scan_fingerprint) values(p_event_id,v_uid,'invalid',v_fp);
    return jsonb_build_object('ok',false,'outcome','invalid','message','Entrada no válida.');
  end if;
  if v_ticket.event_id<>p_event_id then
    insert into kombax_payments.event_ticket_checkin_audit(event_id,ticket_id,actor_user_id,outcome,scan_fingerprint) values(p_event_id,v_ticket.id,v_uid,'wrong_event',v_fp);
    return jsonb_build_object('ok',false,'outcome','wrong_event','message','Esta entrada pertenece a otro evento.');
  end if;
  if v_ticket.status='active' then
    update kombax_payments.event_tickets set status='used',used_at=now(),used_by=v_uid,updated_at=now() where id=v_ticket.id returning * into v_ticket;
    v_outcome:='valid';
  elsif v_ticket.status='used' then v_outcome:='already_used';
  elsif v_ticket.status='refunded' then v_outcome:='refunded';
  else v_outcome:='cancelled'; end if;
  insert into kombax_payments.event_ticket_checkin_audit(event_id,ticket_id,actor_user_id,outcome,scan_fingerprint,used_at)
    values(p_event_id,v_ticket.id,v_uid,v_outcome,v_fp,v_ticket.used_at);
  return jsonb_build_object('ok',v_outcome='valid','outcome',v_outcome,'ticket_id',v_ticket.id,'ticket_code',v_ticket.ticket_code,
    'status',v_ticket.status,'used_at',v_ticket.used_at,'message',case v_outcome when 'valid' then 'Entrada válida. Acceso registrado.' when 'already_used' then 'Esta entrada ya fue utilizada.' when 'refunded' then 'Entrada reembolsada.' else 'Entrada anulada.' end);
end $function$;`);
await q(`CREATE OR REPLACE FUNCTION public.app_kombax_event_ticket_mutate_r625(p_operation text, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_ticket kombax_payments.event_tickets;v_event uuid;
begin
  if auth.uid() is null or p_request_id is null then raise exception 'AUTH_AND_REQUEST_REQUIRED'; end if;
  if p_operation<>'event.ticket.use' then raise exception 'EVENT_TICKET_OPERATION_INVALID'; end if;
  select * into strict v_ticket from kombax_payments.event_tickets where id=(p_payload->>'ticket_id')::uuid for update;
  v_event:=v_ticket.event_id;
  if not public.app_kombax_evento_puede_gestionar_v160(v_event) then raise exception 'EVENT_MANAGE_REQUIRED'; end if;
  if v_ticket.status<>'active' then raise exception 'EVENT_TICKET_NOT_ACTIVE'; end if;
  update kombax_payments.event_tickets set status='used',used_at=now(),updated_at=now() where id=v_ticket.id;
  return jsonb_build_object('ok',true,'request_id',p_request_id,'data',jsonb_build_object('ticket_id',v_ticket.id,'status','used'));
end $function$;`);
const migration=await readFile(new URL('../supabase/deploy/core_2027_event_ticket_paid_access_mode_REVIEW.sql',import.meta.url),'utf8');
// The remote drift hashes must be checked before production. Fixture uses the exact
// recorded function definitions, but pg_get_functiondef formatting can vary by engine.
const hashes=(await db.query("select md5(pg_get_functiondef('public.app_kombax_my_event_tickets_r6253(integer)'::regprocedure)) wallet,md5(pg_get_functiondef('public.app_kombax_event_ticket_checkin_r6252(uuid,text)'::regprocedure)) scanner,md5(pg_get_functiondef('public.app_kombax_event_ticket_mutate_r625(text,jsonb,uuid)'::regprocedure)) mutate")).rows[0];
assert.ok(Object.values(hashes).every(v=>/^[0-9a-f]{32}$/.test(v)));
const fixtureMigration=migration.replace('4c881cd550dcf624e275dfd110ce27d8',hashes.wallet).replace('d6c53693622321a7e73b72bff06f4848',hashes.scanner).replace('a0250c2478a29f7998c284d2a4787afb',hashes.mutate);
await q(fixtureMigration);
const actor=async u=>q(`reset role;set role authenticated;select set_config('request.jwt.claim.sub','${u}',false)`);
const wallet=async()=> (await db.query('select public.app_kombax_my_event_tickets_r6253(10) d')).rows[0].d;
const scan=async (code,selectedEvent=event)=>(await db.query('select public.app_kombax_event_ticket_checkin_r6252($1,$2) d',[selectedEvent,code])).rows[0].d;
const use=async ticket=>(await db.query('select public.app_kombax_event_ticket_mutate_r625($1,$2::jsonb,$3) d',['event.ticket.use',JSON.stringify({ticket_id:ticket}),id(100)])).rows[0].d;
await actor(buyer);const w=await wallet(),l=w.find(x=>x.order_id===liveOrder),d=w.find(x=>x.order_id===demoOrder),u=w.find(x=>x.order_id===unknownOrder),m=w.find(x=>x.order_id===manualOrder);
ok(l.access_allowed&&l.test_mode===false&&l.payment_verified&&l.tickets[0].ticket_token===liveToken&&l.tickets[0].ticket_code==='LIVE-1');
ok(d.test_mode===true&&d.payment_verified&&!d.access_allowed&&d.tickets[0].ticket_token===null&&d.tickets[0].ticket_code===null);
ok(u.test_mode===null&&!u.payment_verified&&!u.access_allowed&&u.tickets[0].ticket_token===null&&u.tickets[0].ticket_code===null);
ok(m.test_mode===false&&m.payment_verified&&!m.access_allowed&&m.tickets[0].ticket_token===null);
await fail(()=>scan('LIVE-1'),/CHECKIN_REQUIRED/);await actor(outsider);ok((await wallet()).length===0);
await q("reset role;insert into public.kombax_eventos_publicos(id,nombre,estado,ticket_logo_entity_ids) values('"+id(200)+"','Other event','publicado','{}')");
await actor(manager);ok((await scan('KXEVT:'+liveToken,id(200))).outcome==='wrong_event');ok((await scan('DEMO-1')).outcome==='cancelled');ok((await scan('KXEVT:'+demoToken)).outcome==='cancelled');ok((await scan('UNKNOWN-1')).outcome==='cancelled');ok((await scan('MANUAL-1')).outcome==='cancelled');await fail(()=>use(demoTicket),/ACCESS_UNAVAILABLE/);await fail(()=>use(unknownTicket),/ACCESS_UNAVAILABLE/);await fail(()=>use(manualTicket),/ACCESS_UNAVAILABLE/);
ok((await scan('KXEVT:'+liveToken)).ok);ok((await scan('KXEVT:'+liveToken)).outcome==='already_used');ok((await scan('LIVE-1')).outcome==='already_used');ok((await use(liveTicket2)).ok);
await actor(buyer);const after=(await wallet()).find(x=>x.order_id===liveOrder);ok(after.tickets.every(t=>t.status==='used'&&t.ticket_token===null));await q('reset role;set role anon');await fail(()=>wallet(),/permission denied/);
await q('reset role');const preserved=(await db.query("select count(*)::int n from kombax_payments.event_tickets where id=any($1::uuid[]) and status='active'",[[demoTicket,unknownTicket,manualTicket]])).rows[0];ok(preserved.n===3);
console.log(`PASS ${n}/${n}: paid wallet projects verified/live/demo distinctly, server scan and direct use reject demo/unverified/refund-review, consumed QR withheld. Free admission RPC untouched.`);
}finally{await db.close();}
