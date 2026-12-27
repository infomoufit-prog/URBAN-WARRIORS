-- Additive, no alteration of canonical records on deployment. All writes require explicit user confirmation.
begin;
create function public.app_kx_assist_team_read_v1(p_club_id uuid,p_kind text,p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_rows jsonb;v_manager boolean;v_staff boolean;v_scope boolean;
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) or not exists(select 1 from public.clubes c where c.id=p_club_id and c.activo) then raise exception 'NOT_AUTHORIZED';end if;
 v_manager:=public.app_kombax_club_owner_fix14(p_club_id);
 v_staff:=public.tiene_rol_club(p_club_id,'direccion','secretaria');
 v_scope:=public.app_kombax_puede_gestionar_ambitos_v057(p_club_id);
 if p_kind in ('team','roles') and v_manager then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]'::jsonb) into v_rows from (
   select m.perfil_id id,trim(concat_ws(' ',p.nombre,p.apellidos)) name,array_agg(m.rol::text order by m.rol::text) roles,bool_or(m.coordinacion) coordination
   from public.miembros_club m join public.perfiles p on p.id=m.perfil_id
   where m.club_id=p_club_id and m.activo and m.rol::text in ('direccion','secretaria','economia','comunicacion','monitor') and (p_id is null or p_id=m.perfil_id)
   and (p_kind='roles' or not exists(select 1 from public.miembros_club a where a.club_id=p_club_id and a.perfil_id=m.perfil_id and a.rol='direccion'))
   group by m.perfil_id,p.nombre,p.apellidos order by name,id limit 201
  ) x;
 elsif p_kind='student' and (v_staff or v_scope) then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]'::jsonb) into v_rows from (
   select s.id,trim(concat_ws(' ',s.nombre,s.apellidos)) name,
    case when v_staff and p_id is not null then s.nombre end nombre,
    case when v_staff and p_id is not null then s.apellidos end apellidos,
    case when v_staff and p_id is not null then s.telefono end telefono,
    s.actualizado_en revision
   from public.socios s where s.club_id=p_club_id and s.estado in ('activo','prealta') and (p_id is null or s.id=p_id)
   order by name,id limit 201
  ) x;
 elsif p_kind='scope' and v_scope then
  select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]'::jsonb) into v_rows from (
   select a.id,a.nombre name,a.actualizado_en revision from public.club_ambitos_trabajo a where a.club_id=p_club_id and a.activo and (p_id is null or a.id=p_id) order by name,id limit 201
  ) x;
 elsif p_kind='assignment' and v_scope and p_id is not null then
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.nombre,'principal',x.principal) order by a.id),'[]'::jsonb) into v_rows
  from public.club_ambito_socios x join public.club_ambitos_trabajo a on a.club_id=x.club_id and a.id=x.ambito_id where x.club_id=p_club_id and x.socio_id=p_id and x.activo and a.activo;
 else raise exception 'NOT_AUTHORIZED';end if;
 if jsonb_array_length(v_rows)>200 then raise exception 'TOO_MANY_RESULTS';end if;
 return jsonb_build_object('club_id',p_club_id,'kind',p_kind,'rows',v_rows);
