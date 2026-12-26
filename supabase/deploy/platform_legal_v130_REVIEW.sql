-- Additive legal document version for first registrations. No retroactive acceptance or revocation.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.app_kombax_platform_legal_accept_v129(text,text,boolean,boolean,text)'::regprocedure) is distinct from '2f3c785c34c1e5236ab8b03fdd54257b'
 or (select md5(prosrc) from pg_proc where oid='public.app_kombax_platform_legal_status_v129()'::regprocedure) is distinct from 'f57ffa01ae76de38cc608fb93a7ce880'
 then raise exception 'PLATFORM_LEGAL_SOURCE_DRIFT';end if;
end$$;
-- Historical document rows/hashes and acceptance timestamps remain unchanged.
-- Supersede only the two exact active historical documents; historical evidence remains readable.
do $$declare changed integer;begin
 update kombax_compliance.legal_documents set status='deprecated' where version='1.1.0-piloto' and locale='es-ES' and status='active' and ((document_code='platform_terms' and content_sha256='bdd830aa40654880e8df968a823232d5262375a256e43a72003b3bf3219ff2da') or (document_code='privacy_notice' and content_sha256='38aa7f9bbbd9cc0c317a9e7686f24120cb23f2497b92012d26790fa5abecad81'));
 get diagnostics changed=row_count;if changed<>2 then raise exception 'PLATFORM_LEGAL_DOCUMENT_SOURCE_DRIFT';end if;
end$$;
insert into kombax_compliance.legal_documents(document_code,version,locale,title,relationship,content_sha256,effective_at,status,source_path) values
 ('platform_terms','1.2.0-piloto-20261226','es-ES','Condiciones de uso de KOMBAX','KOMBAX ↔ usuario/profesional','193ce2a4955ba448c410407b490352b7869c74956917d2f9a339b18f0a6bc636',statement_timestamp(),'active','docs/legal/account-terms-1.2.0-piloto-20261226.html'),
 ('privacy_notice','1.2.0-piloto-20261226','es-ES','Política de Privacidad global de KOMBAX','KOMBAX ↔ usuario','a22f7e0a5369196d2aad643625e5ed417facbd71b42c473db73fe88f8930fab6',statement_timestamp(),'active','docs/legal/account-privacy-1.2.0-piloto-20261226.html');
create or replace function public.app_kombax_platform_legal_status_v129()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); v text:='1.2.0-piloto-20261226'; prior text:='1.1.0-piloto'; current_terms boolean;current_privacy boolean;prior_terms boolean;prior_privacy boolean; current_ok boolean;prior_ok boolean;
begin
 if u is null then raise exception 'KOMBAX_AUTH_REQUIRED';end if;
 select exists(select 1 from public.kombax_platform_legal_acceptances_v129 where perfil_id=u and tipo='terms' and version=v and acknowledged),exists(select 1 from public.kombax_platform_legal_acceptances_v129 where perfil_id=u and tipo='privacy_notice' and version=v and acknowledged),exists(select 1 from public.kombax_platform_legal_acceptances_v129 where perfil_id=u and tipo='terms' and version=prior and acknowledged),exists(select 1 from public.kombax_platform_legal_acceptances_v129 where perfil_id=u and tipo='privacy_notice' and version=prior and acknowledged) into current_terms,current_privacy,prior_terms,prior_privacy;
 current_ok:=current_terms and current_privacy; prior_ok:=prior_terms and prior_privacy;
 return jsonb_build_object('terms_version',v,'privacy_version',v,'terms_accepted',current_terms or prior_ok,'privacy_acknowledged',current_privacy or prior_ok,'required',not(current_ok or prior_ok),'accepted_terms_version',case when current_terms then v when prior_terms then prior end,'accepted_privacy_version',case when current_privacy then v when prior_privacy then prior end,'current_acknowledged',current_ok,'prior_acknowledgement_valid',prior_ok,'notice_version','account-registration-notice-20261226');
