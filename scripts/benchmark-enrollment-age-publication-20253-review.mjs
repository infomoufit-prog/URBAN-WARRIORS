import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {makeEnrollmentAgeWorkflowFixture} from './fixtures/enrollment-age-workflow-20253.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Explicit local PostgreSQL 17 module required');
const {db,id,C,MAN,OWNER,act,value,q}=await makeEnrollmentAgeWorkflowFixture();
const count=Number(process.env.KX_AGE_BENCH_ROWS||30);assert.ok(Number.isInteger(count)&&count>=1&&count<=60);
try{
 await db.exec("update kx_club_fighter_private.enrollment_age_reference_gate_20253 set enabled=true;update kx_club_fighter_private.enrollment_age_publication_gate_20253 set enabled=true;update kx_club_fighter_private.member_sport_transition_config set enabled=true;update kx_club_fighter_private.member_directory_config set enabled=true");
 const rows=Array.from({length:count},(_,i)=>({a:id(1000+i),m:id(2000+i),r:id(3000+i),g:id(4000+i),name:'Persona '+i+' DEMO'}));
 // Synthetic near-limit archive bytes, with actual evidence marker; no image/document of a real person.
 for(const x of rows){
  await q('insert into public.perfiles values($1)',[x.a]);await q('insert into auth.users(id) values($1)',[x.a]);await q('insert into auth.sessions values($1,$1,null)',[x.a]);await q("insert into public.socios values($1,$2,$3,'activo','1990-01-01',$4,'DEMO')",[x.m,C,x.a,'Persona '+rows.indexOf(x)]);
  await q("insert into public.kombax_account_private_r117 values($1,'1990-01-01',now())",[x.a]);await q('insert into kx_club_fighter_private.publication_grants values($1,$2,$3,$4,true)',[x.g,C,x.m,x.a]);
  await q("insert into kx_club_fighter_private.member_sport_records values($1,$2,$3,1,$4,'Boxeo',65)",[C,x.m,x.a,x.name]);
  const snapshot={version:'ES-20235.1',dob:'1990-01-01',minor:false,member_name:x.name},signer={name:x.name,relationship:'titular',terms_accepted:true,privacy_read:true,personal_signature:true,public_image:false,method:'in_person_handover_simple',identity_check:'declared_by_club'};
  await q("insert into kx_enrollment_sheet_private.records(id,club_id,socio_id,state,snapshot,snapshot_hash,signed_at,signer,strokes) values($1,$2,$3,'signed',$4,kx_enrollment_sheet_private.hash($4),now()-interval '1 day',$5,$6)",[x.r,C,x.m,JSON.stringify(snapshot),JSON.stringify(signer),JSON.stringify([[[0.1,0.1],[0.2,0.2]]])]);
  await q("update kx_enrollment_sheet_private.records r set evidence_hash=kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at)) where r.id=$1",[x.r]);
  await q("update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-'||repeat('x',1400000)||E'\\n%KOMBAX-EVIDENCE:'||evidence_hash||E'\\n','UTF8'),pdf_archived_at=now() where id=$1",[x.r]);
  await q("update kx_enrollment_sheet_private.records set pdf_hash=encode(sha256(pdf_bytes),'hex') where id=$1",[x.r]);
  await act(MAN);const pending=await value("select public.kx_enrollment_age_manager_request_20253($1,$2,$3,$4,current_date-1,'identity_original','existing_written',true,true) v",[C,x.m,x.r,x.g]);
  await act(OWNER);const approval=await value("select public.kx_enrollment_age_owner_decide_20253($1,1,'approve','1990-01-01',$2,'identity_original',true,true,now()+interval '20 days',true) v",[pending.case,x.name]);assert.equal(approval.current,true);
  await act(MAN);const prepared=await value('select public.kx_member_sport_transition_prepare_enrollment_20253($1,$2,$3,$4,2,1,0,true) v',[C,x.m,x.g,pending.case]);assert.equal(prepared.ready,true);
  const published=await value('select public.kx_member_sport_public_set_20237($1,$2,$3,1,0,true,true) v',[C,x.m,prepared.candidate]);x.slug=published.slug;
  await db.exec('reset role');
 }
 await act('','anon');
 const searches=[],details=[];
 for(let i=0;i<5;i++){let t=performance.now();const list=await value('select count(*)::int from public.kx_directory_search_v1(p_limit=>50)');searches.push(Math.round(performance.now()-t));assert.equal(list,Math.min(count,50));t=performance.now();const d=await value('select public.kx_directory_profile_v2($1)',[rows[i%count].slug]);details.push(Math.round(performance.now()-t));assert.ok(d?.public_name);}
 console.log(JSON.stringify({syntheticRows:count,pdfPayloadBytes:1400000,searchMs:searches,detailMs:details,note:'local isolated PG synthetic microbenchmark; not production SLA or real-user certification'}));
}finally{await db.close();}
