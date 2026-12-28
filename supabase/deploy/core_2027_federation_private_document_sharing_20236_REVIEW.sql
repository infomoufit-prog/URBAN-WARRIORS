-- REVIEW ONLY. Disabled until holder/manager UI, Edge and privacy review are complete.
-- Adult linked holder consent only. No global, implied, or guardian permission.
begin;
create schema if not exists kx_fed_doc_share_private;
revoke all on schema kx_fed_doc_share_private from public,anon,authenticated;
create table kx_fed_doc_share_private.config(id boolean primary key default true check(id),enabled boolean not null default false);
insert into kx_fed_doc_share_private.config values(true,false);
create table kx_fed_doc_share_private.grants(
 id uuid primary key default gen_random_uuid(), club_id uuid not null, federation_id uuid not null, document_id uuid not null references kx_entity_docs_private.documents(id), socio_id uuid not null, holder_id uuid not null,
 term_id uuid not null references kx_fed_aff_private.terms(id), purpose text not null check(purpose='license_review'),
 scope_version text not null, requested_by uuid not null, request_id uuid not null unique, requested_at timestamptz not null default now(), consented_at timestamptz, confirmed_by uuid, confirmed_at timestamptz, revoked_at timestamptz, revoked_by uuid, revision integer not null default 1,
 check((confirmed_at is null)=(confirmed_by is null)),check((revoked_at is null)=(revoked_by is null)),check(confirmed_at is null or consented_at is not null),foreign key(club_id,socio_id) references public.socios(club_id,id));
