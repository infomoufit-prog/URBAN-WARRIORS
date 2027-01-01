import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=new PGlite(),id=n=>'86000000-0000-4000-8000-'+String(n).padStart(12,'0'),C=id(1),M=id(2),A=id(3),R=id(4),G=id(5),OTHER=id(6);let count=0;
const q=async(sql,args=[])=>db.query(sql,args);const value=async(sql,args=[])=>Object.values((await q(sql,args)).rows[0]||{})[0];
const ref=async(args=[C,M,A,R,G])=>value('select kx_club_fighter_private.enrollment_age_reference_fingerprint_20253($1,$2,$3,$4,$5)',args);
const ok=(label,p)=>{assert.ok(p,label);count++;};
try{
 // Synthetic minimal fixture with actual legacy hash/stroke validator; pre-existing authority,
 // account epoch and native binding are modeled interfaces, not asserted as exact deployed SQL.
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema kx_enrollment_sheet_private;create schema kx_club_fighter_private;
 create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,fecha_nacimiento date,nombre text,apellidos text);
 create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date,actualizado_en timestamptz);
 create table kx_enrollment_sheet_private.records(id uuid primary key,club_id uuid,socio_id uuid,state text,snapshot jsonb,snapshot_hash text,signed_at timestamptz,signer jsonb,strokes jsonb,evidence_hash text,pdf_bytes bytea,pdf_hash text,pdf_archived_at timestamptz);
 create table kx_enrollment_sheet_private.sport_bindings_20247(record_id uuid,account_id uuid,club_id uuid,socio_id uuid,basic_withdrawn_at timestamptz,integrity_valid boolean);
 create table kx_club_fighter_private.publication_grants(id uuid primary key,club_id uuid,socio_id uuid,account_id uuid,valid boolean);
 create function kx_club_fighter_private.active_holder(c uuid,m uuid,a uuid) returns boolean language sql stable as $$select exists(select 1 from public.socios s where s.club_id=c and s.id=m and s.perfil_id=a and s.estado='activo')$$;
 create function kx_club_fighter_private.grant_current(g uuid) returns boolean language sql stable as $$select coalesce((select valid from kx_club_fighter_private.publication_grants where id=g),false)$$;
 create function kx_club_fighter_private.sport_doc_age_account_epoch(a uuid) returns timestamptz language sql stable as $$select actualizado_en from public.kombax_account_private_r117 where perfil_id=a and fecha_nacimiento<=(current_date-interval '18 years')::date$$;
 create function kx_enrollment_sheet_private.sport_binding_integrity_20247(r kx_enrollment_sheet_private.records) returns boolean language sql stable as $$select exists(select 1 from kx_enrollment_sheet_private.sport_bindings_20247 b where b.record_id=r.id and b.integrity_valid)$$;
 `);
 const legacy=readFileSync('supabase/deploy/core_2027_member_enrollment_sheet_20235_REVIEW.sql','utf8');
 for(const name of ['hash','valid_strokes']){const match=legacy.match(new RegExp('create function kx_enrollment_sheet_private\\.'+name+'\\([\\s\\S]*?\\$\\$;', 'i'));assert.ok(match,name);await db.exec(match[0]);}
 await db.exec(readFileSync('docs/review/enrollment-age-reference-20253_REVIEW.sql','utf8'));
 await q("insert into public.socios values($1,$2,$3,'activo','1990-01-01','Persona','DEMO')",[M,C,A]);await q("insert into public.kombax_account_private_r117 values($1,'1990-01-01',now())",[A]);await q("insert into kx_club_fighter_private.publication_grants values($1,$2,$3,$4,true)",[G,C,M,A]);
 const seed=async(record=R,version='ES-20235.1',opt={})=>{
   const snapshot={version,dob:opt.dob||'1990-01-01',minor:opt.minor??false,member_name:'Persona DEMO'};
   const signer={name:opt.name||'Persona DEMO',relationship:opt.rel||'titular',terms_accepted:true,privacy_read:true,personal_signature:true,public_image:false,method:version==='ES-20235.3'?'authenticated_holder_handover_simple':'in_person_handover_simple',identity_check:version==='ES-20235.3'?'authenticated_bound_holder':'declared_by_club'};
   const strokes=opt.strokes||[[[0.1,0.1],[0.2,0.2]]];
   await q(`insert into kx_enrollment_sheet_private.records(id,club_id,socio_id,state,snapshot,snapshot_hash,signed_at,signer,strokes)
   values($1,$2,$3,$4,$5,kx_enrollment_sheet_private.hash($5),now()-$6::interval,$7,$8)
   on conflict(id) do update set state=excluded.state,snapshot=excluded.snapshot,snapshot_hash=excluded.snapshot_hash,signed_at=excluded.signed_at,signer=excluded.signer,strokes=excluded.strokes`,[record,C,M,opt.state||'signed',snapshot,opt.signedDays||'1 day',signer,strokes]);
   await q(`update kx_enrollment_sheet_private.records r set evidence_hash=kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at)) where r.id=$1`,[record]);
   await q("update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-'||repeat('x',100)||E'\\n%KOMBAX-EVIDENCE:'||evidence_hash||E'\\n','UTF8'),pdf_archived_at=now() where id=$1",[record]);
   await q("update kx_enrollment_sheet_private.records set pdf_hash=encode(sha256(pdf_bytes),'hex') where id=$1",[record]);
 };
 await seed();ok('initial OFF',await ref()===null);
 for(const role of ['anon','authenticated','service_role']){
  ok(role+' cannot execute private helper',await value("select has_function_privilege($1,'kx_club_fighter_private.enrollment_age_reference_fingerprint_20253(uuid,uuid,uuid,uuid,uuid)','execute')",[role])===false);
  ok(role+' cannot select private gate',await value("select has_table_privilege($1,'kx_club_fighter_private.enrollment_age_reference_gate_20253','select')",[role])===false);
 }
 ok('gate RLS enabled',await value("select relrowsecurity from pg_class where oid='kx_club_fighter_private.enrollment_age_reference_gate_20253'::regclass")===true);
 await db.exec("update kx_club_fighter_private.enrollment_age_reference_gate_20253 set enabled=true");const first=await ref();ok('legacy source candidate opaque only',/^[a-f0-9]{64}$/.test(first));ok('stable source digest',await ref()===first);
 for(const i of [0,1,2,3,4]){const args=[C,M,A,R,G];args[i]=OTHER;ok('wrong scoped argument '+i,await ref(args)===null);}
 await q("update kx_club_fighter_private.publication_grants set valid=false where id=$1",[G]);ok('revoked or negative grant denies',await ref()===null);await q("update kx_club_fighter_private.publication_grants set valid=true where id=$1",[G]);
 await q("update public.socios set estado='baja' where id=$1",[M]);ok('inactive member',await ref()===null);await q("update public.socios set estado='activo' where id=$1",[M]);
 await q("update public.socios set perfil_id=$1 where id=$2",[OTHER,M]);ok('relinked account',await ref()===null);await q("update public.socios set perfil_id=$1 where id=$2",[A,M]);
 await q("update public.kombax_account_private_r117 set fecha_nacimiento='1991-01-01' where perfil_id=$1",[A]);ok('account DOB mismatch',await ref()===null);await q("update public.kombax_account_private_r117 set fecha_nacimiento='1990-01-01' where perfil_id=$1",[A]);
 await q("update public.kombax_account_private_r117 set actualizado_en=actualizado_en+interval '1 second' where perfil_id=$1",[A]);ok('account epoch binding changes',await ref()!==first);
 await q("insert into public.socios values($1,$2,$3,'activo','1990-01-01','Persona','DEMO')",[OTHER,C,A]);ok('ambiguous active member binding',await ref()===null);await q('delete from public.socios where id=$1',[OTHER]);
 for(const [label,opt] of [['pending',{state:'pending'}],['not adult',{minor:true}],['wrong DOB',{dob:'1991-01-01'}],['guardian',{rel:'tutor_legal'}],['wrong signer',{name:'Another DEMO'}],['invalid strokes',{strokes:[]}],['expired source',{signedDays:'366 days'}],['future source',{signedDays:'-1 day'}]]){await seed(R,'ES-20235.1',opt);ok(label,await ref()===null);}
 await seed();await q("update kx_enrollment_sheet_private.records set snapshot_hash=repeat('a',64) where id=$1",[R]);ok('tampered snapshot',await ref()===null);await seed();await q("update kx_enrollment_sheet_private.records set evidence_hash=repeat('b',64) where id=$1",[R]);ok('tampered signature evidence',await ref()===null);await seed();await q("update kx_enrollment_sheet_private.records set pdf_hash=repeat('c',64) where id=$1",[R]);ok('tampered PDF',await ref()===null);await seed();await q("update kx_enrollment_sheet_private.records set pdf_bytes=convert_to('%PDF-'||repeat('x',150),'UTF8') where id=$1",[R]);await q("update kx_enrollment_sheet_private.records set pdf_hash=encode(sha256(pdf_bytes),'hex') where id=$1",[R]);ok('missing evidence marker even matching PDF hash',await ref()===null);
 await seed();await seed(OTHER,'ES-20235.1',{signedDays:'1 hour'});ok('later signed record invalidates old',await ref()===null);ok('latest eligible source',/^[a-f0-9]{64}$/.test(await ref([C,M,A,OTHER,G])));await q('delete from kx_enrollment_sheet_private.records where id=$1',[OTHER]);
 await seed(R,'ES-20235.2');ok('legacy .2 reference eligible only',/^[a-f0-9]{64}$/.test(await ref()));
 await seed(R,'ES-20235.3');ok('native binding required',await ref()===null);await q('insert into kx_enrollment_sheet_private.sport_bindings_20247 values($1,$2,$3,$4,null,true)',[R,A,C,M]);ok('native reference eligible only',/^[a-f0-9]{64}$/.test(await ref()));await q("update kx_enrollment_sheet_private.sport_bindings_20247 set basic_withdrawn_at=now() where record_id=$1",[R]);ok('native withdrawal denies',await ref()===null);await q("update kx_enrollment_sheet_private.sport_bindings_20247 set basic_withdrawn_at=null,integrity_valid=false where record_id=$1",[R]);ok('native invalid binding denies',await ref()===null);
 await db.exec("update kx_club_fighter_private.enrollment_age_reference_gate_20253 set enabled=false");ok('gate rollback disables candidate',await ref()===null);
 console.log('PASS',count,'private enrollment reference integrity checks, OFF/ACL/revocation/metadata tampering; no age approval or publication path');
}finally{await db.close();}
