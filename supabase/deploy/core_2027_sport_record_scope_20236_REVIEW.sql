-- Review only. Canonical sports identity and bouts already exist. Never infer
-- permission to publish fight history from membership or basic club grant v1.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_directory_profile_v2(text)'::regprocedure) is distinct from 'de6647a1d3bfd52f31324d102cae9ef9'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_card_extensions_r280(uuid)'::regprocedure) is distinct from 'bd5b9a1f978676def3f74f025f080c98'
 or (select md5(prosrc) from pg_proc where oid='kx_club_fighter_private.grant_current(uuid)'::regprocedure) is distinct from '9e0ce5f47d29df21435800876f2c993d'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_save_bout_r280(uuid,uuid,date,text,text,text,uuid,boolean)'::regprocedure) is distinct from 'f754d9d2cafe6f4eda898def00257b8c'
 or (select md5(prosrc) from pg_proc where oid='public.kx_club_fighter_publish_v1(uuid,uuid,uuid,integer,text,text[],text,numeric)'::regprocedure) is distinct from '92ba65f0639a18faae17e01aa1e471d1'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_save_publish_v3(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[],boolean,boolean,boolean,text,numeric,text)'::regprocedure) is distinct from '211363ff2e5a2f81b1c97aff505a60f0'
 then raise exception 'SPORT_RECORD_SOURCE_DRIFT';end if;
end$$;
create schema kx_sport_record_private;
revoke all on schema kx_sport_record_private from public,anon,authenticated,service_role;
create table kx_sport_record_private.config(singleton boolean primary key check(singleton),enabled boolean not null default false);
alter table kx_sport_record_private.config enable row level security;
revoke all on kx_sport_record_private.config from public,anon,authenticated,service_role;
insert into kx_sport_record_private.config values(true,false);
create function kx_sport_record_private.enabled() returns boolean language sql stable set search_path='' as $$select exists(select 1 from kx_sport_record_private.config where singleton and enabled)$$;
alter table public.kx_sport_athletes_r280 add column no_contests integer check(no_contests between 0 and 99999), add column record_revision bigint not null default 0;
create table kx_sport_record_private.grants(
 id uuid primary key default gen_random_uuid(), athlete_id uuid not null references public.kx_sport_athletes_r280(id) on delete cascade,
 account_id uuid not null, club_grant_id uuid references kx_club_fighter_private.publication_grants(id),
 relation_id uuid references public.kombax_professional_delegations_v198(id) on delete cascade, grant_actor uuid not null,
 source text not null check(source in ('holder','document_attested')),
 document_id uuid, document_date date,
 allow_public boolean not null default false, public_totals boolean not null default false, public_history boolean not null default false,
 granted_at timestamptz not null default clock_timestamp(), revoked_at timestamptz,
 check((club_grant_id is null)<>(relation_id is null)),
 check((source='document_attested')=(document_id is not null and document_date is not null)),
 check(source<>'document_attested' or club_grant_id is not null),
 check(not public_totals or allow_public),check(not public_history or public_totals),
 check(relation_id is null or (not allow_public and not public_totals and not public_history))
);
alter table kx_sport_record_private.grants enable row level security;
revoke all on kx_sport_record_private.grants from public,anon,authenticated,service_role;
create unique index sport_record_club_scope on kx_sport_record_private.grants(athlete_id,club_grant_id) where revoked_at is null and club_grant_id is not null;
create unique index sport_record_rep_scope on kx_sport_record_private.grants(athlete_id,relation_id) where revoked_at is null and relation_id is not null;
create function kx_sport_record_private.account_live(u uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users where id=u and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now())
$$;
create function kx_sport_record_private.adult_card(p_athlete uuid,p_account uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos d on d.id=a.competitor_id and d.perfil_id=a.account_id
 join public.kombax_account_private_r117 ap on ap.perfil_id=a.account_id
 where a.id=p_athlete and a.account_id=p_account and a.withdrawn_at is null and d.tipo='competidor' and d.estado='activo' and d.publico and d.moderacion_estado='normal' and d.verificacion_estado='verificado'
 and d.fecha_nacimiento_verificada<=(current_date-interval '18 years')::date and ap.fecha_nacimiento<=(current_date-interval '18 years')::date and kx_sport_record_private.account_live(a.account_id))
