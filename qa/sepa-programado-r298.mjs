
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
import {runSepaAutoSandbox} from '../supabase/functions/sepa-auto-sandbox/run.mjs';
const {PGlite}=await import(pathToFileURL(path.resolve(process.env.KX_QA_DEPS,'node_modules/@electric-sql/pglite/dist/index.js')));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=id(1),club=id(2),account=id(3),foreignClub=id(4),foreignAccount=id(5);
const db=new PGlite(),read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
const src=await read('supabase/migration_archive/R306_no_ejecutar/269_kombax_stripe_sepa_payment_center_r80.sql');
const slice=name=>{const a=src.indexOf('create or replace function public.'+name+'('),b=src.indexOf('end $$;',a);assert.ok(a>=0&&b>a);return src.slice(a,b+7);};
const rpc=async(name,args)=>{
 const param={
  app_sepa_auto_sandbox_candidates_r298:['p_club_id','p_fee_id','p_limit'],
  app_sepa_auto_sandbox_claim_r298:['p_club_id','p_fee_id','p_mandate_id'],
  app_sepa_auto_sandbox_record_r298:['p_club_id','p_attempt_id','p_pi','p_state'],
  app_stripe_event_apply_v267:['p_event']
 }[name];assert.ok(param,name);
 const arg=param.map(k=>k==='p_event'?JSON.stringify(args[k]):args[k]);
 const binds=arg.map((_,i)=>'$'+(i+1)).join(',');
 const out=await db.query(name.includes('candidates')?'select * from public.'+name+'('+binds+')':'select public.'+name+'('+binds+') as value',arg);
 return name.includes('candidates')?out.rows:out.rows[0].value;
};
async function signedHandler(){
 const src=stripTypeScriptTypes((await read('supabase/functions/stripe-webhook/index.ts')).replace(/^import 'jsr:[^\n]+\n/m,''));
 let handle;
 const sh=vm.createContext({crypto,TextEncoder,Uint8Array,Date,JSON,console,Deno:{serve:h=>handle=h,env:{get:k=>k==='STRIPE_CONNECT_WEBHOOK_SECRET'?'fixture-webhook-secret':undefined}}});
 const m=new vm.SourceTextModule(src,{context:sh});
 await m.link(async spec=>{
  assert.equal(spec,'../_shared/stripe.ts');
  const st={env:()=>({secretKey:'fixture'}),json:(s,b)=>new Response(JSON.stringify(b),{status:s}),safeError:()=> 'fixture_error',serviceRpc:rpc,stripe:async()=>{throw Error('Network forbidden');}};
  return new vm.SyntheticModule(Object.keys(st),function(){for(const k of Object.keys(st))this.setExport(k,st[k]);},{context:sh});
 });
 await m.evaluate();return handle;
}
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema kombax_payments;
 create table public.clubes(id uuid primary key,activo boolean,zona_horaria text);
 create table public.perfiles(id uuid primary key);
 create table public.socios(id uuid primary key,club_id uuid,estado text,perfil_id uuid);
 create table public.tutores_socios(club_id uuid,socio_id uuid,tutor_perfil_id uuid);
 create table public.reglas_cobro(id uuid primary key,club_id uuid,activa boolean);
 create table public.cuotas(id uuid primary key, club_id uuid, socio_id uuid, estado text default 'pendiente', importe numeric, categoria_financiera text, vencimiento date, regla_cobro_id uuid, generado_automaticamente boolean, metodo_pago text, actualizado_en timestamptz, pagada_en timestamptz, stripe_payment_intent_id text,ultimo_fallo text,ultimo_fallo_en timestamptz);
 create table public.miembros_club(club_id uuid, perfil_id uuid, activo boolean, rol text);
 create table public.pagos(club_id uuid, cuota_id uuid, estado_validacion text, importe numeric,metodo text,referencia text unique,observaciones text);
 create table kombax_payments.connected_accounts(id uuid primary key,subject_type text,subject_id uuid,status text,payouts_enabled boolean,configuration_compatible boolean,sepa_debit_payments_status text,stripe_account_id text);
 create table kombax_payments.payment_method_preferences_r80(subject_type text,subject_id uuid,sepa_enabled boolean);
 create table kombax_payments.sepa_mandates_r80(id uuid,connected_account_id uuid,club_id uuid,socio_id uuid,status text,updated_at timestamptz,stripe_customer_id text,stripe_payment_method_id text,stripe_mandate_id text,consented_at timestamptz,revoked_at timestamptz,payer_user_id uuid);
 create table kombax_payments.payment_attempts(id uuid primary key default gen_random_uuid(),request_id uuid,kind text,actor_user_id uuid,connected_account_id uuid,club_id uuid,cuota_id uuid,amount_minor int,currency text,status text,metadata jsonb,stripe_payment_intent_id text,updated_at timestamptz);
 -- Isolated substitute for the legacy accounting insertion. Actual R80 SEPA reconciliation below.
 create function public.app_stripe_event_apply_v265(e jsonb) returns jsonb language plpgsql as $$
 begin
  if e->>'type'='payment_intent.succeeded' then
   insert into public.pagos(club_id,cuota_id,estado_validacion,importe,referencia)
   select a.club_id,a.cuota_id,'validado',(e#>>'{data,object,amount_received}')::numeric/100,e#>>'{data,object,id}'
   from kombax_payments.payment_attempts a where a.id=(e#>>'{data,object,metadata,attempt_id}')::uuid on conflict(referencia) do nothing;
   update kombax_payments.payment_attempts set status='succeeded' where id=(e#>>'{data,object,metadata,attempt_id}')::uuid;
  end if;
  return jsonb_build_object('fixture_ledger',true);
 end $$;
 insert into public.clubes values ('${club}',true,'Europe/Madrid'),('${foreignClub}',true,'Europe/Madrid');
 insert into public.perfiles values('${actor}');
 insert into public.miembros_club values ('${club}','${actor}',true,'direccion');
 insert into public.reglas_cobro values('${id(50)}','${club}',true);
 insert into kombax_payments.connected_accounts values ('${account}','club','${club}','active',true,true,'active','acct_demo'),('${foreignAccount}','club','${foreignClub}','active',true,true,'active','acct_other');
 insert into kombax_payments.payment_method_preferences_r80 values ('club','${club}',true);
 `);
 await db.exec(slice('app_stripe_sepa_charge_prepare_internal_r80'));
 await db.exec(slice('app_stripe_event_apply_v266'));
 await db.exec('create function public.app_stripe_event_apply_v267(e jsonb) returns jsonb language sql as $$select public.app_stripe_event_apply_v266(e)$$');
 await db.exec(await read('supabase/migration_archive/R306_no_ejecutar/20261217181700_kombax_sepa_auto_sandbox_r298.sql'));
 const ids={good:10,noMandate:11,revoked:12,otherClub:13,material:14,future:15,pendingValidation:16,ambiguous:17,revokedAtProvider:18,manual:19,old:20,unlinkedPayer:21};
 for(const [kind,n] of Object.entries(ids)){
  const member=id(n+20);
  await db.query('insert into public.socios values($1,$2,$3,$4)',[member,club,'activo',member]);
  await db.query('insert into public.cuotas(id,club_id,socio_id,importe,categoria_financiera,vencimiento,estado,regla_cobro_id,generado_automaticamente) values($1,$2,$3,45,$4,current_date+$5::int,$6,$7,$8)',[id(n),club,member,kind==='material'?'material':'cuota',kind==='future'?5:kind==='old'?-5:0,kind==='pendingValidation'?'pendiente_validacion':'pendiente',id(50),kind!=='manual']);
  if(kind==='noMandate')continue;
  await db.query('insert into kombax_payments.sepa_mandates_r80 values($1,$2,$3,$4,$5,now(),$6,$7,$8,now(),null,$9)',[id(n+40),kind==='otherClub'?foreignAccount:account,kind==='otherClub'?foreignClub:club,member,kind==='revoked'?'inactive':'active','cus_demo','pm_demo'+n,'mandate_demo'+n,kind==='unlinkedPayer'?id(99):member]);
 }
 await db.query('insert into public.pagos values ($1,$2,$3,$4,$5,$6)',[club,id(ids.good),'validado',15,'efectivo','partial']);
 const stripeCalls=[];
 const stripe=async(route,method,data,acct,options)=>{
  stripeCalls.push({route,method,data,acct,options});
  if(method==='GET'){const num=Number(route.split('demo').at(-1));return {id:route.split('/').at(-1),livemode:false,status:num===ids.revokedAtProvider?'inactive':'active',type:'multi_use',payment_method:'pm_demo'+num};}
  if(data['metadata[fee_id]']===id(ids.ambiguous))throw Error('network-timeout');
  return {id:'pi_fixture123',livemode:false,status:'processing'};
 };
 const run=(execute=false,clubId=club)=>runSepaAutoSandbox({clubId,execute,rpc,stripe});
 assert.equal((await run(true)).eligible,0); assert.equal(stripeCalls.length,0);
 await db.query('insert into kombax_payments.sepa_auto_sandbox_clubs_r298 values ($1,$2,current_date,true)',[club,actor]);
 await db.exec('set role authenticated');
 await assert.rejects(db.query('select * from public.app_sepa_auto_sandbox_candidates_r298($1)',[club]),/permission denied/);
 await db.exec('reset role');
 assert.equal((await run(true,foreignClub)).eligible,0);
 assert.equal((await run()).eligible,3); assert.equal(stripeCalls.length,0);
 const out=await run(true); assert.deepEqual(out,{eligible:3,submitted:1,skipped:1,needs_review:1});
 const attempts=await db.query('select * from kombax_payments.payment_attempts order by cuota_id');assert.equal(attempts.rows.length,2);
 const [first,uncertain]=attempts.rows;assert.equal(first.amount_minor,3000);assert.equal(first.status,'created');
 assert.equal(stripeCalls.find(x=>x.method==='POST').options.idempotencyKey,'kombax-sepa-auto-sandbox-'+first.id);
 assert.equal(stripeCalls.find(x=>x.method==='POST').data.mandate,'mandate_demo'+ids.good);
 assert.equal((await db.query('select estado from public.cuotas where id=$1',[id(ids.good)])).rows[0].estado,'procesando');
 assert.equal((await db.query('select status from kombax_payments.sepa_auto_dispatch_r298 where attempt_id=$1',[uncertain.id])).rows[0].status,'needs_review');
 await run(true);assert.equal(stripeCalls.filter(x=>x.method==='POST').length,2);
 const handler=await signedHandler();
 const event={id:'evt_fixture',type:'payment_intent.succeeded',account:'acct_demo',livemode:false,data:{object:{id:'pi_fixture123',amount_received:3000,metadata:{attempt_id:first.id,kind:'club_fee'}}}};
 const body=JSON.stringify(event),time=Math.floor(Date.now()/1000);
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode('fixture-webhook-secret'),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const mac=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(time+'.'+body));
 const webhook=signature=>handler(new Request('https://example.invalid/webhook',{method:'POST',headers:{'stripe-signature':'t='+time+',v1='+signature},body}));
 assert.equal((await webhook('0'.repeat(64))).status,400);
 assert.equal((await webhook(Buffer.from(mac).toString('hex'))).status,200);
 assert.equal((await webhook(Buffer.from(mac).toString('hex'))).status,200);
 assert.equal((await db.query('select estado from public.cuotas where id=$1',[id(ids.good)])).rows[0].estado,'pagada');
 assert.deepEqual((await db.query('select count(*)::int cantidad,sum(importe)::int total from public.pagos where cuota_id=$1',[id(ids.good)])).rows,[{cantidad:2,total:45}]);
 console.log('PASS: closed by default, RPC privs, one club, due membership only, revocation, partial balance, unknown timeout isolation, repeated scheduler and signed webhook.');
 console.log('Stripe and prior ledger layer simulated; no network and no production configuration.');
}finally{await db.close();}
