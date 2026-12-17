begin;
create table if not exists public.kx_hq_owner_tasks_r280(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 target text not null check(target in ('dot','chus','codex')),
 scope text not null check(scope in ('planificacion','borrador','revision')),
 brief text not null check(length(brief) between 1 and 2000),
 state text not null default 'draft' check(state in ('draft','approved','revoked')),
 created_at timestamptz not null default now(), approved_until timestamptz
);
create index if not exists kx_hq_owner_tasks_owner_date_r280 on public.kx_hq_owner_tasks_r280(owner_id,created_at desc);
create table if not exists public.kx_hq_owner_audit_r280(
 id bigint generated always as identity primary key,
 task_id uuid not null references public.kx_hq_owner_tasks_r280(id),
 actor uuid not null, action text not null check(action in ('draft','approve','revoke')),
 event_at timestamptz not null default now()
);
create index if not exists kx_hq_owner_audit_task_date_r280 on public.kx_hq_owner_audit_r280(task_id,id desc);
alter table public.kx_hq_owner_tasks_r280 enable row level security;
alter table public.kx_hq_owner_audit_r280 enable row level security;
revoke all on public.kx_hq_owner_tasks_r280,public.kx_hq_owner_audit_r280 from public,anon,authenticated;
create or replace function public.kx_hq_owner_queue_r280(p_action text default 'list',p_id uuid default null,p_target text default null,p_scope text default null,p_brief text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tid uuid; result jsonb;
begin
 if uid is null or not exists(select 1 from public.kombax_platform_admins a where a.perfil_id=uid and a.nivel='owner' and a.activo) then raise exception 'NOT_AUTHORIZED';end if;
 if p_action='list' then
  select coalesce(jsonb_agg(x.row order by x.created_at desc,x.id),'[]'::jsonb) into result from (
   select t.id,t.created_at,jsonb_build_object('id',t.id,'target',t.target,'scope',t.scope,'brief',t.brief,'state',case when t.state='approved' and t.approved_until<=now() then 'expired' else t.state end,'approved_until',t.approved_until,'audit',coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'at',a.event_at) order by a.id desc) from public.kx_hq_owner_audit_r280 a where a.task_id=t.id),'[]'::jsonb)) row
   from public.kx_hq_owner_tasks_r280 t where t.owner_id=uid order by t.created_at desc,t.id limit 50
  )x;
  return result;
 elsif p_action='draft' then
  insert into public.kx_hq_owner_tasks_r280(owner_id,target,scope,brief) values(uid,p_target,p_scope,trim(p_brief)) returning id into tid;
 elsif p_action='approve' then
  update public.kx_hq_owner_tasks_r280 set state='approved',approved_until=now()+interval '24 hours' where id=p_id and owner_id=uid and state='draft' returning id into tid;
 elsif p_action='revoke' then
  update public.kx_hq_owner_tasks_r280 set state='revoked' where id=p_id and owner_id=uid and state in ('draft','approved') returning id into tid;
 else raise exception 'INVALID_ACTION';end if;
 if tid is null then raise exception 'INVALID_TRANSITION';end if;
 insert into public.kx_hq_owner_audit_r280(task_id,actor,action) values(tid,uid,p_action);
 return jsonb_build_object('id',tid);
end $$;
revoke all on function public.kx_hq_owner_queue_r280(text,uuid,text,text,text) from public,anon;
grant execute on function public.kx_hq_owner_queue_r280(text,uuid,text,text,text) to authenticated;
commit;