$$;
create function kx_sport_record_private.rep_current(p_relation uuid,p_athlete uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.kombax_professional_delegations_v198 r
 join public.kx_sport_athletes_r280 a on a.competitor_id=r.target_profile_id
 join public.perfiles_kombax_directos d on d.id=r.professional_profile_id
 join public.kombax_account_private_r117 ap on ap.perfil_id=d.perfil_id
 where r.id=p_relation and a.id=p_athlete and r.status='accepted' and r.accepted_by=a.account_id and r.accepted_at is not null and r.revoked_at is null
 and (r.starts_at is null or r.starts_at<=now()) and (r.expires_at is null or r.expires_at>now())
 and d.tipo='profesional' and d.estado='activo' and d.moderacion_estado='normal' and d.verificacion_estado='verificado'
 and ap.fecha_nacimiento<=(current_date-interval '18 years')::date and kx_sport_record_private.account_live(d.perfil_id)
 and public.app_kombax_professional_has_specialty_v198(d.id,'representante_manager'))
$$;
create function kx_sport_record_private.current_scope(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_sport_record_private.grants g
 left join kx_club_fighter_private.publication_grants c on c.id=g.club_grant_id
 where g.id=p_id and g.revoked_at is null and kx_sport_record_private.adult_card(g.athlete_id,g.account_id)
 and ((g.club_grant_id is not null and c.account_id=g.account_id and kx_club_fighter_private.grant_current(c.id)
  and (g.source='holder' or kx_club_fighter_private.valid_document(c.club_id,c.socio_id,g.document_id,g.document_date)))
 or (g.relation_id is not null and kx_sport_record_private.rep_current(g.relation_id,g.athlete_id))))
$$;
create function kx_sport_record_private.allowed(p_athlete uuid,p_kind text,p_context uuid,p_scope uuid) returns boolean language sql stable security definer set search_path='' as $$
 select kx_sport_record_private.enabled() and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(auth.uid()) and exists(select 1 from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos d on d.id=a.competitor_id and d.perfil_id=a.account_id
 where a.id=p_athlete and a.withdrawn_at is null and d.tipo='competidor' and d.estado='activo' and d.moderacion_estado='normal'
 and ((p_kind='holder' and p_scope is null and a.account_id=auth.uid() and a.competitor_id=p_context)
 or exists(select 1 from kx_sport_record_private.grants g left join kx_club_fighter_private.publication_grants c on c.id=g.club_grant_id
 left join public.kombax_professional_delegations_v198 r on r.id=g.relation_id left join public.perfiles_kombax_directos pp on pp.id=r.professional_profile_id
 where g.id=p_scope and g.athlete_id=a.id and kx_sport_record_private.current_scope(g.id) and (p_kind<>'club' or g.allow_public or ((not a.visible or kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id)) and not exists(select 1 from kx_directory.self_publication_v1 l join kx_directory.profiles dp on dp.slug=l.slug where l.account_id=a.account_id and l.competitor_id=a.competitor_id and l.delegation_id is null and l.full_card_opt_in_at>=dp.public_opt_in_at and a.visible)))
 and ((p_kind='club' and c.club_id=p_context and kx_club_fighter_private.manager(c.club_id,auth.uid()))
 or (p_kind='representative' and pp.id=p_context and pp.perfil_id=auth.uid())))))
