-- Independent read-only Plan B manual verification. Legacy sport control stays OFF.
begin;
do $guard$begin
 if (select prosrc from pg_proc where oid='public.app_kx_event_federation_credential_check_20239(text,uuid,text,uuid,uuid,text,text)'::regprocedure) is distinct from $source$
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
end$source$ then raise exception 'EVENT_CREDENTIAL_SOURCE_DRIFT';end if;
end$guard$;
alter table kx_event_fed_credential_private.config add column manual_enabled boolean not null default false;
create table kx_event_fed_credential_private.manual_rate(actor uuid not null,event_id uuid not null,minute timestamptz not null,attempts integer not null check(attempts between 1 and 61),primary key(actor,event_id));
alter table kx_event_fed_credential_private.manual_rate enable row level security;
revoke all on kx_event_fed_credential_private.manual_rate from public,anon,authenticated,service_role;
-- Reuse one credential evaluator. It is not callable by any app role; wrappers own scope.
create function kx_event_fed_credential_private.check_exact(p_event uuid,p_registration uuid,p_kind text,p_token text,p_include_public_slug boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare f kx_fed_card_private.cards;g kx_club_card_private.federation_seals_20238;l public.kombax_federation_licenses_v200;x kx_event_license_private.consents;until_date date;slug_value text;issuer_name text;
begin
 if coalesce(p_kind,'') not in ('federation_card','club_seal') or p_token is null or length(p_token)>64 then return '{"valid":false}'::jsonb;end if;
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
 where c.token_digest=sha256(convert_to(p_token,'UTF8')) and kx_event_fed_credential_private.recognition_current(y) for share of c,ss,y;
 if not found then return '{"valid":false}'::jsonb;end if;
 select * into l from public.kombax_federation_licenses_v200 where id=g.license_id for share;
 select least(c.expires_on,l.expires_at) into until_date from kx_club_card_private.cards c where c.id=g.card_id;
 end if;
 select c.* into x from kx_event_license_private.consents c where c.event_id=p_event and c.registration_id=p_registration and c.license_id=l.id and c.federation_id=l.federation_profile_id and c.holder_id=l.holder_profile_id and kx_event_fed_credential_private.consent_current(c) for share;
 if not found or until_date is null or until_date<current_date then return '{"valid":false}'::jsonb;end if;
 if p_kind='club_seal' and not exists(select 1 from kx_event_fed_credential_private.recognitions y where y.event_id=p_event and y.registration_id=p_registration and y.seal_id=g.id and kx_event_fed_credential_private.recognition_current(y)) then return '{"valid":false}'::jsonb;end if;
 select btrim(left(d.nombre_publico,80)) into issuer_name from public.perfiles_kombax_directos d where d.id=l.federation_profile_id;
 if p_include_public_slug then select p.slug into slug_value from kx_directory.self_publication_v1 p where p.account_id=x.holder_id and p.competitor_id=l.holder_direct_profile_id and public.kx_directory_profile_v2(p.slug) is not null;end if;
 return jsonb_build_object('valid',true,'kind',p_kind,'expires_on',until_date,'discipline',l.discipline,'category',l.category,'federation_name',issuer_name,'public_record_slug',slug_value,'issuer_id',l.federation_profile_id);

end$$;
-- Preserve the prior legacy contract and scope: no activation and no extra returned fields.
create or replace function public.app_kx_event_federation_credential_check_20239(p_source text,p_event uuid,p_actor_type text,p_actor_id uuid,p_registration uuid,p_kind text,p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb;
begin
 if not kx_event_fed_credential_private.enabled() or p_source is distinct from 'kombax_event' or coalesce(p_kind,'') not in ('federation_card','club_seal') or p_token is null or length(p_token)>64 then return '{"valid":false}'::jsonb;end if;
 s:=kx_event_sport_control_private.scope(p_source,p_event,p_actor_type,p_actor_id,true);
 if s->>'federation_required' is distinct from 'true' or s->>'can_write' is distinct from 'true' then return '{"valid":false}'::jsonb;end if;
 if p_actor_type='club' and not exists(select 1 from public.miembros_club m where m.club_id=p_actor_id and m.perfil_id=auth.uid() and m.activo and (m.rol::text in ('direccion','secretaria','monitor') or coalesce(m.coordinacion,false))) then return '{"valid":false}'::jsonb;end if;
 return kx_event_fed_credential_private.check_exact(p_event,p_registration,p_kind,p_token,true)-'issuer_id';
end$$;
create function public.app_kx_event_federation_credential_manual_20239(p_event uuid,p_actor_type text,p_actor_id uuid,p_registration uuid,p_kind text,p_token text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid; r public.kombax_evento_participantes_publicos; p jsonb; out_card jsonb; attempts_value int; min_value timestamptz:=date_trunc('minute',clock_timestamp());
begin
 if not exists(select 1 from kx_event_fed_credential_private.config where singleton and enabled and manual_enabled) or coalesce(p_actor_type,'') not in ('club','perfil_directo') or p_event is null or p_actor_id is null or p_registration is null then return '{"valid":false}'::jsonb;end if;
 u:=kx_event_sport_control_private.auth_live();
 -- Only exact actual organizer, no generic manager, support shortcut, co-organizer, or ticket staff.
 if not coalesce(kx_event_fed_coord_private.organizer(p_event,p_actor_type,p_actor_id),false) then return '{"valid":false}'::jsonb;end if;
 perform 1 from public.kombax_eventos_publicos e where e.id=p_event and e.creador_tipo=p_actor_type and (case when p_actor_type='club' then e.creador_club_id else e.creador_perfil_directo_id end)=p_actor_id
 and e.tipo in ('open','interclub','velada','campeonato','torneo','federativo','exhibicion') and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')
 and not exists(select 1 from kx_event_lifecycle_private.actions z where z.event_id=e.id) for share;
 if not found then return '{"valid":false}'::jsonb;end if;
 -- Rate limit even invalid credentials. Only the anonymous throughput counter is written.
 insert into kx_event_fed_credential_private.manual_rate(actor,event_id,minute,attempts) values(u,p_event,min_value,1)
 on conflict(actor,event_id) do update set minute=greatest(excluded.minute,kx_event_fed_credential_private.manual_rate.minute),attempts=case when excluded.minute>kx_event_fed_credential_private.manual_rate.minute then 1 else least(61,kx_event_fed_credential_private.manual_rate.attempts+1) end returning attempts into attempts_value;
 if attempts_value>60 then return '{"valid":false}'::jsonb;end if;
 perform kx_event_publication_private.lock_registration_policy(p_event);
 select * into r from public.kombax_evento_participantes_publicos where id=p_registration and evento_id=p_event and estado_inscripcion='aceptada' and origen='kombax' for share;
 if not found then return '{"valid":false}'::jsonb;end if;
 p:=kx_event_publication_private.registration_policy(p_event,r.disciplina,r.categoria);
 if p->>'eligible' is distinct from 'true' or coalesce(p->>'policy_version','')='' or coalesce(p->>'federation_id','')='' then return '{"valid":false}'::jsonb;end if;
 out_card:=kx_event_fed_credential_private.check_exact(p_event,p_registration,p_kind,p_token,false);
 if out_card->>'valid' is distinct from 'true' or out_card->>'issuer_id' is distinct from p->>'federation_id' or not coalesce(public.app_kx_event_federated_license_valid_v1(p_event,p_registration,p_actor_type,p_actor_id,(p->>'federation_id')::uuid),false) then return '{"valid":false}'::jsonb;end if;
 if p is distinct from kx_event_publication_private.registration_policy(p_event,r.disciplina,r.categoria) or not coalesce(kx_event_fed_coord_private.organizer(p_event,p_actor_type,p_actor_id),false) then return '{"valid":false}'::jsonb;end if;
 return out_card-'issuer_id'-'public_record_slug';
exception when insufficient_privilege then return '{"valid":false}'::jsonb;
end$$;
revoke all on function kx_event_fed_credential_private.check_exact(uuid,uuid,text,text,boolean),public.app_kx_event_federation_credential_manual_20239(uuid,text,uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_federation_credential_manual_20239(uuid,text,uuid,uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
