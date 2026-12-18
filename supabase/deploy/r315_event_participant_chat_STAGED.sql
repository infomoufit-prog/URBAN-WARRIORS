-- STAGED, depends on reviewed R312. R315 is an independent replacement candidate for the unapplied R314 proposal. No existing object is modified.
begin;
create schema kx_event_chat_r315;
revoke all on schema kx_event_chat_r315 from public,anon,authenticated,service_role;
create table kx_event_chat_r315.enabled_events(event_id uuid primary key references public.kombax_eventos_publicos(id),enabled boolean not null default false);
alter table kx_event_chat_r315.enabled_events enable row level security;
create table kx_event_chat_r315.consents(event_id uuid not null references public.kombax_eventos_publicos(id),actor uuid not null,registration_id uuid not null references public.kombax_evento_participantes_publicos(id),registration_version text not null,active boolean not null default false,accepted_at timestamptz not null default now(),primary key(event_id,actor,registration_id,registration_version));
create table kx_event_chat_r315.messages(id uuid primary key default gen_random_uuid(),event_id uuid not null,actor uuid not null,registration_id uuid not null,registration_version text not null,request_id uuid not null,body text not null check(length(btrim(body)) between 1 and 2000),created_at timestamptz not null default clock_timestamp(),unique(event_id,actor,request_id),foreign key(event_id,actor,registration_id,registration_version) references kx_event_chat_r315.consents(event_id,actor,registration_id,registration_version));
create index kx_event_chat_r315_history on kx_event_chat_r315.messages(event_id,created_at desc,id desc);
alter table kx_event_chat_r315.consents enable row level security;alter table kx_event_chat_r315.messages enable row level security;
revoke all on all tables in schema kx_event_chat_r315 from public,anon,authenticated,service_role;
-- One unambiguous canonical registration per event; no inference from name, email or presenter.
create function kx_event_chat_r315.registration(e uuid,a uuid) returns table(registration_id uuid,registration_version text) language sql stable set search_path='' as $$
 select (array_agg(p.id))[1],(array_agg(extract(epoch from p.actualizado_en)::text||':'||extract(epoch from v.actualizado_en)::text))[1] from public.kombax_evento_participantes_publicos p
 join public.kombax_social_perfiles sp on sp.id=p.competidor_social_profile_id join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id
 join public.kombax_account_private_r117 g on g.perfil_id=d.perfil_id
 join public.kombax_eventos_publicos v on v.id=p.evento_id join kx_event_participant_gate_r312.enabled_events x on x.event_id=v.id and x.enabled
 where p.evento_id=e and d.perfil_id=a and p.origen='kombax' and p.estado_inscripcion='aceptada' and sp.sujeto_tipo='perfil_directo' and sp.estado='activo' and d.tipo='competidor' and d.estado='activo'
 and exists(select 1 from kx_event_chat_r315.enabled_events y where y.event_id=e and y.enabled) and p.actualizado_en is not null and v.actualizado_en is not null and g.fecha_nacimiento<=(current_date-interval '18 years')::date and v.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') having count(*)=1;
$$;
revoke all on function kx_event_chat_r315.registration(uuid,uuid) from public,anon,authenticated,service_role;
create function public.app_kx_event_participant_chat_r315(p_event uuid,p_action text,p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();rid uuid; rv text; opt boolean; req uuid; data text;mid uuid; anchor timestamptz; anchor_id uuid;
begin
 if a is null or jsonb_typeof(p) is distinct from 'object' then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 -- A user may revoke their own consent even after registration ceases to be eligible.
 if p_action='leave' then update kx_event_chat_r315.consents set active=false where event_id=p_event and actor=a;return jsonb_build_object('ok',true);end if;
 select registration_id,registration_version into rid,rv from kx_event_chat_r315.registration(p_event,a);
 if rid is null then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 opt:=exists(select 1 from kx_event_chat_r315.consents z where z.event_id=p_event and z.actor=a and z.registration_id=rid and z.registration_version=rv and z.active);
 if p_action='availability' then return jsonb_build_object('available',true,'opted_in',opt);end if;
 if p_action='join' then
  if p->>'consentVersion' is distinct from 'coordination-text-v2' then raise exception 'CONSENT_REQUIRED';end if;
  insert into kx_event_chat_r315.consents(event_id,actor,registration_id,registration_version,active) values(p_event,a,rid,rv,true) on conflict(event_id,actor,registration_id,registration_version) do update set active=true,accepted_at=now();return jsonb_build_object('ok',true);
 end if;
 if not opt then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 if p_action='history' then
  anchor:=(p->>'beforeAt')::timestamptz;anchor_id:=(p->>'beforeId')::uuid;if(anchor is null)<>(anchor_id is null) then raise exception 'EVENT_CHAT_CURSOR';end if;
  return (select coalesce(jsonb_agg(to_jsonb(z) order by z.created_at desc,z.id desc),'[]'::jsonb) from (select m.id,m.body,m.created_at,m.actor=a as mine from kx_event_chat_r315.messages m where m.event_id=p_event and exists(select 1 from kx_event_chat_r315.registration(p_event,m.actor) r where r.registration_id=m.registration_id and r.registration_version=m.registration_version) and exists(select 1 from kx_event_chat_r315.consents c where c.event_id=p_event and c.actor=m.actor and c.registration_id=m.registration_id and c.registration_version=m.registration_version and c.active) and (anchor is null or (m.created_at,m.id)<(anchor,anchor_id)) order by m.created_at desc,m.id desc limit 60) z);
 elsif p_action='send' then
  req:=(p->>'requestId')::uuid;data:=btrim(p->>'body');if req is null or coalesce(length(data),0) not between 1 and 2000 then raise exception 'EVENT_CHAT_MESSAGE_INVALID';end if;
  insert into kx_event_chat_r315.messages(event_id,actor,registration_id,registration_version,request_id,body) values(p_event,a,rid,rv,req,data) on conflict(event_id,actor,request_id) do nothing returning id into mid;
  if mid is null then select m.id into mid from kx_event_chat_r315.messages m where m.event_id=p_event and m.actor=a and m.registration_id=rid and m.registration_version=rv and m.request_id=req and m.body=data;if mid is null then raise exception 'EVENT_CHAT_REQUEST_CONFLICT';end if;end if;
  return jsonb_build_object('id',mid);
 end if;
 raise exception 'EVENT_CHAT_OPERATION_INVALID';
end $$;
revoke all on function public.app_kx_event_participant_chat_r315(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_participant_chat_r315(uuid,text,jsonb) to authenticated;
commit;


