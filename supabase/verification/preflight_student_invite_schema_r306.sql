-- READ ONLY. Run only on the separately approved TEST project (ltsqqpgsjmkyhxtgnsbx).
-- This query reports catalog metadata, never reads participant rows or mutates a table.
begin read only;
with
table_requirements(schema_name, relation_name, columns_needed) as (
 values
 ('auth','users',array['id','email','email_confirmed_at','deleted_at']::text[]),
 ('public','clubes',array['id','slug','nombre','activo']::text[]),
 ('public','perfiles',array['id','nombre','apellidos']::text[]),
 ('public','miembros_club',array['club_id','perfil_id','rol','activo','coordinacion']::text[]),
 ('public','socios',array['id','club_id','email','estado','perfil_id','fecha_nacimiento','kombax_acceso_estado','kombax_acceso_email','kombax_acceso_modo','kombax_acceso_actualizado_en','kombax_vinculado_en']::text[]),
 ('public','tutores_socios',array['club_id','tutor_perfil_id','socio_id','parentesco','contacto_principal']::text[]),
 ('public','invitaciones_club',array['id','club_id','email','socio_id','expira_en','creado_en','email_enviado_en','aceptado_en','aceptado_por','estado','tipo_invitacion','email_estado','email_error','codigo']::text[]),
 ('public','preinscripciones',array['club_id','estado','email_acceso','kombax_activacion_estado','kombax_invitacion_id']::text[]),
 ('public','app_mutation_requests',array['request_id','user_id','operation','result']::text[])
),
absent_tables as (
 select r.schema_name||'.'||r.relation_name dependency from table_requirements r
 where to_regclass(format('%I.%I',r.schema_name,r.relation_name)) is null
),
absent_columns as (
 select r.schema_name||'.'||r.relation_name||'.'||c.column_name dependency
 from table_requirements r cross join lateral unnest(r.columns_needed) as c(column_name)
 where to_regclass(format('%I.%I',r.schema_name,r.relation_name)) is not null
 and not exists(select 1 from pg_attribute a where a.attrelid=to_regclass(format('%I.%I',r.schema_name,r.relation_name))
   and a.attname=c.column_name and a.attnum>0 and not a.attisdropped)
),
function_requirements(phase, signature) as (
 values
 ('sender_prerequisite','auth.uid()'),('sender_prerequisite','auth.jwt()'),
 ('sender_prerequisite','public.tiene_rol_club(uuid,public.rol_club[])'),
 ('sender_prerequisite','public.app_kombax_invitacion_crear_v059(uuid,text,text,text,text,integer)'),
 ('sender_prerequisite','public.app_kombax_alumno_invitar_r58(uuid,uuid,text)'),
 ('sender_prerequisite','public.app_kombax_invitacion_email_payload_v059(uuid)'),
 ('activation_prerequisite','public.app_kombax_invitacion_validar_v059(text,text)'),
 ('activation_prerequisite','public.app_kombax_alumno_aceptar_r59(text)'),
 ('activation_prerequisite','public.app_mutate_v160(text,jsonb,uuid)'),
 ('activation_prerequisite','public.app_mutate_v160_pre_invites_059(text,jsonb,uuid)'),
 ('activation_prerequisite','public.app_mutate_v160_pre_access_codes_060(text,jsonb,uuid)'),
 ('activation_prerequisite','public.app_mutate_v160_pre_lifecycle_133(text,jsonb,uuid)'),
 ('sender_installed','public.app_kombax_student_invites_list_r280(uuid)'),
 ('sender_installed','public.app_kombax_student_invite_get_or_create_r280(uuid,text,text,integer)'),
 ('sender_installed','public.app_kombax_student_invite_get_or_create_bound_r280(uuid,uuid,text)'),
 ('sender_installed','public.app_kombax_student_invite_claim_email_r280(uuid,boolean)'),
 ('sender_installed','public.app_kombax_student_invite_finish_email_r280(uuid,uuid,text)')
),
absent_functions as (
 select f.phase, f.signature dependency
 from function_requirements f
 where case
   when f.signature like '%public.rol_club[]%' and to_regtype('public.rol_club') is null then true
   else to_regprocedure(f.signature) is null end
)
select jsonb_build_object(
 'missing_tables',(select coalesce(jsonb_agg(dependency order by dependency),'[]') from absent_tables),
 'missing_columns',(select coalesce(jsonb_agg(dependency order by dependency),'[]') from absent_columns),
 'missing_sender_prerequisites',(select coalesce(jsonb_agg(dependency order by dependency),'[]') from absent_functions where phase='sender_prerequisite'),
 'missing_activation_prerequisites',(select coalesce(jsonb_agg(dependency order by dependency),'[]') from absent_functions where phase='activation_prerequisite'),
 'missing_r280_sender_functions',(select coalesce(jsonb_agg(dependency order by dependency),'[]') from absent_functions where phase='sender_installed')
) as invitation_schema_preflight;
rollback;
