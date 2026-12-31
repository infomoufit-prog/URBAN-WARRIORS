-- REVIEW ONLY. Exact 20244 original bodies. Requires owner to revoke grant first.
-- Retains audit table and existing private data; never toggles globals or purges bytes.
begin;
lock table kx_club_fighter_private.member_portrait_canary_20245 in access exclusive mode;
do $$begin if exists(select 1 from kx_club_fighter_private.member_portrait_canary_20245 where revoked_at is null) then raise exception 'REVOKE_CANARY_FIRST';end if;end$$;
CREATE OR REPLACE FUNCTION public.kx_member_sport_portrait_attest_20241(p_club uuid, p_socio uuid, p_doc uuid, p_ref uuid, p_signed date, p_until date, p_confirm boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare st jsonb;person public.socios;day date;expiry date;
begin
 st:=public.kx_member_sport_portrait_status_20241(p_club,p_socio);
 if p_confirm is distinct from true or not coalesce((st->>'eligible')::boolean,false) or (p_doc is null)=(p_ref is null) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));
 select * into person from public.socios where club_id=p_club and id=p_socio for share;
 if not found or person.perfil_id=auth.uid() or not kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 if p_doc is not null then select fecha_documento into day from public.documentos_socios where id=p_doc for share;if not kx_club_fighter_private.valid_document(p_club,p_socio,p_doc,day) then raise exception 'MEMBER_PORTRAIT_DOCUMENT';end if;
 else day:=p_signed;expiry:=coalesce(p_until,(day+interval '1 year')::date);if p_ref='00000000-0000-0000-0000-000000000000' or day is null or not isfinite(day) or day>current_date or expiry is null or not isfinite(expiry) or expiry<current_date or expiry<day or expiry>(day+interval '1 year')::date then raise exception 'MEMBER_PORTRAIT_DOCUMENT';end if;end if;
 insert into kx_club_fighter_private.member_portraits_20241(club_id,socio_id,account_id,evidence_doc,evidence_ref,evidence_date,evidence_until,actor) values(p_club,p_socio,person.perfil_id,p_doc,p_ref,day,expiry,auth.uid()) on conflict(club_id,socio_id) do nothing;
 return public.kx_member_sport_portrait_status_20241(p_club,p_socio);
end$function$;
CREATE OR REPLACE FUNCTION public.kx_member_sport_portrait_save_20241(p_actor uuid, p_session uuid, p_club uuid, p_socio uuid, p_expected_revision uuid, p_jpeg text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w kx_club_fighter_private.member_portraits_20241;b bytea;
begin
 if not kx_club_fighter_private.manager(p_club,p_actor) or not kx_sport_record_private.account_live(p_actor) or not kx_directory.web_portrait_session_v1(p_actor,p_session) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));perform 1 from public.socios where id=p_socio and club_id=p_club for share;if not found then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;if not found then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=p_actor and activo and rol in ('direccion','secretaria') for share;if not found then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 select * into w from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=p_socio for update;
 if not found or w.revision is distinct from p_expected_revision or not kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 if p_jpeg is null or length(p_jpeg)>174764 or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'MEMBER_PORTRAIT_INVALID';end if;b:=decode(p_jpeg,'base64');
 update kx_club_fighter_private.member_portraits_20241 set jpeg=b,revision=gen_random_uuid() where club_id=p_club and socio_id=p_socio;
 return true;
end$function$;
CREATE OR REPLACE FUNCTION public.kx_member_sport_portrait_status_20241(p_club uuid, p_socio uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare w kx_club_fighter_private.member_portraits_20241;enabled boolean;valid boolean;
begin
 if not coalesce(kx_club_fighter_private.member_record_actor(p_club),false) then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 -- Existence is scoped to manager's actual club roster, not arbitrary subjects.
 if not exists(select 1 from public.socios s where s.club_id=p_club and s.id=p_socio and s.estado='activo') then raise exception 'MEMBER_PORTRAIT_FORBIDDEN';end if;
 select private_enabled into enabled from kx_club_fighter_private.member_portrait_config_20241 where singleton;
 select * into w from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=p_socio;
 valid:=kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio);
 return jsonb_build_object('enabled',enabled,'public_enabled',exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and public_enabled),'member',p_socio,'eligible',enabled and kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) and (w.socio_id is null or valid),'attested',valid,'revoked',w.revoked_at is not null,'revision',w.revision,'present',valid and w.jpeg is not null,'stored',w.jpeg is not null,'photo',case when valid and w.jpeg is not null then replace(encode(w.jpeg,'base64'),chr(10),'') end);
end$function$;
drop function kx_club_fighter_private.member_portrait_private_current_20245(uuid,uuid,uuid);
drop function kx_club_fighter_private.member_portrait_private_write_gate_20245(uuid,uuid,uuid);
drop function kx_club_fighter_private.member_portrait_private_enabled_20245(uuid,uuid,uuid);
commit;
