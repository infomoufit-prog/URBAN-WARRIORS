-- REVIEW 20239: exact event-specific credential verification, no attendance/apt write.
begin;
create schema kx_event_fed_credential_private;
revoke all on schema kx_event_fed_credential_private from public,anon,authenticated,service_role;
create table kx_event_fed_credential_private.config(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_event_fed_credential_private.config(singleton) values(true);
alter table kx_event_fed_credential_private.config enable row level security;
create table kx_event_fed_credential_private.recognitions(
 event_id uuid not null,registration_id uuid not null,seal_id uuid not null references kx_club_card_private.federation_seals_20238(id) on delete cascade,
 federation_id uuid not null,license_id uuid not null,seal_revision int not null,consent_revision int not null,consent_scope text not null,
 revision int not null check(revision>0),state text not null check(state in ('approved','revoked')),
 actor uuid not null,changed_at timestamptz not null default now(),primary key(event_id,registration_id,seal_id));
alter table kx_event_fed_credential_private.recognitions enable row level security;
create table kx_event_fed_credential_private.audit(event_id uuid not null,registration_id uuid not null,seal_id uuid not null,revision int not null,actor uuid not null,
 action text not null check(action in ('approved','revoked')),at timestamptz not null default now(),primary key(event_id,registration_id,seal_id,revision));
alter table kx_event_fed_credential_private.audit enable row level security;
revoke all on all tables in schema kx_event_fed_credential_private from public,anon,authenticated,service_role;
create function kx_event_fed_credential_private.enabled() returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_event_fed_credential_private.config where singleton and enabled)
$$;
create function kx_event_fed_credential_private.consent_current(x kx_event_license_private.consents) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(x.withdrawn_at is null and exists(select 1 from public.kombax_evento_participantes_publicos r where r.id=x.registration_id and r.evento_id=x.event_id and r.estado_inscripcion='aceptada' and r.origen='kombax')
 and exists(select 1 from kx_event_license_private.candidate(x.event_id,x.registration_id,x.license_id) c where c.holder_id=x.holder_id and c.club_id=x.club_id and c.federation_id=x.federation_id and c.scope_version=x.scope_version),false)
$$;
create function kx_event_fed_credential_private.seal_for_consent(g kx_club_card_private.federation_seals_20238,x kx_event_license_private.consents) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_club_card_private.federation_seal_enabled_20238() and g.state='approved' and g.license_id=x.license_id and g.club_id=x.club_id and g.federation_id=x.federation_id
 and kx_club_card_private.federation_seal_current_20238(g) and kx_event_fed_credential_private.consent_current(x),false)
$$;
create function kx_event_fed_credential_private.recognition_current(y kx_event_fed_credential_private.recognitions) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_event_fed_credential_private.enabled() and y.state='approved' and exists(
 select 1 from kx_club_card_private.federation_seals_20238 g join kx_event_license_private.consents x on x.event_id=y.event_id and x.registration_id=y.registration_id
 and x.license_id=y.license_id and x.federation_id=y.federation_id and x.revision=y.consent_revision and x.scope_version=y.consent_scope
 where g.id=y.seal_id and g.revision=y.seal_revision and kx_event_fed_credential_private.seal_for_consent(g,x)),false)
