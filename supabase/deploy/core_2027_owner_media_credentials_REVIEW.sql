-- UNAPPLIED REVIEW ONLY. Exact Owner credential review; no consent/identity/public image grant.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_club_card_guardian_review_v1(uuid,integer,text,uuid,date,boolean)') and md5(prosrc)='bd05f189daba67d73b8ce41f7cf6d1d6')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('kx_sport_id_private.owner_review(uuid,timestamp with time zone,text,text)') and md5(prosrc)='f4a259cb187e7c93de98fa5ead70de69')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_sport_id_owner_review_v1(uuid,timestamp with time zone,text,text)') and md5(prosrc)='2be9244ec5362de5aa552b7099c746c0')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_member_sport_age_owner_read_20237(uuid,uuid)') and md5(prosrc)='fd166dd456ce6df315e39a8d16734937')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_sport_doc_age_owner_read_20237(uuid,uuid)') and md5(prosrc)='425d4aa2345b13c2c1270c70c5ed69ff')
 then raise exception 'OWNER_MEDIA_PREDECESSOR_REQUIRED';end if;
end $guard$;
create schema kx_owner_media_credentials_review;
revoke all on schema kx_owner_media_credentials_review from public,anon,authenticated;
create table kx_owner_media_credentials_review.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_owner_media_credentials_review.gate values(true,false);
create table kx_owner_media_credentials_review.audit(request_id uuid primary key,actor uuid not null,subject_type text not null,subject_id uuid not null,kind text not null,row_id uuid not null,decision text not null,fingerprint jsonb not null,before_state text not null,after_state text not null,created_at timestamptz not null default now());
alter table kx_owner_media_credentials_review.gate enable row level security;
alter table kx_owner_media_credentials_review.audit enable row level security;
revoke all on all tables in schema kx_owner_media_credentials_review from public,anon,authenticated;
create function kx_owner_media_credentials_review.guardian(p_club uuid,p_row uuid)
returns jsonb language sql stable security definer set search_path='' as $f$
 with x as (
 select jsonb_build_object('id',r.id,'case_reference',right(r.id::text,8),'requested_at',r.requested_at,'state',r.state,'version',r.revision,'expires_on',r.expires_on,
 'current',case when r.state='verified' then kx_club_card_private.guardian_current(r.id,r.club_id,r.socio_id,r.guardian_user) else false end,
 'approval_available',false) v
 from kx_club_card_private.guardian_requests r join public.socios s on s.id=r.socio_id and s.club_id=r.club_id
 where r.club_id=p_club and r.id=p_row and r.guardian_user<>auth.uid())
 select x.v||jsonb_build_object('revision',md5(x.v::text)) from x;
$f$;
create function kx_owner_media_credentials_review.sport_id(p_account uuid,p_card uuid)
returns jsonb language sql stable security definer set search_path='' as $f$
 with x as (
 select jsonb_build_object('id',c.id,'state',c.state,'tier',c.tier,'requested_tier',c.requested_tier,'updated_at',c.updated_at,'expires_at',c.expires_at,
 'profile_verified',exists(select 1 from public.perfiles_kombax_directos p where p.id=c.profile_id and p.perfil_id=c.account_id and p.estado='activo' and p.moderacion_estado='normal' and p.verificacion_estado='verificado' and p.tipo in('competidor','profesional')),
 'approval_available',c.state='active' and c.expires_at>now() and c.tier<>c.requested_tier and c.requested_tier in('advanced','pro')
 and kx_sport_id_private.eligible_account(c.account_id) and exists(select 1 from public.perfiles_kombax_directos p where p.id=c.profile_id and p.perfil_id=c.account_id and p.estado='activo' and p.moderacion_estado='normal' and p.verificacion_estado='verificado' and p.tipo in('competidor','profesional'))
 and exists(select 1 from public.kombax_account_private_r117 p where p.perfil_id=c.account_id and p.fecha_nacimiento<=(current_date-interval '16 years')::date)) v
 from kx_sport_id_private.cards c where c.id=p_card and c.account_id=p_account and c.account_id<>auth.uid())
 select x.v||jsonb_build_object('revision',md5(x.v::text)) from x;
