// Isolated extension of the native enrollment+portrait contract fixture.
// Real native scope, transport, reuse, and club validation DDL are executed.
// Legacy directory eligibility is synthetic exactly as the parent fixture; this is not live certification.
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
export async function installNativeClubValidationFixture(db,{C,M,P}) {
 const e=s=>db.exec(s);
 await e(`alter table kx_club_fighter_private.member_sport_records add column if not exists linked_account uuid;
 alter table kx_club_fighter_private.member_sport_records add column if not exists sporting_name text;
 alter table kx_club_fighter_private.member_sport_records add column if not exists discipline text;
 alter table kx_club_fighter_private.member_sport_records add column if not exists category_kg numeric;
 update kx_club_fighter_private.member_sport_records set linked_account='${P}',sporting_name='DEMO Adulto',discipline='Boxeo' where club_id='${C}' and socio_id='${M}';
 create schema if not exists kx_sport_record_private;
 create table if not exists public.kx_sport_athletes_r280(id uuid primary key,account_id uuid,competitor_id uuid,record_revision bigint,fights int,wins int,losses int,draws int,no_contests int);
 alter table public.kx_sport_athletes_r280 add column if not exists id uuid,add column if not exists record_revision bigint,add column if not exists fights int,add column if not exists wins int,add column if not exists losses int,add column if not exists draws int,add column if not exists no_contests int;
 create table if not exists kx_sport_record_private.grants(id uuid primary key,athlete_id uuid,club_grant_id uuid,allow_public boolean,public_totals boolean);
 alter table kx_directory.self_publication_v1 add column if not exists competitor_id uuid;`);
 const missing=async(sig)=>!(await db.query('select to_regprocedure($1) as v',[sig])).rows[0].v;
 // No canonical Competidor entities exist in this isolated fixture. Canonical ACLs are tested separately by test-club-sport-record-validation-20247-isolated.mjs.
 if(await missing('kx_sport_record_private.current_scope(uuid)'))await e(`create function kx_sport_record_private.current_scope(uuid) returns boolean language sql stable as $$select false$$;`);
 if(await missing('kx_sport_record_private.coherent(uuid,integer,integer,integer,integer,integer)'))await e(`create function kx_sport_record_private.coherent(uuid,int,int,int,int,int) returns boolean language sql stable as $$select false$$;`);
 if(await missing('kx_sport_record_private.allowed(uuid,text,uuid,uuid)'))await e(`create function kx_sport_record_private.allowed(uuid,text,uuid,uuid) returns boolean language sql stable as $$select false$$;`);
 if(await missing('public.kx_club_member_sport_record_read_20237(uuid,uuid)')){
  const source=read('supabase/deploy/core_2027_club_member_sport_record_REVIEW.sql','utf8');const match=source.match(/create function public\.kx_club_member_sport_record_read_20237\([\s\S]*?end\$\$;/i);assert.ok(match,'exact legacy member read contract anchor');await e(match[0]);
 }
 const column=(await db.query("select 1 from information_schema.columns where table_schema='kx_directory' and table_name='member_sports_only_20237' and column_name='public_club'")).rows.length;
 if(!column)await e(`create or replace view kx_directory.member_sports_only_20237 as select p.slug,cl.nombre as public_club from kx_club_fighter_private.member_directory_publications p join kx_club_fighter_private.member_sport_transition_candidates c on c.id=p.candidate_id join public.clubes cl on cl.id=c.club_id;`);
 if(await missing('public.kx_directory_profile_v2(text)'))await e(`create function public.kx_directory_profile_v2(p_slug text) returns jsonb language sql stable as $$select jsonb_build_object('slug',d.slug,'public_club',d.public_club,'full_card','{}'::jsonb) from kx_directory.member_sports_only_20237 d where d.slug=p_slug$$;`);
 if(await missing('public.kx_sport_card_extensions_r280(uuid)'))await e(`create function public.kx_sport_card_extensions_r280(uuid) returns jsonb language sql stable as $$select null::jsonb$$;`);
 await e(read('supabase/deploy/core_2027_club_sport_record_validation_20247_REVIEW.sql','utf8'));
}
export async function testNativeClubValidationPrivateAndPublic(db,{A,P,C,M,cid,slug,actor,pass}){
 const q=(sql,args=[])=>db.query('select '+sql+' v',args).then(r=>r.rows[0].v);
 const marks=()=>q('public.kx_directory_club_record_validation_20247($1)',[slug]);
 const status=()=>q("public.kx_club_sport_validation_status_20247($1,$2,'member',null)",[C,M]);
 const decide=()=>q("public.kx_club_sport_validation_decide_20247($1,$2,'member',null,1,0,'verify',true)",[C,M]);
 await actor(A);pass((await marks()).length===0,'new club validation gate OFF; no projection');
 await assert.rejects(decide,/CLUB_RECORD_VALIDATION_FORBIDDEN/);pass(true,'new club validation write gate OFF');
 await db.exec(read('docs/review/activate-club-sport-record-validation-20247_REVIEW.sql','utf8'));
 await actor(P);await assert.rejects(decide,/CLUB_RECORD_VALIDATION_FORBIDDEN/);pass(true,'native holder signing does not confer club validating role');
 await actor(A);pass((await status()).status==='declared','native consent and public portrait do not automatically validate club summary');
 pass((await decide()).status==='verified','independent private manager attestation works after native consent');
 await actor('');pass((await marks()).length===0,'native photo only cannot expose club-valid totals or validation seal');
 await actor(A);
 // A legacy/bad stored extras row cannot turn the new native consent into permission for totals.
 await db.query('update kx_club_fighter_private.member_public_extras_20241 set totals=true where candidate_id=$1',[cid]);
 try{await actor('');pass(await q('public.kx_member_sport_public_extras_20241($1)',[slug])===null,'native source denies tampered totals row');pass((await marks()).length===0,'combined public seal fails closed when native totals projection rejects');}finally{await actor(A);await db.query('update kx_club_fighter_private.member_public_extras_20241 set totals=false where candidate_id=$1',[cid]);}
}
export async function testNativeClubValidationWithdrawn(db,{A,C,M,slug,actor,pass}){
 const q=(sql,args=[])=>db.query('select '+sql+' v',args).then(r=>r.rows[0].v);
 await actor('');pass((await q('public.kx_directory_club_record_validation_20247($1)',[slug])).length===0,'native withdrawal or latest explicit No cannot expose previously validated private totals');
 await actor(A); // leave actor as parent fixture expected only if caller chooses to invoke at its end
}