$$;
create function public.kx_federation_event_seal_recognitions_20239(p_federation uuid,p_license uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare rows jsonb;approver boolean;
begin
 perform kx_club_card_private.require_live(false);
 if not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.read') or not exists(select 1 from public.kombax_federation_licenses_v200 l where l.id=p_license and l.federation_profile_id=p_federation) then raise exception 'EVENT_CREDENTIAL_FORBIDDEN' using errcode='42501';end if;
 approver:=kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.approve');
 select coalesce(jsonb_agg(z),'[]') into rows from (
 select e.id event_id,x.registration_id,g.id seal_id,coalesce(y.revision,0) revision,btrim(left(e.nombre,150)) event_name,
 case when y.state='revoked' then 'revoked' when kx_event_fed_credential_private.recognition_current(y) then 'approved' when y.state='approved' then 'stale' else 'missing' end state,
 approver and kx_event_fed_credential_private.enabled() and kx_event_fed_credential_private.seal_for_consent(g,x) and not kx_event_fed_credential_private.recognition_current(y) can_approve,
 approver and coalesce(y.state='approved',false) can_revoke
 from kx_club_card_private.federation_seals_20238 g join kx_event_license_private.consents x on x.license_id=g.license_id and x.federation_id=g.federation_id and x.club_id=g.club_id
 join public.kombax_eventos_publicos e on e.id=x.event_id left join kx_event_fed_credential_private.recognitions y on y.event_id=x.event_id and y.registration_id=x.registration_id and y.seal_id=g.id
 where g.federation_id=p_federation and g.license_id=p_license and (kx_event_fed_credential_private.seal_for_consent(g,x) or y.state in ('approved','revoked'))
 and (y.seal_id is not null or kx_event_fed_credential_private.enabled()) order by e.fecha_inicio desc,e.id,g.id limit 30)z;
 return jsonb_build_object('federation_id',p_federation,'license_id',p_license,'enabled',kx_event_fed_credential_private.enabled(),'items',rows);
end$$;
create function public.kx_federation_event_seal_recognize_20239(p_federation uuid,p_license uuid,p_event uuid,p_registration uuid,p_seal uuid,p_revision int,p_action text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_club_card_private.federation_seals_20238;x kx_event_license_private.consents;y kx_event_fed_credential_private.recognitions;
begin
 perform kx_club_card_private.require_live_write(false);
 if p_confirm is distinct from true or coalesce(p_action,'') not in ('approve','revoke') or not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.read') or not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.approve') then raise exception 'EVENT_CREDENTIAL_FORBIDDEN' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(concat_ws(':',p_event,p_registration,p_seal),20239));
 select * into g from kx_club_card_private.federation_seals_20238 where id=p_seal and license_id=p_license and federation_id=p_federation for share;
 if not found then raise exception 'EVENT_CREDENTIAL_FORBIDDEN';end if;
 select * into y from kx_event_fed_credential_private.recognitions where event_id=p_event and registration_id=p_registration and seal_id=p_seal for update;
 if p_revision is distinct from coalesce(y.revision,0) then raise exception 'EVENT_CREDENTIAL_STALE';end if;
 if p_action='revoke' then
 if y.state is distinct from 'approved' then raise exception 'EVENT_CREDENTIAL_STALE';end if;
 update kx_event_fed_credential_private.recognitions set state='revoked',revision=revision+1,actor=auth.uid(),changed_at=now() where event_id=p_event and registration_id=p_registration and seal_id=p_seal returning * into y;
 else
 if not kx_event_fed_credential_private.enabled() or kx_event_fed_credential_private.recognition_current(y) then raise exception 'EVENT_CREDENTIAL_STALE';end if;
 select c.* into x from kx_event_license_private.consents c where c.event_id=p_event and c.registration_id=p_registration and c.license_id=p_license and c.federation_id=p_federation and c.club_id=g.club_id and kx_event_fed_credential_private.seal_for_consent(g,c) for share;
 if not found then raise exception 'EVENT_CREDENTIAL_FORBIDDEN';end if;
 insert into kx_event_fed_credential_private.recognitions(event_id,registration_id,seal_id,federation_id,license_id,seal_revision,consent_revision,consent_scope,revision,state,actor)
 values(p_event,p_registration,p_seal,p_federation,p_license,g.revision,x.revision,x.scope_version,p_revision+1,'approved',auth.uid())
 on conflict(event_id,registration_id,seal_id) do update set seal_revision=excluded.seal_revision,consent_revision=excluded.consent_revision,consent_scope=excluded.consent_scope,revision=excluded.revision,state=excluded.state,actor=excluded.actor,changed_at=now() returning * into y;
 if not kx_event_fed_credential_private.recognition_current(y) then raise exception 'EVENT_CREDENTIAL_STALE';end if;
 end if;
 insert into kx_event_fed_credential_private.audit(event_id,registration_id,seal_id,revision,actor,action) values(y.event_id,y.registration_id,y.seal_id,y.revision,auth.uid(),y.state);
 return jsonb_build_object('event_id',y.event_id,'registration_id',y.registration_id,'seal_id',y.seal_id,'revision',y.revision,'state',y.state);
