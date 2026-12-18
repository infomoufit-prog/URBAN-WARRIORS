begin;
set local lock_timeout='3s';
create schema kx_event_media_gate_r330;
revoke all on schema kx_event_media_gate_r330 from public,anon,authenticated,service_role;
create table kx_event_media_gate_r330.reservations (
 event_id uuid not null, room_id uuid not null references kx_event_work_r321.rooms(id) on delete cascade,
 actor uuid not null references auth.users(id) on delete cascade, request_id uuid not null, media_id uuid not null unique,
 mime text not null, size_bytes integer not null, contents_sha256 text not null check (contents_sha256 ~ '^[0-9a-f]{64}$'),
 reserved_at timestamptz not null default clock_timestamp(), finalized_at timestamptz, primary key(room_id,actor,request_id),
 check ((mime in ('image/jpeg','image/png','image/webp') and size_bytes between 1 and 2097152)
  or (mime in ('video/mp4','video/webm') and size_bytes between 1 and 4128768))
);
alter table kx_event_media_gate_r330.reservations enable row level security;
revoke all on table kx_event_media_gate_r330.reservations from public,anon,authenticated,service_role;
create function public.app_kx_event_media_reserve_r330(e uuid,r uuid,a uuid,op text,i uuid,q uuid,m text,n integer,h text)
returns boolean language plpgsql security definer set search_path='' as $$
declare slot kx_event_media_gate_r330.reservations%rowtype; moment timestamptz;
begin
 if e is null or r is null or a is null or i is null or q is null or op is null
  or op not in ('reserve','finalize') or m is null or n is null or h is null or h !~ '^[0-9a-f]{64}$'
  or not ((m in ('image/jpeg','image/png','image/webp') and n between 1 and 2097152)
       or (m in ('video/mp4','video/webm') and n between 1 and 4128768)) then return false; end if;
 -- R321 validates ACL and obtains the room lock for the lifetime of the transaction.
 if public.app_kx_event_media_r321(e,r,a,'mayUpload',null,null,null,null) is distinct from true then return false; end if;
 moment:=clock_timestamp();
 select s.* into slot from kx_event_media_gate_r330.reservations s
  where s.room_id=r and s.actor=a and s.request_id=q;
 if found then
  if (slot.event_id,slot.media_id,slot.mime,slot.size_bytes,slot.contents_sha256)
    is distinct from (e,i,m,n,h) then return false; end if;
  if slot.finalized_at is not null then
   return exists(select 1 from kx_event_work_r321.posts p where p.room_id=r and p.actor=a and p.request_id=q and p.media_id=i);
  end if;
  if slot.reserved_at<moment-interval '5 minutes' then return false; end if;
  if op='reserve' then return true; end if;
  if public.app_kx_event_media_r321(e,r,a,'commit',i,q,m,n) is distinct from true then return false;end if;
  update kx_event_media_gate_r330.reservations s set finalized_at=moment
   where s.room_id=r and s.actor=a and s.request_id=q;
  return true;
 end if;
 if op<>'reserve' or exists(select 1 from kx_event_work_r321.posts p where p.room_id=r and p.actor=a and p.request_id=q) then return false;end if;
 -- Expired unresolved reservations count until operator reconciliation.
 if ((select count(*) from kx_event_work_r321.posts p
       where p.room_id=r and p.actor=a and p.media_id is not null and p.created_at>moment-interval '1 hour')
    +(select count(*) from kx_event_media_gate_r330.reservations s
       where s.room_id=r and s.actor=a and s.finalized_at is null))>=12 then return false;end if;
 insert into kx_event_media_gate_r330.reservations(event_id,room_id,actor,request_id,media_id,mime,size_bytes,contents_sha256)
 values(e,r,a,q,i,m,n,h) on conflict do nothing;
 return found;
end $$;
revoke all on function public.app_kx_event_media_reserve_r330(uuid,uuid,uuid,text,uuid,uuid,text,integer,text)
 from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_media_reserve_r330(uuid,uuid,uuid,text,uuid,uuid,text,integer,text) to service_role;
commit;