create unique index kx_fed_doc_share_active on kx_fed_doc_share_private.grants(document_id,federation_id,purpose) where revoked_at is null;
create table kx_fed_doc_share_private.audit(id bigint generated always as identity primary key, grant_id uuid not null references kx_fed_doc_share_private.grants(id), actor uuid not null, operation text not null check(operation in ('requested','holder_consented','manager_confirmed','revoked','access_checked')),at timestamptz not null default now());
alter table kx_fed_doc_share_private.config enable row level security;alter table kx_fed_doc_share_private.grants enable row level security;alter table kx_fed_doc_share_private.audit enable row level security;
revoke all on all tables in schema kx_fed_doc_share_private from public,anon,authenticated;
create function kx_fed_doc_share_private.enabled() returns boolean language sql stable set search_path='' as $$select coalesce((select enabled from kx_fed_doc_share_private.config where id),false)$$;
create function kx_fed_doc_share_private.candidate(p_club uuid,p_fed uuid,p_doc uuid,p_term uuid,p_purpose text)
returns table(socio uuid,holder uuid,scope_version text,storage_path text,mime_type text,size_bytes bigint,filename text) language sql stable security definer set search_path='' as $$
select l.socio_id,s.perfil_id,encode(sha256(convert_to(jsonb_build_array(l.document_id,l.digest,l.socio_id,s.perfil_id,p_fed,t.id,t.valid_from,t.valid_until,r.updated_at,p_purpose,'adult-holder-v1')::text,'UTF8')),'hex'),d.storage_path,d.mime_type,d.tamano_bytes,d.filename
from kx_entity_docs_private.member_federation_links l
join kx_entity_docs_private.documents d on d.id=l.document_id and d.club_id=l.club_id and d.category='federativas' and d.estado='vigente'
join public.socios s on s.club_id=l.club_id and s.id=l.socio_id
join kx_fed_aff_private.terms t on t.id=p_term and t.club_id=l.club_id and t.federation_profile_id=p_fed and t.ended_at is null and current_date between t.valid_from and t.valid_until
join kx_fed_aff_private.requests q on q.id=t.request_id and q.status='accepted' and q.club_id=t.club_id and q.federation_profile_id=t.federation_profile_id
join public.kombax_federation_club_relationships_v200 r on r.id=t.relationship_id and r.club_id=t.club_id and r.federation_profile_id=t.federation_profile_id and r.status='active'
join public.perfiles_kombax_directos f on f.id=p_fed and f.tipo='federacion' and f.estado='activo' and f.verificacion_estado='verificado'
where l.club_id=p_club and l.document_id=p_doc and p_purpose='license_review' and l.kind in ('card','license','certificate') and kx_club_card_private.adult_holder(l.club_id,l.socio_id,s.perfil_id) and d.mime_type in ('application/pdf','image/jpeg','image/png','image/webp') and d.storage_path like p_club::text||'/'||p_doc::text||'.%' and kx_fed_doc_share_private.enabled()
$$;
create function kx_fed_doc_share_private.auth_live() returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))$$;
create function public.app_kx_fed_doc_share_request_20236(p_club uuid,p_fed uuid,p_doc uuid,p_term uuid,p_purpose text,p_request uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c record; g kx_fed_doc_share_private.grants;
begin
 if p_confirm is distinct from true or p_request is null or not kx_fed_doc_share_private.auth_live() or not kx_entity_docs_private.allowed(p_club,'federativas',true) then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 select * into c from kx_fed_doc_share_private.candidate(p_club,p_fed,p_doc,p_term,p_purpose);if not found then raise exception 'FED_DOC_SHARE_UNAVAILABLE';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_doc::text||':'||p_fed::text||':'||p_purpose,0));
 select * into c from kx_fed_doc_share_private.candidate(p_club,p_fed,p_doc,p_term,p_purpose);if not found then raise exception 'FED_DOC_SHARE_UNAVAILABLE';end if;
 if exists(select 1 from kx_fed_doc_share_private.grants x where x.request_id=p_request and (x.club_id<>p_club or x.federation_id<>p_fed or x.document_id<>p_doc or x.term_id<>p_term or x.purpose<>p_purpose or x.requested_by<>auth.uid())) then raise exception 'FED_DOC_SHARE_REUSED';end if;
 -- Existing valid consent is reused for this exact asset, member, counterpart, term and purpose.
 select * into g from kx_fed_doc_share_private.grants where document_id=p_doc and federation_id=p_fed and purpose=p_purpose and revoked_at is null for update;
 if found then
  if g.club_id<>p_club or g.term_id<>p_term or g.scope_version<>c.scope_version or g.consented_at<now()-interval '30 days' then raise exception 'FED_DOC_SHARE_STALE';end if;
  return jsonb_build_object('id',g.id,'revision',g.revision,'scope_version',g.scope_version,'status',case when g.confirmed_at is not null then 'granted' when g.consented_at is not null then 'holder_consented' else 'awaiting_holder' end);
 end if;
 insert into kx_fed_doc_share_private.grants(club_id,federation_id,document_id,socio_id,holder_id,term_id,purpose,scope_version,requested_by,request_id) values(p_club,p_fed,p_doc,c.socio,c.holder,p_term,p_purpose,c.scope_version,auth.uid(),p_request) on conflict(request_id) do nothing returning * into g;
 if not found then select * into g from kx_fed_doc_share_private.grants where request_id=p_request;if not found or g.club_id<>p_club or g.federation_id<>p_fed or g.document_id<>p_doc or g.term_id<>p_term or g.purpose<>p_purpose or g.requested_by<>auth.uid() or g.scope_version<>c.scope_version or g.revoked_at is not null then raise exception 'FED_DOC_SHARE_REUSED';end if;
 else insert into kx_fed_doc_share_private.audit(grant_id,actor,operation) values(g.id,auth.uid(),'requested');end if;
 return jsonb_build_object('id',g.id,'revision',g.revision,'scope_version',g.scope_version,'status',case when g.confirmed_at is not null then 'granted' when g.consented_at is not null then 'holder_consented' else 'awaiting_holder' end);
