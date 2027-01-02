import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db}=await openIsolatedPg({label:'kx-owner-event-index'});let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const deny=async(p,re)=>{await assert.rejects(p,re);n++;};const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const load=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
const read=(type='club',id=U(10),q='',page=1)=>db.query('select public.app_kx_owner_selected_event_index_review($1,$2,$3,$4) r',[type,id,q,page]).then(x=>x.rows[0].r);
const auth=async(aal='aal2',live='true',owner='true',uid=U(1))=>db.query("select set_config('kx.uid',$1,false),set_config('kx.aal',$2,false),set_config('kx.live',$3,false),set_config('kx.owner',$4,false),set_config('kx.admin','true',false)",[uid,aal,live,owner]);
try{
 await db.exec(await load('review/owner-capability-enablement-20257/owner-ticket-courtesy-fixture.sql.reference'));
 await db.exec(await load('supabase/deploy/core_2027_owner_selected_event_index_REVIEW.sql'));
 await db.query("insert into public.clubes(id,nombre) values($1,'Club A'),($2,'Club B')",[U(10),U(11)]);
 await db.query("insert into public.perfiles_kombax_directos(id,tipo) values($1,'marca'),($2,'federacion'),($3,'competidor')",[U(12),U(13),U(14)]);
 for(let i=20;i<62;i++)await db.query("insert into public.kombax_eventos_publicos(id,creador_tipo,creador_club_id,nombre,fecha_inicio) values($1,'club',$2,$3,now()+($4::int||' days')::interval)",[U(i),U(10),'QA '+i,i]);
 await db.query("insert into public.kombax_eventos_publicos(id,creador_tipo,creador_club_id,creador_perfil_directo_id,nombre) values($1,'club',$2,null,'Other'),($3,'perfil_directo',null,$4,'Brand'),($5,'perfil_directo',null,$6,'Fed'),($7,'club',$8,$4,'Malformed')",[U(80),U(11),U(81),U(12),U(82),U(13),U(83),U(10)]);
 eq((await db.query("select has_function_privilege('authenticated','public.app_kx_owner_selected_event_index_review(text,uuid,text,integer)','execute') a,has_function_privilege('anon','public.app_kx_owner_selected_event_index_review(text,uuid,text,integer)','execute') b,has_function_privilege('service_role','public.app_kx_owner_selected_event_index_review(text,uuid,text,integer)','execute') c")).rows[0],{a:true,b:false,c:false});
 await db.exec('set role authenticated');await auth();
 let a=await read();eq(a.total,42);eq(a.rows.length,40);eq(a.rows[0].event_id,U(61));eq(a.authorization_granted,false);eq(Object.keys(a.rows[0]).sort(),['event_id','starts_at','title']);
 eq((await read('club',U(10),'',2)).rows.map(x=>x.event_id),[U(21),U(20)]);eq((await read('club',U(10),'qa 23')).rows.map(x=>x.event_id),[U(23)]);eq((await read('club',U(10),'%')).total,0);
 eq((await read('club',U(11))).rows.map(x=>x.event_id),[U(80)]);eq((await read('direct_profile',U(12))).rows.map(x=>x.event_id),[U(81)]);eq((await read('direct_profile',U(13))).rows.map(x=>x.event_id),[U(82)]);
 await deny(read('direct_profile',U(14)),/OWNER_EVENT_INDEX_SCOPE/);await deny(read('club',U(99)),/OWNER_EVENT_INDEX_SCOPE/);await deny(read('club',U(10),'x'.repeat(81)),/OWNER_EVENT_INDEX_SCOPE/);await deny(read('club',U(10),'',1001),/OWNER_EVENT_INDEX_SCOPE/);
 await auth('aal1');await deny(read(),/OWNER_AAL2_REQUIRED/);await auth('aal2','false');await deny(read(),/OWNER_AAL2_REQUIRED/);await auth('aal2','true','false',U(2));await deny(read(),/OWNER_AAL2_REQUIRED/);
 await db.exec('reset role');await db.exec(await load('supabase/rollbacks/core_2027_owner_selected_event_index_DISABLE_REVIEW.sql'));await db.exec('set role authenticated');await auth();await deny(read(),/permission denied/);
 console.log('PASS',n,'selected Owner event scope, no service-access requirement; read-only, strict Owner AAL2, bounded search/page, no cross-scope or exposed data');
}finally{await db.close()}
