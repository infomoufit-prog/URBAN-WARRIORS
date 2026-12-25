import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [event,foreign,manager,outsider,firstTicket,foreignTicket,firstOrder,foreignOrder,scan1,scan2,scan3]=Array.from({length:11},(_,i)=>id(i+1));
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema kombax_payments;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function kombax_payments.can_manage_event_r65(uuid,uuid) returns boolean language sql stable as $$select $1='${manager}'::uuid and $2='${event}'::uuid$$;
 create table kombax_payments.event_ticket_orders(id uuid primary key,event_id uuid,order_number text,buyer_email text);
 create table kombax_payments.event_tickets(id uuid primary key,event_id uuid,order_id uuid,ticket_code text,ticket_index integer);
 create table kombax_payments.event_ticket_checkin_audit(id uuid primary key,event_id uuid,ticket_id uuid,actor_user_id uuid,outcome text,created_at timestamptz);
 create or replace function public.app_kombax_event_checkin_history_r65(p_event_id uuid,p_limit integer default 200)
 returns jsonb language plpgsql stable security definer set search_path='' as $function$ declare v_uid uuid:=auth.uid(); begin if v_uid is null or not kombax_payments.can_manage_event_r65(v_uid,p_event_id) then raise exception 'EVENT_MANAGE_REQUIRED'; end if; return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select a.id,a.ticket_id,a.actor_user_id,a.outcome,a.created_at,t.ticket_code,t.ticket_index,o.order_number,o.buyer_email from kombax_payments.event_ticket_checkin_audit a left join kombax_payments.event_tickets t on t.id=a.ticket_id left join kombax_payments.event_ticket_orders o on o.id=t.order_id where a.event_id=p_event_id order by a.created_at desc limit least(greatest(coalesce(p_limit,200),1),500)) x); end $function$;
 insert into kombax_payments.event_ticket_orders values('${firstOrder}','${event}','OWN','own@example.invalid'),('${foreignOrder}','${foreign}','FOREIGN','foreign@example.invalid');
 insert into kombax_payments.event_tickets values('${firstTicket}','${event}','${firstOrder}','KXT-00000001-01',1),('${foreignTicket}','${foreign}','${foreignOrder}','KXT-00000002-01',1);
 insert into kombax_payments.event_ticket_checkin_audit values('${scan1}','${event}','${firstTicket}','${manager}','valid',now()),('${scan2}','${event}','${foreignTicket}','${manager}','wrong_event',now()),('${scan3}','${event}','${foreignTicket}','${manager}','invalid',now());
 `);
 const hash=(await db.query("select md5(pg_get_functiondef('public.app_kombax_event_checkin_history_r65(uuid,integer)'::regprocedure)) h")).rows[0].h;
 const migration=readFileSync(new URL('../supabase/deploy/core_2027_event_ticket_history_scope_REVIEW.sql',import.meta.url),'utf8').replace('744a5246183e30c5f77843b35fcc4015',hash);
 await db.exec(migration);
 await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${manager}',false)`);
 const hist=async eid=>(await db.query('select public.app_kombax_event_checkin_history_r65($1,200) d',[eid])).rows[0].d;
 let rows=await hist(event);assert.equal(rows.length,3);assert.equal(rows.find(r=>r.id===scan1).buyer_email,'own@example.invalid');
 for(const scan of [scan2,scan3])for(const field of ['ticket_id','ticket_code','ticket_index','order_number','buyer_email'])assert.equal(rows.find(r=>r.id===scan)[field],null,scan+' '+field);
 await assert.rejects(hist(foreign),/EVENT_MANAGE_REQUIRED/);await db.exec(`select set_config('request.jwt.claim.sub','${outsider}',false)`);await assert.rejects(hist(event),/EVENT_MANAGE_REQUIRED/);
 await db.exec('reset role;set role anon');await assert.rejects(hist(event),/permission denied/);
 await db.exec('reset role');assert.equal((await db.query('select count(*)::int n from kombax_payments.event_ticket_checkin_audit')).rows[0].n,3);
 console.log('PASS cross-event audit minimization (own record preserved; 10 foreign fields redacted; unauthorized/anon blocked; historical audit rows intact)');
}finally{await db.close();}