$$;
-- Explicit scope for one existing club publication grant or one accepted professional relation.
-- An existing basic grant, generic membership/representation or internal photo consent is never enough.
create function public.kx_sport_record_grant_20236(p_athlete uuid,p_club_grant uuid,p_relation uuid,p_document uuid,p_public boolean,p_confirm boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280; c kx_club_fighter_private.publication_grants; u uuid:=auth.uid(); day date; result uuid; holder boolean;
begin
 if not kx_sport_record_private.enabled() or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(u) or p_confirm is distinct from true or p_public is null or (p_club_grant is null)=(p_relation is null) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 select * into a from public.kx_sport_athletes_r280 where id=p_athlete for update;
 if not found or not kx_sport_record_private.adult_card(a.id,a.account_id) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 holder:=a.account_id=u;
 if p_club_grant is not null then
  select * into c from kx_club_fighter_private.publication_grants where id=p_club_grant and account_id=a.account_id for share;
  if not found or not kx_club_fighter_private.grant_current(c.id) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  if holder then if p_document is not null then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  else
   if not kx_club_fighter_private.manager(c.club_id,u) or p_document is null then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
   select fecha_documento into day from public.documentos_socios where id=p_document for share;
   if day is null or not kx_club_fighter_private.valid_document(c.club_id,c.socio_id,p_document,day) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
   -- Revoked scopes are sticky for managers. Only the holder may override a withdrawal.
   if exists(select 1 from kx_sport_record_private.grants g join kx_club_fighter_private.publication_grants old on old.id=g.club_grant_id where g.athlete_id=a.id and old.club_id=c.club_id and g.revoked_at is not null) then raise exception 'SPORT_RECORD_SCOPE_REVOKED';end if;
  end if;
 else
  if not holder or p_document is not null or p_public then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  perform 1 from public.kombax_professional_delegations_v198 where id=p_relation for share;
  if not found or not kx_sport_record_private.rep_current(p_relation,a.id) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 end if;
 select g.id into result from kx_sport_record_private.grants g where g.athlete_id=a.id and g.club_grant_id is not distinct from p_club_grant and g.relation_id is not distinct from p_relation and g.revoked_at is null;
 if result is not null then
  if not kx_sport_record_private.current_scope(result) or not exists(select 1 from kx_sport_record_private.grants g where id=result and allow_public=p_public) then raise exception 'SPORT_RECORD_SCOPE_RENEW';end if;
  return result;
 end if;
 insert into kx_sport_record_private.grants(athlete_id,account_id,club_grant_id,relation_id,grant_actor,source,document_id,document_date,allow_public) values(a.id,a.account_id,p_club_grant,p_relation,u,case when holder then 'holder' else 'document_attested' end,p_document,day,p_public) returning id into result;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(u,a.id,'record.grant');
 return result;
end$$;
create function public.kx_sport_record_revoke_20236(p_scope uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare g kx_sport_record_private.grants;
begin
 select * into g from kx_sport_record_private.grants where id=p_scope and account_id=auth.uid() for update;
 if not found or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(auth.uid()) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 if g.revoked_at is null then
 update kx_sport_record_private.grants set revoked_at=clock_timestamp(),public_totals=false,public_history=false where id=g.id;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),g.athlete_id,'record.revoke');end if;
 return true;
