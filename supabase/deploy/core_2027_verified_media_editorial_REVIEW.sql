begin;
create table if not exists public.kx_verified_media_editorial_audit (
  id bigint generated always as identity primary key,
  profile_id uuid not null,
  actor_id uuid not null,
  occurred_at timestamptz not null default now()
);
alter table public.kx_verified_media_editorial_audit enable row level security;
revoke all on public.kx_verified_media_editorial_audit from public,anon,authenticated;

create or replace function public.app_kx_verified_media_editorial(
 p_profile_id uuid,p_description text,p_location text,p_website text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 d public.perfiles_kombax_directos%rowtype;
 old_social public.kombax_social_perfiles%rowtype;
 new_social public.kombax_social_perfiles%rowtype;
 v_description text:=coalesce(trim(p_description),'');
 v_location text:=coalesce(trim(p_location),'');
 v_website text:=coalesce(trim(p_website),'');
begin
 if actor is null then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 perform 1 from auth.users where id=actor and deleted_at is null and (banned_until is null or banned_until<=now()) and not coalesce(is_anonymous,false) for share;
 if not found then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 select * into d from public.perfiles_kombax_directos where id=p_profile_id and perfil_id=actor and tipo='media'
   and estado='activo' and verificacion_estado='verificado' and workflow_estado='verified' and moderacion_estado='normal' and publico=true for update;
 if not found then raise exception 'PROFILE_EDITORIAL_NOT_ALLOWED' using errcode='42501';end if;
 select * into old_social from public.kombax_social_perfiles where perfil_directo_id=d.id and sujeto_tipo='perfil_directo' and visible and estado='activo' for update;
 if not found then raise exception 'PROFILE_EDITORIAL_NOT_ALLOWED' using errcode='42501';end if;
 if length(v_description)>1600 or length(v_location)>160 or length(v_website)>512 or (v_website<>'' and v_website !~ '^https://[^[:space:][:cntrl:]]+$') then raise exception 'INVALID_EDITORIAL';end if;
 update public.perfiles_kombax_directos set descripcion=v_description,ubicacion=v_location,web_publica=v_website,actualizado_en=now() where id=d.id;
 select * into new_social from public.kombax_social_perfiles where id=old_social.id;
 if new_social.id is null or (to_jsonb(new_social)-'bio'-'actualizado_en') is distinct from (to_jsonb(old_social)-'bio'-'actualizado_en') or new_social.bio is distinct from left(v_description,800) then
   raise exception 'PROFILE_EDITORIAL_PROJECTION_CHANGED';
 end if;
 insert into public.kx_verified_media_editorial_audit(profile_id,actor_id) values(d.id,actor);
 return jsonb_build_object('id',d.id);
end;
$$;
revoke all on function public.app_kx_verified_media_editorial(uuid,text,text,text) from public,anon;
grant execute on function public.app_kx_verified_media_editorial(uuid,text,text,text) to authenticated;
commit;