end$$;
create function public.app_kx_event_federation_credential_check_20239(p_source text,p_event uuid,p_actor_type text,p_actor_id uuid,p_registration uuid,p_kind text,p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb;f kx_fed_card_private.cards;g kx_club_card_private.federation_seals_20238;l public.kombax_federation_licenses_v200;x kx_event_license_private.consents;until_date date;slug_value text;issuer_name text;
begin
 if not kx_event_fed_credential_private.enabled() or p_source is distinct from 'kombax_event' or coalesce(p_kind,'') not in ('federation_card','club_seal') or p_token is null or length(p_token)>64 then return '{"valid":false}'::jsonb;end if;
 s:=kx_event_sport_control_private.scope(p_source,p_event,p_actor_type,p_actor_id,true);
 if s->>'federation_required' is distinct from 'true' or s->>'can_write' is distinct from 'true' then return '{"valid":false}'::jsonb;end if;
 if p_actor_type='club' and not exists(select 1 from public.miembros_club m where m.club_id=p_actor_id and m.perfil_id=auth.uid() and m.activo and (m.rol::text in ('direccion','secretaria','monitor') or coalesce(m.coordinacion,false))) then return '{"valid":false}'::jsonb;end if;
 if p_kind='federation_card' then
 if p_token!~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then return '{"valid":false}'::jsonb;end if;
 select * into f from kx_fed_card_private.cards c where c.token=p_token::uuid;
 select * into l from public.kombax_federation_licenses_v200 where id=f.license_id for share;
 select * into f from kx_fed_card_private.cards c where c.token=p_token::uuid and c.license_id=l.id for share;
 if not coalesce(kx_fed_card_private.valid(f,l),false) then return '{"valid":false}'::jsonb;end if;
 until_date:=l.expires_at;
 else
 if p_token!~'^[0-9a-f]{64}$' then return '{"valid":false}'::jsonb;end if;
 select ss.* into g from kx_club_card_private.cards c join kx_club_card_private.federation_seals_20238 ss on ss.card_id=c.id
 join kx_event_fed_credential_private.recognitions y on y.seal_id=ss.id and y.event_id=p_event and y.registration_id=p_registration
 where c.token_digest=sha256(convert_to(p_token,'UTF8')) and kx_event_fed_credential_private.recognition_current(y);
 if not found then return '{"valid":false}'::jsonb;end if;
 select * into l from public.kombax_federation_licenses_v200 where id=g.license_id;
 select least(c.expires_on,l.expires_at) into until_date from kx_club_card_private.cards c where c.id=g.card_id;
 end if;
 select c.* into x from kx_event_license_private.consents c where c.event_id=p_event and c.registration_id=p_registration and c.license_id=l.id and c.federation_id=l.federation_profile_id and c.holder_id=l.holder_profile_id and kx_event_fed_credential_private.consent_current(c);
 if not found or until_date is null or until_date<current_date then return '{"valid":false}'::jsonb;end if;
 if p_kind='club_seal' and not exists(select 1 from kx_event_fed_credential_private.recognitions y where y.event_id=p_event and y.registration_id=p_registration and y.seal_id=g.id and kx_event_fed_credential_private.recognition_current(y)) then return '{"valid":false}'::jsonb;end if;
 select btrim(left(d.nombre_publico,80)) into issuer_name from public.perfiles_kombax_directos d where d.id=l.federation_profile_id;
 select p.slug into slug_value from kx_directory.self_publication_v1 p where p.account_id=x.holder_id and p.competitor_id=l.holder_direct_profile_id and public.kx_directory_profile_v2(p.slug) is not null;
 return jsonb_build_object('valid',true,'kind',p_kind,'expires_on',until_date,'discipline',l.discipline,'category',l.category,'federation_name',issuer_name,'public_record_slug',slug_value);
end$$;
revoke all on all functions in schema kx_event_fed_credential_private from public,anon,authenticated,service_role;
revoke all on function public.kx_federation_event_seal_recognitions_20239(uuid,uuid),public.kx_federation_event_seal_recognize_20239(uuid,uuid,uuid,uuid,uuid,int,text,boolean),public.app_kx_event_federation_credential_check_20239(text,uuid,text,uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_federation_event_seal_recognitions_20239(uuid,uuid),public.kx_federation_event_seal_recognize_20239(uuid,uuid,uuid,uuid,uuid,int,text,boolean),public.app_kx_event_federation_credential_check_20239(text,uuid,text,uuid,uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