$f$;
create function kx_owner_media_credentials_review.age_case(p_account uuid,p_grant uuid,p_kind text)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare s jsonb;
begin
 if p_kind='existing_age' then
 s:=public.kx_member_sport_age_owner_read_20237(p_account,p_grant);
 return jsonb_build_object('grant',p_grant,'kind',p_kind,'current',s->'current','enabled',s->'enabled','grant_current',s->'grant_current','has_decision',s->'has_decision',
 'evidence_available',case when jsonb_typeof(s->'sources')='array' then jsonb_array_length(s->'sources')>0 else false end);
 elsif p_kind='document_age' then
 s:=public.kx_sport_doc_age_owner_read_20237(p_account,p_grant);
 return jsonb_build_object('grant',p_grant,'kind',p_kind,'current',s->'current','enabled',s->'enabled','state',s->'state','review_ready',s->'review_ready');
 end if;
 return null;
end $f$;
revoke all on function kx_owner_media_credentials_review.guardian(uuid,uuid),kx_owner_media_credentials_review.sport_id(uuid,uuid),kx_owner_media_credentials_review.age_case(uuid,uuid,text) from public,anon,authenticated;
create function public.app_kx_owner_media_credentials_read_review(p_type text,p_subject uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare rows jsonb:='[]';sid jsonb:='[]';age jsonb:='[]';docage jsonb:='[]';card jsonb;technical jsonb;records jsonb;club_active boolean;media jsonb;
begin
 if not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_subject is null or p_type is null or p_type not in('club','account') then raise exception 'OWNER_MEDIA_SUBJECT_INVALID';end if;
 select jsonb_build_object('private_card',c.enabled,'documentary',c.documentary_enabled,'roster_portrait',c.roster_portrait_enabled,
 'card_portrait',(select enabled from kx_club_card_private.portrait_config_v1 where singleton),
 'card_federation_seal',(select enabled from kx_club_card_private.federation_seal_config_20238 where singleton),
 'public_sport',(select enabled from kx_club_fighter_private.publication_config where singleton),
 'private_sport_portrait',(select private_enabled from kx_club_fighter_private.member_portrait_config_20241 where singleton),
 'public_sport_portrait',(select public_enabled from kx_club_fighter_private.member_portrait_config_20241 where singleton),
 'federation_document_share',(select enabled from kx_fed_doc_share_private.config where id),
 'sport_id_portrait',(select enabled from kx_sport_id_private.portrait_write_config_v2 where singleton))
 into technical from kx_club_card_private.config c where c.singleton;
 if p_type='club' then
 select activo into club_active from public.clubes where id=p_subject;if not found then raise exception 'OWNER_MEDIA_SUBJECT_INVALID';end if;
 select coalesce(jsonb_agg(kx_owner_media_credentials_review.guardian(p_subject,q.id) order by q.requested_at desc,q.id),'[]'::jsonb) into rows
 from (select r.id,r.requested_at from kx_club_card_private.guardian_requests r join public.socios s on s.id=r.socio_id and s.club_id=r.club_id
 where r.club_id=p_subject and r.guardian_user<>auth.uid() and r.state in('pending','verified','rejected','revoked','expired') order by r.requested_at desc,r.id limit 100) q;
 -- Documentary aggregates are recorded status, not proof of effective scope. No names, DOB, evidence IDs, document or media bytes.
 select jsonb_build_object('recorded_approved',count(*) filter(where state='approved' and revoked_at is null and expires_on>=current_date),
 'recorded_expired',count(*) filter(where state='approved' and expires_on<current_date),
 'recorded_denied',count(*) filter(where state='denied'),'recorded_revoked',count(*) filter(where state='revoked'),
 'recorded_private_portrait',count(*) filter(where state='approved' and revoked_at is null and expires_on>=current_date and portrait_local),
 'recorded_documentary',count(*) filter(where state='approved' and revoked_at is null and expires_on>=current_date and source_kind in('club_document','club_document_roster')))
 into records from (select distinct on(socio_id) state,revoked_at,expires_on,portrait_local,source_kind from kx_club_card_private.consents where club_id=p_subject order by socio_id,version desc) c;
 media:=public.kx_club_event_media_policy_status_next(p_subject);
 else
 if p_subject=auth.uid() or not exists(select 1 from auth.users where id=p_subject and deleted_at is null) then raise exception 'OWNER_MEDIA_SUBJECT_INVALID';end if;
 select coalesce(jsonb_agg(kx_owner_media_credentials_review.sport_id(p_subject,c.id) order by c.updated_at desc,c.id),'[]'::jsonb) into sid from (select id,updated_at from kx_sport_id_private.cards where account_id=p_subject order by updated_at desc,id limit 20)c;
 select coalesce(jsonb_agg(kx_owner_media_credentials_review.age_case(p_subject,g.id,'existing_age') order by g.granted_at desc,g.id),'[]'::jsonb) into age
 from (select id,granted_at from kx_club_fighter_private.publication_grants where account_id=p_subject order by granted_at desc,id limit 30)g;
 select coalesce(jsonb_agg(kx_owner_media_credentials_review.age_case(p_subject,g.grant_id,'document_age')),'[]'::jsonb) into docage
 from (select grant_id from kx_club_fighter_private.sport_doc_age_referrals where account_id=p_subject limit 30)g;
 end if;
 return jsonb_build_object('ok',true,'review_only',true,'subject',jsonb_build_object('type',p_type,'id',p_subject,'club_active',club_active),'gate_enabled',coalesce((select enabled from kx_owner_media_credentials_review.gate where singleton),false),
 'guardian_requests',rows,'sport_ids',sid,'existing_age_cases',age,'document_age_cases',docage,'recorded_card_scopes',records,'technical',technical,'club_event_media',media,'transport_readiness','not_checked','consent_override',false);
end $f$;
create function public.app_kx_owner_media_credentials_decide_review(p_type text,p_subject uuid,p_kind text,p_row uuid,p_revision text,p_decision text,p_reason text,p_request uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare actor uuid:=auth.uid();e boolean;prior kx_owner_media_credentials_review.audit;f jsonb;v jsonb;fresh jsonb;r jsonb;st text;
begin
 if actor is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_subject is null or p_row is null or p_request is null or p_confirm is distinct from true or p_decision is null or char_length(btrim(coalesce(p_reason,''))) not between 10 and 500
 or p_type is null or p_kind is null or not ((p_type='club' and p_kind='guardian') or (p_type='account' and p_kind='sport_id'))
 then raise exception 'OWNER_MEDIA_INVALID';end if;
 select enabled into e from kx_owner_media_credentials_review.gate where singleton for share;
 if e is distinct from true then raise exception 'OWNER_MEDIA_REVIEW_OFF' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('kx-owner-media:'||p_request::text,0));
 f:=jsonb_build_object('type',p_type,'subject',p_subject,'kind',p_kind,'row',p_row,'revision',p_revision,'decision',p_decision,'reason',btrim(p_reason));
 select * into prior from kx_owner_media_credentials_review.audit where request_id=p_request;
 if found and(prior.actor<>actor or prior.fingerprint<>f) then raise exception 'OWNER_MEDIA_REQUEST_CONFLICT';end if;
 if p_kind='guardian' then
  v:=kx_owner_media_credentials_review.guardian(p_subject,p_row);
 else
  if p_subject=actor or not exists(select 1 from auth.users where id=p_subject and deleted_at is null) then raise exception 'OWNER_MEDIA_SCOPE';end if;
  v:=kx_owner_media_credentials_review.sport_id(p_subject,p_row);
 end if;
 if v is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_MEDIA_SCOPE';end if;
 if prior.request_id is not null then return jsonb_build_object('ok',true,'review_only',true,'reused',true,'request_id',p_request,'subject',p_subject,'kind',p_kind,'data',v,'original_decision',prior.decision,'consent_granted',false);end if;
 if p_revision is distinct from v->>'revision' then raise exception 'OWNER_MEDIA_STALE';end if;
 st:=v->>'state';
 if p_kind='guardian' then
  -- The existing guardian approval RPC treats non-null evidence_ref as a reference supplied by Owner; it does not prove canonical document linkage.
  -- This adapter explicitly forbids approval. Original evidence workflow remains separate.
  if p_decision='approve' then raise exception 'OWNER_MEDIA_GUARDIAN_EVIDENCE_REQUIRED';end if;
  if not ((st='pending' and p_decision='reject') or (st='verified' and p_decision='revoke')) then raise exception 'OWNER_MEDIA_TRANSITION';end if;
  -- Existing review obtains subject locks before its row lock; do not invert its lock order. Revision guard serializes concurrent native decisions.
  r:=public.kx_club_card_guardian_review_v1(p_row,(v->>'version')::integer,p_decision,null,null,true);
  fresh:=kx_owner_media_credentials_review.guardian(p_subject,p_row);
  if fresh->>'state' is distinct from (case p_decision when 'reject' then 'rejected' else 'revoked' end) or (fresh->>'version')::integer is distinct from (v->>'version')::integer+1 then raise exception 'OWNER_MEDIA_UNCONFIRMED';end if;
 else
  if st<>'active' or p_decision not in('approve','reject','downgrade','revoke') then raise exception 'OWNER_MEDIA_TRANSITION';end if;
  if p_decision='approve' and coalesce((v->>'approval_available')::boolean,false)=false then raise exception 'OWNER_MEDIA_SPORT_ID_EVIDENCE_REQUIRED';end if;
  if p_decision='reject' and ((v->>'expires_at')::timestamptz<=now() or v->>'tier'=v->>'requested_tier') then raise exception 'OWNER_MEDIA_TRANSITION';end if;
  if p_decision='downgrade' and v->>'tier'='sport' then raise exception 'OWNER_MEDIA_TRANSITION';end if;
  r:=public.kx_sport_id_owner_review_v1(p_row,(v->>'updated_at')::timestamptz,p_decision,btrim(p_reason));
  fresh:=kx_owner_media_credentials_review.sport_id(p_subject,p_row);
  if fresh is null or r->>'id' is distinct from p_row::text or fresh->>'updated_at' is distinct from r->>'updated_at'
   or p_decision='approve' and fresh->>'tier' is distinct from v->>'requested_tier'
   or p_decision='reject' and fresh->>'requested_tier' is distinct from fresh->>'tier'
   or p_decision='downgrade' and (fresh->>'tier' is distinct from 'sport' or fresh->>'requested_tier' is distinct from 'sport')
   or p_decision='revoke' and fresh->>'state' is distinct from 'revoked' then raise exception 'OWNER_MEDIA_UNCONFIRMED';end if;
 end if;
 if fresh is null or not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_MEDIA_SCOPE';end if;
 insert into kx_owner_media_credentials_review.audit values(p_request,actor,p_type,p_subject,p_kind,p_row,p_decision,f,st,fresh->>'state',now());
 return jsonb_build_object('ok',true,'review_only',true,'reused',false,'request_id',p_request,'subject',p_subject,'kind',p_kind,'data',fresh,'consent_granted',false);
end $f$;
revoke all on function public.app_kx_owner_media_credentials_read_review(text,uuid),public.app_kx_owner_media_credentials_decide_review(text,uuid,text,uuid,text,text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_owner_media_credentials_read_review(text,uuid),public.app_kx_owner_media_credentials_decide_review(text,uuid,text,uuid,text,text,text,uuid,boolean) to authenticated;
commit;