end$$;
create function public.app_kx_fed_doc_share_decide_20236(p_grant uuid,p_revision integer,p_scope text,p_action text,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_fed_doc_share_private.grants; c record;
begin
 if p_confirm is distinct from true or not kx_fed_doc_share_private.auth_live() then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 select * into g from kx_fed_doc_share_private.grants where id=p_grant for update;
 if not found or g.revision is distinct from p_revision or g.scope_version is distinct from p_scope or g.revoked_at is not null then raise exception 'FED_DOC_SHARE_STALE';end if;
 if p_action='revoke' then
  if auth.uid()<>g.holder_id and not kx_entity_docs_private.allowed(g.club_id,'federativas',true) then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
  update kx_fed_doc_share_private.grants set revoked_at=now(),revoked_by=auth.uid(),revision=revision+1 where id=g.id returning * into g;
 else
  select * into c from kx_fed_doc_share_private.candidate(g.club_id,g.federation_id,g.document_id,g.term_id,g.purpose);
  if not found or c.scope_version<>g.scope_version or c.holder<>g.holder_id or c.socio<>g.socio_id then raise exception 'FED_DOC_SHARE_STALE';end if;
  if p_action='holder_consented' and auth.uid()=g.holder_id and g.consented_at is null then update kx_fed_doc_share_private.grants set consented_at=now(),revision=revision+1 where id=g.id returning * into g;
  elsif p_action='manager_confirmed' and g.consented_at>=now()-interval '30 days' and g.confirmed_at is null and auth.uid()<>g.holder_id and kx_entity_docs_private.allowed(g.club_id,'federativas',true) then update kx_fed_doc_share_private.grants set confirmed_by=auth.uid(),confirmed_at=now(),revision=revision+1 where id=g.id returning * into g;
  else raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 end if;
 insert into kx_fed_doc_share_private.audit(grant_id,actor,operation) values(g.id,auth.uid(),case when p_action='revoke' then 'revoked' else p_action end);
 return jsonb_build_object('id',g.id,'revision',g.revision,'scope_version',g.scope_version,'status',case when g.revoked_at is not null then 'revoked' when g.confirmed_at is not null then 'granted' else 'holder_consented' end);
end$$;
-- Private review/list for a specific actor, never the source roster or object location.
create function public.app_kx_fed_doc_share_list_20236(p_side text,p_subject uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_fed_doc_share_private.auth_live() or not kx_fed_doc_share_private.enabled() or p_side not in ('club','holder','federation') or p_side='club' and not kx_entity_docs_private.allowed(p_subject,'federativas',false) or p_side='holder' and p_subject<>auth.uid() or p_side='federation' and not coalesce(public.app_kombax_federation_team_has_capability_v200(p_subject,'federation.licenses.read'),false) then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.requested_at desc) from (select g.id,g.revision,g.scope_version,g.purpose,g.federation_id,g.document_id,f.nombre_publico federation_name,c.filename,c.mime_type,g.requested_at,case when g.revoked_at is not null then 'revoked' when c.scope_version is distinct from g.scope_version or g.consented_at<now()-interval '30 days' then 'unavailable' when g.confirmed_at is not null then 'granted' when g.consented_at is not null then 'holder_consented' else 'awaiting_holder' end status
 from kx_fed_doc_share_private.grants g join public.perfiles_kombax_directos f on f.id=g.federation_id left join lateral kx_fed_doc_share_private.candidate(g.club_id,g.federation_id,g.document_id,g.term_id,g.purpose)c on true
 where p_side='club' and g.club_id=p_subject or p_side='holder' and g.holder_id=p_subject or p_side='federation' and g.federation_id=p_subject and g.revoked_at is null and g.confirmed_at is not null and g.consented_at>=now()-interval '30 days' and c.scope_version=g.scope_version order by g.requested_at desc limit 100)x),'[]'::jsonb);
end$$;
-- Exact authenticated recipient only; never grant storage SELECT or signed URL.
create function public.app_kx_fed_doc_share_access_20236(p_grant uuid,p_fed uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_fed_doc_share_private.grants;c record;
begin
 if not kx_fed_doc_share_private.auth_live() then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 select * into g from kx_fed_doc_share_private.grants where id=p_grant and federation_id=p_fed and revision=p_revision and revoked_at is null;
 if not found or (auth.uid()<>g.holder_id and (g.consented_at is null or g.consented_at<now()-interval '30 days' or g.confirmed_at is null or not coalesce(public.app_kombax_federation_team_has_capability_v200(p_fed,'federation.licenses.read'),false))) then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 select * into c from kx_fed_doc_share_private.candidate(g.club_id,g.federation_id,g.document_id,g.term_id,g.purpose);
 if not found or c.scope_version<>g.scope_version or c.holder<>g.holder_id then raise exception 'FED_DOC_SHARE_DENIED' using errcode='42501';end if;
 insert into kx_fed_doc_share_private.audit(grant_id,actor,operation) values(g.id,auth.uid(),'access_checked');
 return jsonb_build_object('id',g.id,'revision',g.revision,'federation_id',g.federation_id,'club_id',g.club_id,'document_id',g.document_id,'path',c.storage_path,'mime',c.mime_type,'size',c.size_bytes);
end$$;
revoke all on all functions in schema kx_fed_doc_share_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_fed_doc_share_request_20236(uuid,uuid,uuid,uuid,text,uuid,boolean),public.app_kx_fed_doc_share_decide_20236(uuid,integer,text,text,boolean),public.app_kx_fed_doc_share_access_20236(uuid,uuid,integer),public.app_kx_fed_doc_share_list_20236(text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_fed_doc_share_request_20236(uuid,uuid,uuid,uuid,text,uuid,boolean),public.app_kx_fed_doc_share_decide_20236(uuid,integer,text,text,boolean),public.app_kx_fed_doc_share_access_20236(uuid,uuid,integer),public.app_kx_fed_doc_share_list_20236(text,uuid) to authenticated;
commit;