end$$;
create function public.kx_sport_record_scopes_20236(p_kind text,p_context uuid,p_athlete uuid default null,p_member uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not kx_sport_record_private.enabled() or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(auth.uid()) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 if p_kind='holder' then
 if not kx_sport_record_private.allowed(p_athlete,'holder',p_context,null) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 select jsonb_build_object('clubs',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',cl.nombre,'scope',g.id,'current',kx_sport_record_private.current_scope(g.id),'allow_public',g.allow_public)) from public.kx_sport_athletes_r280 a join kx_club_fighter_private.publication_grants c on c.account_id=a.account_id join public.clubes cl on cl.id=c.club_id left join kx_sport_record_private.grants g on g.athlete_id=a.id and g.club_grant_id=c.id and g.revoked_at is null where a.id=p_athlete and kx_club_fighter_private.grant_current(c.id)),'[]'::jsonb),
 'representatives',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',p.nombre_publico,'scope',g.id,'current',kx_sport_record_private.current_scope(g.id))) from public.kx_sport_athletes_r280 a join public.kombax_professional_delegations_v198 r on r.target_profile_id=a.competitor_id join public.perfiles_kombax_directos p on p.id=r.professional_profile_id left join kx_sport_record_private.grants g on g.athlete_id=a.id and g.relation_id=r.id and g.revoked_at is null where a.id=p_athlete and kx_sport_record_private.rep_current(r.id,a.id)),'[]'::jsonb),
 'withdrawable',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'kind',case when g.club_grant_id is not null then 'club' else 'representative' end,'current',kx_sport_record_private.current_scope(g.id))) from kx_sport_record_private.grants g where g.athlete_id=p_athlete and g.account_id=auth.uid() and g.revoked_at is null),'[]'::jsonb)) into result;
 elsif p_kind='representative' then
 if not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_context and d.perfil_id=auth.uid() and d.tipo='profesional' and d.estado='activo') then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 select jsonb_build_object('records',coalesce(jsonb_agg(jsonb_build_object('athlete',a.id,'name',a.display_name,'scope',g.id)),'[]'::jsonb)) into result from kx_sport_record_private.grants g join public.kx_sport_athletes_r280 a on a.id=g.athlete_id where kx_sport_record_private.allowed(a.id,p_kind,p_context,g.id);
 elsif p_kind='club' then
 if not kx_club_fighter_private.manager(p_context,auth.uid()) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 select jsonb_build_object('records',coalesce(jsonb_agg(jsonb_build_object('athlete',a.id,'name',a.display_name,'parent',c.id,'scope',g.id,'current',kx_sport_record_private.current_scope(g.id),'allow_public',g.allow_public)),'[]'::jsonb)) into result from public.kx_sport_athletes_r280 a join kx_club_fighter_private.publication_grants c on c.account_id=a.account_id left join kx_sport_record_private.grants g on g.club_grant_id=c.id and g.athlete_id=a.id and g.revoked_at is null where c.club_id=p_context and c.socio_id=p_member and (p_athlete is null or a.id=p_athlete) and kx_club_fighter_private.grant_current(c.id) and kx_sport_record_private.adult_card(a.id,a.account_id);
 else raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 return result;
end$$;
-- New edits and legacy edits invalidate the record revision. Legacy summaries
-- changing their four fields must use the new editor; never silently lose NC.
create function kx_sport_record_private.bump_summary() returns trigger language plpgsql set search_path='' as $$
begin
 if row(new.fights,new.wins,new.losses,new.draws,new.no_contests,new.show_history) is distinct from row(old.fights,old.wins,old.losses,old.draws,old.no_contests,old.show_history) then
  if new.no_contests is not distinct from old.no_contests and row(new.fights,new.wins,new.losses,new.draws) is distinct from row(old.fights,old.wins,old.losses,old.draws) and new.no_contests is not null then raise exception 'SPORT_RECORD_USE_EDITOR';end if;
  new.record_revision:=old.record_revision+1;
 end if;
 return new;
end$$;
create trigger sport_record_summary_revision before update on public.kx_sport_athletes_r280 for each row execute function kx_sport_record_private.bump_summary();
create function kx_sport_record_private.bump_bout() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update public.kx_sport_athletes_r280 set record_revision=record_revision+1 where id=coalesce(new.athlete_id,old.athlete_id);
 return null;