end$$;
create function public.app_kx_assist_team_change_v1(p_club_id uuid,p_operation text,p_id uuid,p_expected jsonb,p_payload jsonb,p_request_id uuid,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_rows jsonb;v_current jsonb;v_result jsonb;v_scope uuid;v_scope_rows jsonb;v_value text;v_student public.socios;
begin
 if auth.uid() is null or p_confirm is distinct from true or p_request_id is null or p_id is null or jsonb_typeof(p_expected) is distinct from 'object' or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'INVALID_CONFIRMATION';end if;
 -- Same lock as existing team-role RPC. All candidate mutations revalidate after it.
 perform 1 from public.clubes where id=p_club_id and activo for update;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 if p_operation='role' then
  v_rows:=public.app_kx_assist_team_read_v1(p_club_id,'team',p_id)->'rows';
  v_current:=v_rows->0;
  if v_current is null or v_current is distinct from p_expected then raise exception 'STALE_OR_FORBIDDEN';end if;
  if (select count(*) from jsonb_object_keys(p_payload))<>1 or p_payload->>'role' not in ('coordinacion','secretaria','economia','comunicacion','monitor') or p_payload->>'role' is null then raise exception 'INVALID_ROLE';end if;
  v_result:=public.app_kombax_club_team_role_fix14(p_club_id,p_id,p_payload->>'role');
  if v_result->>'ok'<>'true' then raise exception 'ROLE_FAILED';end if;
  v_result:=public.app_kx_assist_team_read_v1(p_club_id,'team',p_id)->'rows'->0;
 elsif p_operation='student' then
  if not public.tiene_rol_club(p_club_id,'direccion','secretaria') then raise exception 'NOT_AUTHORIZED';end if;
  perform 1 from public.socios where club_id=p_club_id and id=p_id and estado in ('activo','prealta') for update;
  if not found then raise exception 'STALE_OR_FORBIDDEN';end if;
  v_current:=public.app_kx_assist_team_read_v1(p_club_id,'student',p_id)->'rows'->0;
  if v_current is null or v_current is distinct from p_expected then raise exception 'STALE_OR_FORBIDDEN';end if;
  if (select count(*) from jsonb_object_keys(p_payload))<>2 or p_payload->>'field' not in ('nombre','apellidos','telefono') or p_payload->>'field' is null or jsonb_typeof(p_payload->'value') is distinct from 'string' then raise exception 'INVALID_FIELD';end if;
  v_value:=trim(p_payload->>'value');
  if length(v_value)>160 or v_value='' or v_value~'[[:cntrl:]]' or (p_payload->>'field'='telefono' and (length(v_value)>50 or v_value !~ '^\+?[0-9][0-9 ()-]{5,49}$')) then raise exception 'INVALID_VALUE';end if;
  update public.socios set nombre=case when p_payload->>'field'='nombre' then v_value else nombre end,apellidos=case when p_payload->>'field'='apellidos' then v_value else apellidos end,telefono=case when p_payload->>'field'='telefono' then v_value else telefono end,actualizado_en=clock_timestamp() where club_id=p_club_id and id=p_id;
  insert into public.auditoria(club_id,usuario_id,accion,entidad,registro_id,datos_nuevos) values(p_club_id,auth.uid(),'ASSIST_STUDENT_CONTACT_EDIT','socios',p_id::text,jsonb_build_object('field',p_payload->>'field','request_id',p_request_id));
  v_result:=public.app_kx_assist_team_read_v1(p_club_id,'student',p_id)->'rows'->0;
 elsif p_operation='assign' then
  if not public.app_kombax_puede_gestionar_ambitos_v057(p_club_id) then raise exception 'NOT_AUTHORIZED';end if;
  if (select count(*) from jsonb_object_keys(p_payload))<>2 or jsonb_typeof(p_payload->'principal') is distinct from 'boolean' then raise exception 'INVALID_SCOPE';end if;
  v_scope:=(p_payload->>'scope_id')::uuid;
  perform 1 from public.club_ambitos_trabajo where id=v_scope and club_id=p_club_id and activo for update;
  if not found then raise exception 'STALE_OR_FORBIDDEN';end if;
  perform 1 from public.socios where id=p_id and club_id=p_club_id and estado in ('activo','prealta') for update;
  if not found then raise exception 'STALE_OR_FORBIDDEN';end if;
  v_current:=jsonb_build_object('student',public.app_kx_assist_team_read_v1(p_club_id,'student',p_id)->'rows'->0,'scope',public.app_kx_assist_team_read_v1(p_club_id,'scope',v_scope)->'rows'->0,'assignments',public.app_kx_assist_team_read_v1(p_club_id,'assignment',p_id)->'rows');
  if v_current is distinct from p_expected then raise exception 'STALE_OR_FORBIDDEN';end if;
  v_result:=public.app_kombax_ambito_mutate_v057('ambito.student.set',jsonb_build_object('club_id',p_club_id,'ambito_id',v_scope,'socio_id',p_id,'principal',(p_payload->>'principal')::boolean),p_request_id);
  if v_result->>'ok'<>'true' then raise exception 'SCOPE_FAILED';end if;
  v_result:=public.app_kx_assist_team_read_v1(p_club_id,'assignment',p_id)->'rows';
 else raise exception 'INVALID_OPERATION';end if;
 return jsonb_build_object('ok',true,'club_id',p_club_id,'operation',p_operation,'request_id',p_request_id,'id',p_id,'data',v_result);
end$$;
create function public.app_kx_assist_team_invite_v1(p_club_id uuid,p_email text,p_role text,p_name text,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_email text:=lower(trim(p_email));v_result jsonb;v_exists boolean;
begin
 if p_confirm is distinct from true or auth.uid() is null or v_email is null or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or p_role is null or p_role not in ('coordinacion','secretaria','economia','comunicacion','monitor') or length(coalesce(p_name,''))>160 then raise exception 'INVALID_INVITATION';end if;
 perform 1 from public.clubes where id=p_club_id and activo for update;if not found then raise exception 'NOT_AUTHORIZED';end if;
 perform public.app_kx_assist_team_read_v1(p_club_id,'team',auth.uid());
 if exists(select 1 from public.invitaciones_club i where i.club_id=p_club_id and i.tipo_invitacion='equipo' and lower(i.email)=v_email and (i.estado='aceptada' or i.estado='pendiente' and i.expira_en>now())) then raise exception 'INVITATION_ALREADY_EXISTS';end if;
 v_result:=public.app_kombax_invitacion_crear_v059(p_club_id,'equipo',v_email,p_role,nullif(trim(p_name),''),168);
 select exists(select 1 from public.invitaciones_club i where i.id=(v_result->>'id')::uuid and i.club_id=p_club_id and lower(i.email)=v_email and i.tipo_invitacion='equipo' and i.estado='pendiente' and case when i.coordinacion then 'coordinacion' else i.rol::text end=p_role and i.expira_en>now()) into v_exists;
 if not v_exists then raise exception 'INVITATION_UNVERIFIED';end if;
 return v_result;
end$$;
revoke all on function public.app_kx_assist_team_read_v1(uuid,text,uuid),public.app_kx_assist_team_change_v1(uuid,text,uuid,jsonb,jsonb,uuid,boolean),public.app_kx_assist_team_invite_v1(uuid,text,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_assist_team_read_v1(uuid,text,uuid),public.app_kx_assist_team_change_v1(uuid,text,uuid,jsonb,jsonb,uuid,boolean),public.app_kx_assist_team_invite_v1(uuid,text,text,text,boolean) to authenticated;
commit;