end$$;
-- Old clients may read an existing valid gate but cannot write a false new version.
create or replace function public.app_kombax_platform_legal_accept_v129(p_terms_version text,p_privacy_version text,p_terms_accepted boolean,p_privacy_acknowledged boolean,p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb;
begin
 if auth.uid() is null then raise exception 'KOMBAX_AUTH_REQUIRED';end if;
 s:=public.app_kombax_platform_legal_status_v129();
 if (s->>'required')::boolean is false then return s;end if;
 raise exception 'Debes actualizar KOMBAX desde kombax.es y volver a revisar los documentos vigentes.';
end$$;
create function public.app_kombax_platform_legal_accept_v130(p_terms_version text,p_privacy_version text,p_terms_accepted boolean,p_privacy_acknowledged boolean,p_notice_version text,p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); v text:='1.2.0-piloto-20261226'; ua text:=left(nullif(btrim(coalesce(p_user_agent,'')),''),500); inserted_terms integer;inserted_privacy integer;
begin
 if u is null then raise exception 'KOMBAX_AUTH_REQUIRED';end if;
 if not exists(select 1 from public.perfiles where id=u) then raise exception 'KOMBAX_PROFILE_REQUIRED';end if;
 if p_terms_version is distinct from v or p_privacy_version is distinct from v or p_notice_version is distinct from 'account-registration-notice-20261226' then raise exception 'KOMBAX_PLATFORM_LEGAL_VERSION_INVALID';end if;
 if p_terms_accepted is distinct from true then raise exception 'KOMBAX_PLATFORM_TERMS_REQUIRED';end if;
 if p_privacy_acknowledged is distinct from true then raise exception 'KOMBAX_PLATFORM_PRIVACY_NOTICE_REQUIRED';end if;
 if not exists(select 1 from kombax_compliance.legal_documents where document_code='platform_terms' and version=v and locale='es-ES' and status='active' and content_sha256='193ce2a4955ba448c410407b490352b7869c74956917d2f9a339b18f0a6bc636') or not exists(select 1 from kombax_compliance.legal_documents where document_code='privacy_notice' and version=v and locale='es-ES' and status='active' and content_sha256='a22f7e0a5369196d2aad643625e5ed417facbd71b42c473db73fe88f8930fab6') then raise exception 'KOMBAX_PLATFORM_LEGAL_VERSION_INVALID';end if;
 insert into public.kombax_platform_legal_acceptances_v129(perfil_id,tipo,version,acknowledged,user_agent) values(u,'terms',v,true,ua) on conflict(perfil_id,tipo,version) do update set acknowledged=true,user_agent=excluded.user_agent,acknowledged_at=now() where not public.kombax_platform_legal_acceptances_v129.acknowledged;
 get diagnostics inserted_terms=row_count;
 insert into public.kombax_platform_legal_acceptances_v129(perfil_id,tipo,version,acknowledged,user_agent) values(u,'privacy_notice',v,true,ua) on conflict(perfil_id,tipo,version) do update set acknowledged=true,user_agent=excluded.user_agent,acknowledged_at=now() where not public.kombax_platform_legal_acceptances_v129.acknowledged;
 get diagnostics inserted_privacy=row_count;
 if inserted_terms+inserted_privacy>0 then insert into public.kombax_actor_audit(actor_perfil_id,club_id,accion,objeto_tipo,objeto_id,detalle) values(u,null,'kombax.platform.legal.accept','platform_legal',u,jsonb_build_object('terms_version',v,'privacy_version',v,'notice_version',p_notice_version,'terms_sha256','193ce2a4955ba448c410407b490352b7869c74956917d2f9a339b18f0a6bc636','privacy_sha256','a22f7e0a5369196d2aad643625e5ed417facbd71b42c473db73fe88f8930fab6','scope','account_terms_and_privacy_notice_only'));end if;
 return public.app_kombax_platform_legal_status_v129();
end$$;
revoke all on function public.app_kombax_platform_legal_status_v129(),public.app_kombax_platform_legal_accept_v129(text,text,boolean,boolean,text),public.app_kombax_platform_legal_accept_v130(text,text,boolean,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_platform_legal_status_v129(),public.app_kombax_platform_legal_accept_v129(text,text,boolean,boolean,text),public.app_kombax_platform_legal_accept_v130(text,text,boolean,boolean,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