end$$;
create trigger sport_record_bout_revision after insert or update or delete on public.kx_sport_bouts_r280 for each row execute function kx_sport_record_private.bump_bout();
create function kx_sport_record_private.detail_counts(p_athlete uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('fights',count(*),'wins',count(*) filter(where outcome='win'),'losses',count(*) filter(where outcome='loss'),'draws',count(*) filter(where outcome='draw'),'no_contests',count(*) filter(where outcome='no_contest')) from public.kx_sport_bouts_r280 where athlete_id=p_athlete
$$;
create function kx_sport_record_private.coherent(p_athlete uuid,f integer,w integer,l integer,d integer,n integer) returns boolean language sql stable set search_path='' as $$
 select (f is null or (f>=coalesce(w,0)+coalesce(l,0)+coalesce(d,0)+coalesce(n,0) and f>=(b->>'fights')::integer))
 and (w is null or w>=(b->>'wins')::integer) and (l is null or l>=(b->>'losses')::integer) and (d is null or d>=(b->>'draws')::integer) and (n is null or n>=(b->>'no_contests')::integer)
 from kx_sport_record_private.detail_counts(p_athlete) b
$$;
create function public.kx_sport_record_read_20236(p_athlete uuid,p_kind text,p_context uuid,p_scope uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280; g kx_sport_record_private.grants;
begin
 if not kx_sport_record_private.allowed(p_athlete,p_kind,p_context,p_scope) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 select * into a from public.kx_sport_athletes_r280 where id=p_athlete;
 select * into g from kx_sport_record_private.grants where id=p_scope;
 return jsonb_build_object('id',a.id,'name',a.display_name,'revision',a.record_revision,'summary',jsonb_build_object('fights',a.fights,'wins',a.wins,'losses',a.losses,'draws',a.draws,'no_contests',a.no_contests),'detail_counts',kx_sport_record_private.detail_counts(a.id),
 'coherent',kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests),'allow_public',coalesce(g.allow_public,false),'public_totals',coalesce(g.public_totals,false),'public_history',coalesce(g.public_history,false),
 'bouts',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'date',b.bout_date,'event',b.event_name,'discipline',b.discipline,'outcome',b.outcome,'opponent',case when o.allow_opponent_link and o.visible and o.withdrawn_at is null and kx_sport_record_private.adult_card(o.id,o.account_id) and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0 then o.display_name end,'opponent_id',case when o.allow_opponent_link and o.visible and o.withdrawn_at is null and kx_sport_record_private.adult_card(o.id,o.account_id) and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0 then o.id end,'source','declared') order by b.bout_date desc,b.id) from public.kx_sport_bouts_r280 b left join public.kx_sport_athletes_r280 o on o.id=b.opponent_athlete_id where b.athlete_id=a.id),'[]'::jsonb));
