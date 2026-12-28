-- REVIEW ONLY. No production application or enablement.
-- Premium draft studio: existing Events entities and media are canonical.
begin;
create schema if not exists kx_event_promotions_private;
revoke all on schema kx_event_promotions_private from public,anon,authenticated;
create table kx_event_promotions_private.entitlements(
 event_id uuid primary key references public.kombax_eventos_publicos(id) on delete cascade,
 enabled boolean not null default false
);
create table kx_event_promotions_private.drafts(
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.kombax_eventos_publicos(id) on delete cascade,
 kind text not null check(kind in ('giveaway','sponsor')),
 sponsor_id uuid references public.kombax_evento_entidades(id) on delete set null,
 media_id uuid references public.kombax_evento_media(id) on delete set null,
 title text not null check(char_length(title) between 3 and 160),
 description text not null default '' check(char_length(description)<=3000),
 instructions text not null default '' check(char_length(instructions)<=6000),
 prize text not null default '' check(char_length(prize)<=1200),
 prize_count integer not null default 1 check(prize_count between 1 and 100),
 starts_at timestamptz, ends_at timestamptz, draw_at timestamptz,
 status text not null default 'draft' check(status in ('draft','archived')),
 created_by uuid not null, updated_by uuid not null,
 updated_at timestamptz not null default now(), revision integer not null default 1,
 check(ends_at is null or starts_at is null or ends_at>starts_at),
 check(draw_at is null or ends_at is null or draw_at>=ends_at)
);
create index kx_event_promotions_drafts_event_idx on kx_event_promotions_private.drafts(event_id,kind,updated_at desc);
create index kx_event_promotions_drafts_sponsor_idx on kx_event_promotions_private.drafts(sponsor_id);
create index kx_event_promotions_drafts_media_idx on kx_event_promotions_private.drafts(media_id);
alter table kx_event_promotions_private.entitlements enable row level security;
alter table kx_event_promotions_private.drafts enable row level security;
revoke all on all tables in schema kx_event_promotions_private from public,anon,authenticated;
-- No direct Data API writes. Only authorized event management can access draft RPC.
create function public.app_kx_event_promotions_draft_v1(p_event_id uuid,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid(); d kx_event_promotions_private.drafts;
 v_id uuid; v_sponsor uuid; v_media uuid; v_revision integer; v_kind text;
 v_title text; v_description text; v_instructions text; v_prize text;
 v_count integer; v_start timestamptz; v_end timestamptz; v_draw timestamptz;
begin
 if actor is null or not exists(select 1 from auth.users u where u.id=actor and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now()))
 or not coalesce(kombax_payments.can_manage_event_r65(actor,p_event_id),false) then raise exception 'EVENT_MANAGE_REQUIRED' using errcode='42501';end if;
 if not exists(select 1 from kx_event_promotions_private.entitlements x join public.kombax_eventos_publicos e on e.id=x.event_id where x.event_id=p_event_id and x.enabled and e.estado<>'cancelado') then raise exception 'EVENT_PROMOTIONS_NOT_ENABLED' using errcode='42501';end if;
 if p_action='list' then
  return jsonb_build_object('event_id',p_event_id,'drafts',coalesce((select jsonb_agg(to_jsonb(x)-'created_by'-'updated_by' order by x.updated_at desc) from (select * from kx_event_promotions_private.drafts where event_id=p_event_id and status='draft' order by updated_at desc limit 100) x),'[]'::jsonb));
 end if;
 if p_action is null or p_action not in ('save','archive') or p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'PROMOTION_INVALID';end if;
 if exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('id','revision','kind','sponsor_id','media_id','title','description','instructions','prize','prize_count','starts_at','ends_at','draw_at')) then raise exception 'PROMOTION_INVALID';end if;
 v_id:=nullif(p_payload->>'id','')::uuid;v_revision:=nullif(p_payload->>'revision','')::integer;
 -- Serialize limits and edits within a single event. No cross-event upsert.
 -- Hold the authoritative event row while a draft is changed: cancellation
 -- and event deletion cannot slip between initial checks and mutation.
 perform 1 from public.kombax_eventos_publicos where id=p_event_id and estado<>'cancelado' for share;
 if not found then raise exception 'EVENT_PROMOTIONS_NOT_ENABLED';end if;
 perform 1 from kx_event_promotions_private.entitlements where event_id=p_event_id and enabled for update;
 if not found then raise exception 'EVENT_PROMOTIONS_NOT_ENABLED';end if;
 if not coalesce(kombax_payments.can_manage_event_r65(actor,p_event_id),false) then raise exception 'EVENT_MANAGE_REQUIRED' using errcode='42501';end if;
 if v_id is not null then
  select * into d from kx_event_promotions_private.drafts where id=v_id and event_id=p_event_id and status='draft' for update;
  if not found or v_revision is distinct from d.revision then raise exception 'PROMOTION_CONFLICT';end if;
 elsif p_action='archive' then raise exception 'PROMOTION_INVALID';
 end if;
 if p_action='archive' then
  update kx_event_promotions_private.drafts set status='archived',updated_by=actor,updated_at=now(),revision=revision+1 where id=d.id returning * into d;
  return to_jsonb(d)-'created_by'-'updated_by';
 end if;
 v_kind:=p_payload->>'kind';v_sponsor:=nullif(p_payload->>'sponsor_id','')::uuid;v_media:=nullif(p_payload->>'media_id','')::uuid;
 v_title:=btrim(coalesce(p_payload->>'title',''));v_description:=btrim(coalesce(p_payload->>'description',''));v_instructions:=btrim(coalesce(p_payload->>'instructions',''));v_prize:=btrim(coalesce(p_payload->>'prize',''));
 v_count:=coalesce(nullif(p_payload->>'prize_count','')::integer,1);
 v_start:=nullif(p_payload->>'starts_at','')::timestamptz;v_end:=nullif(p_payload->>'ends_at','')::timestamptz;v_draw:=nullif(p_payload->>'draw_at','')::timestamptz;
 if v_kind is null or v_kind not in ('giveaway','sponsor') or (v_id is not null and v_kind<>d.kind) or char_length(v_title) not between 3 and 160 or char_length(v_description)>3000 or char_length(v_instructions)>6000 or char_length(v_prize)>1200 or v_count not between 1 and 100 then raise exception 'PROMOTION_INVALID';end if;
 if v_kind='sponsor' and v_sponsor is null then raise exception 'SPONSOR_REQUIRED';end if;
 if v_sponsor is not null and not exists(select 1 from public.kombax_evento_entidades s where s.id=v_sponsor and s.evento_id=p_event_id and s.estado='aceptada' and s.rol in ('patrocinador_principal','patrocinador_oficial','patrocinador')) then raise exception 'SPONSOR_INVALID';end if;
 if v_media is not null and not exists(select 1 from public.kombax_evento_media m where m.id=v_media and m.evento_id=p_event_id and m.estado='visible' and m.tipo in ('foto','foto_referencia') and (m.expires_at is null or m.expires_at>now())) then raise exception 'MEDIA_INVALID';end if;
 if v_kind='sponsor' then v_prize:='';v_count:=1;v_draw:=null;end if;
 if v_id is null then
  if (select count(*) from kx_event_promotions_private.drafts where event_id=p_event_id and status='draft')>=100 then raise exception 'PROMOTION_LIMIT';end if;
  insert into kx_event_promotions_private.drafts(event_id,kind,sponsor_id,media_id,title,description,instructions,prize,prize_count,starts_at,ends_at,draw_at,created_by,updated_by)
  values(p_event_id,v_kind,v_sponsor,v_media,v_title,v_description,v_instructions,v_prize,v_count,v_start,v_end,v_draw,actor,actor) returning * into d;
 else
  update kx_event_promotions_private.drafts set sponsor_id=v_sponsor,media_id=v_media,title=v_title,description=v_description,instructions=v_instructions,prize=v_prize,prize_count=v_count,starts_at=v_start,ends_at=v_end,draw_at=v_draw,updated_by=actor,updated_at=now(),revision=revision+1 where id=d.id returning * into d;
 end if;
 return to_jsonb(d)-'created_by'-'updated_by';
end;$$;
revoke all on function public.app_kx_event_promotions_draft_v1(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_promotions_draft_v1(uuid,text,jsonb) to authenticated;
commit;
-- Intentionally no entitlement rows and no public participation/drawing API.
