begin;
do $$
declare o uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); rr uuid; k text; bmail text:='r323-b-'||replace(b::text,'-','')||'@example.test'; reply jsonb; blocked boolean;
begin
 begin
  insert into auth.users(id,email,email_confirmed_at,role,aud) values(o,'r323-owner-'||o::text||'@example.test',now(),'authenticated','authenticated'),(b,bmail,now(),'authenticated','authenticated'),(c,'r323-other-'||c::text||'@example.test',now(),'authenticated','authenticated');
  insert into public.perfiles(id,nombre) values(o,'Organizador QA'),(b,'Cuenta QA'),(c,'Ajeno QA') on conflict(id) do nothing;
  insert into public.kombax_account_private_r117(perfil_id,fecha_nacimiento,age_gate_version,source) values(o,'1990-01-01','qa-r323','qa'),(b,'1990-01-01','qa-r323','qa'),(c,'1990-01-01','qa-r323','qa') on conflict(perfil_id) do nothing;
  insert into public.perfiles_kombax_directos(id,perfil_id,tipo,slug,nombre_publico,estado,publico) values(d,o,'profesional','r323-qa-'||replace(d::text,'-',''),'Organizador QA','activo',false);
  insert into public.kombax_eventos_publicos(id,slug,tipo,nombre,estado,creador_tipo,creador_perfil_directo_id,creado_por,visibilidad) values(e,'r323-qa-'||replace(e::text,'-',''),'interclub','Prueba privada R323','proximo','perfil_directo',d,o,'publico');
  insert into kx_event_work_r321.enabled_events values(e,true);
  perform set_config('request.jwt.claim.sub',o::text,true);
  execute 'set local role authenticated';
  reply:=public.app_kx_event_workspace_index_r323(40);
  if not(reply @> jsonb_build_array(jsonb_build_object('event_id',e))) then raise exception 'owner index';end if;
  rr:=(public.app_kx_event_workspace_r323(e,null,'create','{"kind":"team","title":"Equipo QA transitorio"}')->>'id')::uuid;
  k:=public.app_kx_event_invite_r322(e,rr,'createLink',jsonb_build_object('email',bmail))->>'token';
  perform set_config('request.jwt.claim.sub',c::text,true); blocked:=false;
  begin perform public.app_kx_event_invite_r322(null,null,'claimLink',jsonb_build_object('token',k,'notice','event-work-v1'));exception when insufficient_privilege then blocked:=true;end;
  if not blocked then raise exception 'wrong account accepted';end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  reply:=public.app_kx_event_invite_r322(null,null,'claimLink',jsonb_build_object('token',k,'notice','event-work-v1'));
  if reply->>'room_id' is distinct from rr::text then raise exception 'claim mismatch';end if;
  perform public.app_kx_event_workspace_r323(e,rr,'send',jsonb_build_object('requestId',gen_random_uuid(),'body','Prueba con cuenta verificada sin perfil'));
  perform set_config('request.jwt.claim.sub',o::text,true);
  reply:=public.app_kx_event_workspace_r323(e,rr,'history','{}');
  if jsonb_array_length(reply)<>1 then raise exception 'text visibility mismatch';end if;
  perform public.app_kx_event_invite_r322(e,rr,'revokeProfile',jsonb_build_object('actor',b));
  perform set_config('request.jwt.claim.sub',b::text,true);blocked:=false;
  begin perform public.app_kx_event_workspace_r323(e,rr,'history','{}');exception when insufficient_privilege then blocked:=true;end;
  if not blocked then raise exception 'revoked account still has access';end if;
  execute 'reset role';
  raise sqlstate 'ZX001' using message='rollback fixture';
 exception when sqlstate 'ZX001' then
  perform set_config('kx.r323.qa_result','PASS sandbox SQL: scoped index, account-only claim, wrong identity denied, message, revocation; synthetic rows rolled back',true);
 end;
end;$$;
select current_setting('kx.r323.qa_result',true) as result, (select count(*) from kx_event_work_r321.enabled_events) enabled_events, (select count(*) from kx_event_work_r321.rooms) rooms;
rollback;