end$$;
create function public.kx_sport_record_write_20236(p_athlete uuid,p_kind text,p_context uuid,p_scope uuid,p_revision bigint,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.kx_sport_athletes_r280; g kx_sport_record_private.grants; x text; f integer;w integer;l integer;d integer;n integer;bid uuid;opp uuid;dt date;ev_name text;disc_name text;outcome_name text;result uuid;
begin
 select * into a from public.kx_sport_athletes_r280 where id=p_athlete for update;
 if not found or not kx_sport_record_private.allowed(p_athlete,p_kind,p_context,p_scope) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 if p_scope is not null then
  select * into g from kx_sport_record_private.grants where id=p_scope for update;
  if not found then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  if p_kind='club' then
   perform 1 from kx_club_fighter_private.publication_grants c join public.socios s on s.id=c.socio_id and s.club_id=c.club_id join public.miembros_club m on m.club_id=c.club_id and m.perfil_id=auth.uid() and m.activo and m.rol in ('direccion','secretaria') where c.id=g.club_grant_id for share of c,s,m;
   if not found then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
   if g.document_id is not null then perform 1 from public.documentos_socios where id=g.document_id for share;end if;
  elsif p_kind='representative' then
   perform 1 from public.kombax_professional_delegations_v198 r join public.perfiles_kombax_directos p on p.id=r.professional_profile_id where r.id=g.relation_id for share of r,p;
   if not found then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  end if;
  if not kx_sport_record_private.allowed(p_athlete,p_kind,p_context,p_scope) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 end if;
 if a.record_revision is distinct from p_revision or jsonb_typeof(p_data)<>'object' then raise exception 'SPORT_RECORD_STALE';end if;
 if p_action='summary' then
  if (select count(*) from jsonb_object_keys(p_data))<>5 or not (p_data ?& array['fights','wins','losses','draws','no_contests']) then raise exception 'SPORT_RECORD_FIELDS';end if;
  foreach x in array array['fights','wins','losses','draws','no_contests'] loop
   if jsonb_typeof(p_data->x) not in ('number','null') or (p_data->x)::text !~ '^(null|[0-9]{1,5})$' then raise exception 'SPORT_RECORD_FIELDS';end if;
  end loop;
  f:=(p_data->>'fights')::integer;w:=(p_data->>'wins')::integer;l:=(p_data->>'losses')::integer;d:=(p_data->>'draws')::integer;n:=(p_data->>'no_contests')::integer;
  if not kx_sport_record_private.coherent(a.id,f,w,l,d,n) then raise exception 'SPORT_RECORD_INCONSISTENT';end if;
  update public.kx_sport_athletes_r280 set fights=f,wins=w,losses=l,draws=d,no_contests=null,updated_at=clock_timestamp() where id=a.id;
  update public.kx_sport_athletes_r280 set no_contests=n where id=a.id;
 elsif p_action='save_bout' then
  if (select count(*) from jsonb_object_keys(p_data))<>6 or not (p_data ?& array['id','date','event','discipline','outcome','opponent_id']) then raise exception 'SPORT_RECORD_FIELDS';end if;
  bid:=nullif(p_data->>'id','')::uuid;opp:=nullif(p_data->>'opponent_id','')::uuid;dt:=(p_data->>'date')::date;ev_name:=btrim(p_data->>'event');disc_name:=btrim(p_data->>'discipline');outcome_name:=p_data->>'outcome';
  if dt is null or dt>current_date or dt<'1900-01-01'::date or ev_name is null or length(ev_name) not between 1 and 120 or ev_name~'[[:cntrl:]]' or disc_name is null or length(disc_name) not between 1 and 80 or disc_name~'[[:cntrl:]]' or outcome_name is null or outcome_name not in ('win','loss','draw','no_contest') then raise exception 'SPORT_RECORD_FIELDS';end if;
  if opp is not null and (opp=a.id or not exists(select 1 from public.kx_sport_athletes_r280 o where o.id=opp and o.allow_opponent_link and o.visible and o.withdrawn_at is null and kx_sport_record_private.adult_card(o.id,o.account_id) and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0)) then raise exception 'SPORT_RECORD_OPPONENT';end if;
  if exists(select 1 from public.kx_sport_bouts_r280 b where b.athlete_id=a.id and b.id is distinct from bid and b.bout_date=dt and b.event_name=ev_name and b.discipline=disc_name and b.opponent_athlete_id is not distinct from opp) then raise exception 'SPORT_RECORD_DUPLICATE';end if;
  if bid is null then
   if (select count(*) from public.kx_sport_bouts_r280 where athlete_id=a.id)>=1000 then raise exception 'SPORT_RECORD_LIMIT';end if;
   insert into public.kx_sport_bouts_r280(athlete_id,opponent_athlete_id,bout_date,event_name,discipline,outcome) values(a.id,opp,dt,ev_name,disc_name,outcome_name) returning id into result;
  else update public.kx_sport_bouts_r280 set opponent_athlete_id=opp,bout_date=dt,event_name=ev_name,discipline=disc_name,outcome=outcome_name where id=bid and athlete_id=a.id returning id into result;end if;
  if result is null then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  if not kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then raise exception 'SPORT_RECORD_INCONSISTENT';end if;
 elsif p_action='remove_bout' then
  if (select count(*) from jsonb_object_keys(p_data))<>1 or not (p_data ? 'id') then raise exception 'SPORT_RECORD_FIELDS';end if;
  delete from public.kx_sport_bouts_r280 where id=(p_data->>'id')::uuid and athlete_id=a.id returning id into result;
  if result is null then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 elsif p_action='visibility' then
  if p_kind<>'club' or not coalesce(g.allow_public,false) or (select count(*) from jsonb_object_keys(p_data))<>2 or jsonb_typeof(p_data->'totals') is distinct from 'boolean' or jsonb_typeof(p_data->'history') is distinct from 'boolean' or (p_data->>'history')::boolean and not (p_data->>'totals')::boolean then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  if not exists(select 1 from kx_directory.self_publication_v1 p where p.account_id=a.account_id and p.competitor_id=a.competitor_id and p.delegation_id=g.club_grant_id) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  update kx_sport_record_private.grants set public_totals=(p_data->>'totals')::boolean,public_history=(p_data->>'history')::boolean where id=g.id;
  update public.kx_sport_athletes_r280 set record_revision=record_revision+1 where id=a.id;
 else raise exception 'SPORT_RECORD_FIELDS';end if;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),a.id,'record.'||p_action);
 return public.kx_sport_record_read_20236(p_athlete,p_kind,p_context,p_scope)||jsonb_build_object('saved_bout',result);
end$$;
create function kx_sport_record_private.public_opponent(p_athlete uuid) returns text language sql stable security definer set search_path='' as $$
 select d.public_name from public.kx_sport_athletes_r280 o join kx_directory.self_publication_v1 p on p.account_id=o.account_id and p.competitor_id=o.competitor_id cross join lateral public.kx_directory_profile_v1(p.slug) d
 where kx_sport_record_private.enabled() and o.id=p_athlete and o.visible and o.allow_opponent_link and o.withdrawn_at is null and kx_sport_record_private.adult_card(o.id,o.account_id)
 and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0 limit 1
$$;
create function public.kx_sport_save_metadata_20236(p_competitor uuid,p_name text,p_zone text,p_publish boolean,p_social boolean,p_fights integer,p_wins integer,p_losses integer,p_draws integer,p_show_age boolean,p_show_history boolean,p_allow_opponent_link boolean,p_level text,p_club text,p_country text,p_disciplines text[],p_web_country boolean,p_web_region boolean,p_web_club boolean,p_category_discipline text,p_category_weight numeric,p_notice_version text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a public.kx_sport_athletes_r280; result jsonb;
begin
 if not kx_sport_record_private.enabled() or not kx_event_publication_private.session_live() then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_competitor::text,701));perform pg_advisory_xact_lock(hashtextextended(u::text,702));
 select * into a from public.kx_sport_athletes_r280 where account_id=u for update;
 if found then
  if a.competitor_id<>p_competitor then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
  p_fights:=a.fights;p_wins:=a.wins;p_losses:=a.losses;p_draws:=a.draws;
 end if;
 result:=public.kx_sport_save_publish_v3(p_competitor,p_name,p_zone,p_publish,p_social,p_fights,p_wins,p_losses,p_draws,p_show_age,p_show_history,p_allow_opponent_link,p_level,p_club,p_country,p_disciplines,p_web_country,p_web_region,p_web_club,p_category_discipline,p_category_weight,p_notice_version);
 if result is null or (a.id is not null and result->>'id' is distinct from a.id::text) then raise exception 'SPORT_RECORD_SCOPE_REQUIRED';end if;
 return result;
end$$;
revoke all on function public.kx_sport_save_metadata_20236(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[],boolean,boolean,boolean,text,numeric,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_sport_save_metadata_20236(uuid,text,text,boolean,boolean,integer,integer,integer,integer,boolean,boolean,boolean,text,text,text,text[],boolean,boolean,boolean,text,numeric,text) to authenticated;
-- The current public projection remains the eligibility gate, and only explicit
-- club-record scope can add fields that were deliberately absent from v1.
create function kx_sport_record_private.club_public(p_athlete uuid,p_club_grant uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce((select jsonb_build_object('fights',a.fights,'wins',a.wins,'losses',a.losses,'draws',a.draws,'no_contests',a.no_contests,'record_source','declared',
 'history_visible',g.public_history,'history',case when g.public_history then (select coalesce(jsonb_agg(b),'[]'::jsonb) from (select bout_date as date,event_name as event,discipline,outcome,'declared'::text as source,kx_sport_record_private.public_opponent(opponent_athlete_id) as opponent from public.kx_sport_bouts_r280 where athlete_id=a.id order by bout_date desc,id limit 100) b) end)
 from public.kx_sport_athletes_r280 a join kx_sport_record_private.grants g on g.athlete_id=a.id and g.club_grant_id=p_club_grant and g.public_totals
 where kx_sport_record_private.enabled() and a.id=p_athlete and a.visible and kx_sport_record_private.current_scope(g.id) and kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests)),'{}'::jsonb)
$$;
do $$declare definition text; original text;begin
 select pg_get_functiondef('public.kx_directory_profile_v2(text)'::regprocedure) into definition;original:=definition;
 definition:=replace(definition,'''licenses'',''[]''::jsonb) when l.full_card_opt_in_at','''licenses'',''[]''::jsonb)||kx_sport_record_private.club_public(a.id,l.delegation_id) when l.full_card_opt_in_at');
 definition:=replace(definition,'discipline,outcome from public.kx_sport_bouts_r280','discipline,outcome,''declared''::text as source,kx_sport_record_private.public_opponent(opponent_athlete_id) as opponent from public.kx_sport_bouts_r280');
 definition:=replace(definition,'''draws'',a.draws,','''draws'',case when not kx_sport_record_private.enabled() or kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then a.draws end,''no_contests'',case when kx_sport_record_private.enabled() and kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then a.no_contests end,''record_source'',''declared'',');
 definition:=replace(definition,'''fights'',a.fights,''wins'',a.wins,''losses'',a.losses,','''fights'',case when not kx_sport_record_private.enabled() or kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then a.fights end,''wins'',case when not kx_sport_record_private.enabled() or kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then a.wins end,''losses'',case when not kx_sport_record_private.enabled() or kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then a.losses end,');
 if definition=original or strpos(definition,'club_public')=0 then raise exception 'SPORT_RECORD_SOURCE_DRIFT';end if;execute definition;
 select pg_get_functiondef('public.kx_sport_card_extensions_r280(uuid)'::regprocedure) into definition;original:=definition;
 definition:=replace(definition,'return out_card;','return out_card||case when kx_club_fighter_private.delegation_only(a_account, a_competitor) then kx_sport_record_private.club_public(p_athlete,club_scope) when kx_sport_record_private.enabled() and not rec_ok then jsonb_build_object(''fights'',null,''wins'',null,''losses'',null,''draws'',null,''no_contests'',null,''record_source'',''declared'') when out_card->>''fights'' is not null then jsonb_build_object(''no_contests'',nc,''record_source'',''declared'') else ''{}''::jsonb end;');
 definition:=replace(definition,'declare base jsonb; out_card jsonb;','declare base jsonb; out_card jsonb; a_account uuid; a_competitor uuid; club_scope uuid; nc integer; rec_ok boolean;');
 definition:=replace(definition,'return out_card||','select a.account_id,a.competitor_id,l.delegation_id,case when kx_sport_record_private.enabled() and kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) then a.no_contests end,kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests) into a_account,a_competitor,club_scope,nc,rec_ok from public.kx_sport_athletes_r280 a left join kx_directory.self_publication_v1 l on l.account_id=a.account_id and l.competitor_id=a.competitor_id where a.id=p_athlete; return out_card||');
 if definition=original or strpos(definition,'club_public')=0 then raise exception 'SPORT_RECORD_SOURCE_DRIFT';end if;execute definition;
end$$;
revoke all on all functions in schema kx_sport_record_private from public,anon,authenticated,service_role;
revoke all on function public.kx_sport_record_grant_20236(uuid,uuid,uuid,uuid,boolean,boolean),public.kx_sport_record_revoke_20236(uuid),public.kx_sport_record_scopes_20236(text,uuid,uuid,uuid),public.kx_sport_record_read_20236(uuid,text,uuid,uuid),public.kx_sport_record_write_20236(uuid,text,uuid,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.kx_sport_record_grant_20236(uuid,uuid,uuid,uuid,boolean,boolean),public.kx_sport_record_revoke_20236(uuid),public.kx_sport_record_scopes_20236(text,uuid,uuid,uuid),public.kx_sport_record_read_20236(uuid,text,uuid,uuid),public.kx_sport_record_write_20236(uuid,text,uuid,uuid,bigint,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
