-- Private enrollment sheet and simple electronic signature. Additive only.
-- Manager verifies the signer in person and hands over a one-time link;
-- guests never receive a club session, membership credentials or publication rights.
begin;
create schema kx_enrollment_sheet_private;
revoke all on schema kx_enrollment_sheet_private from public,anon,authenticated,service_role;
create table kx_enrollment_sheet_private.records(
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null, socio_id uuid not null, prepared_by uuid not null,
 snapshot jsonb not null, snapshot_hash text not null check(snapshot_hash~'^[a-f0-9]{64}$'),
 token_hash text unique check(token_hash~'^[a-f0-9]{64}$'),
 state text not null default 'pending' check(state in('pending','signed','cancelled')),
 prepared_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '20 minutes',
 signed_at timestamptz, signer jsonb, strokes jsonb, evidence_hash text check(evidence_hash~'^[a-f0-9]{64}$'),
 pdf_bytes bytea, pdf_hash text check(pdf_hash~'^[a-f0-9]{64}$'), pdf_archived_at timestamptz,
 foreign key(club_id,socio_id) references public.socios(club_id,id) on delete cascade,
 check((state='pending')=(token_hash is not null)),
 check((pdf_bytes is null and pdf_hash is null and pdf_archived_at is null) or (state='signed' and octet_length(pdf_bytes) between 5 and 1500000 and pdf_hash is not null and pdf_archived_at is not null)),
 check((state='signed')=(signed_at is not null and signer is not null and strokes is not null and evidence_hash is not null))
);
alter table kx_enrollment_sheet_private.records enable row level security;
revoke all on all tables in schema kx_enrollment_sheet_private from public,anon,authenticated,service_role;
create index kx_enrollment_sheet_member_idx on kx_enrollment_sheet_private.records(club_id,socio_id,prepared_at desc);
create unique index kx_enrollment_sheet_one_pending on kx_enrollment_sheet_private.records(club_id,socio_id) where state='pending';
create function kx_enrollment_sheet_private.manager(c uuid,a uuid) returns boolean language sql stable set search_path='' as $$
 select a is not null and exists(select 1 from public.clubes cl join public.miembros_club m on m.club_id=cl.id where cl.id=c and cl.activo and m.perfil_id=a and m.activo and (m.rol::text in ('direccion','secretaria','coordinacion') or m.coordinacion is true))
$$;
create function kx_enrollment_sheet_private.hash(v jsonb) returns text language sql immutable set search_path='' as $$
 select encode(sha256(convert_to(v::text,'UTF8')),'hex')
$$;
create function kx_enrollment_sheet_private.valid_strokes(p jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare s jsonb; pt jsonb; n integer:=0; movement boolean:=false; prev jsonb;
begin
 if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 1 and 100 or octet_length(p::text)>100000 then return false;end if;
 for s in select value from jsonb_array_elements(p) loop
  if jsonb_typeof(s) is distinct from 'array' or jsonb_array_length(s) not between 2 and 1000 then return false;end if;
  prev:=null;
  for pt in select value from jsonb_array_elements(s) loop
   if jsonb_typeof(pt) is distinct from 'array' or jsonb_array_length(pt)<>2 or jsonb_typeof(pt->0) is distinct from 'number' or jsonb_typeof(pt->1) is distinct from 'number' then return false;end if;
   if (pt->>0)::numeric not between 0 and 1 or (pt->>1)::numeric not between 0 and 1 then return false;end if;
   n:=n+1;if n>3000 then return false;end if;
   if prev is not null and (abs((pt->>0)::numeric-(prev->>0)::numeric)+abs((pt->>1)::numeric-(prev->>1)::numeric))>=0.003 then movement:=true;end if;prev:=pt;
  end loop;
 end loop;
 return n>=2 and movement;
exception when others then return false;
end$$;
create function kx_enrollment_sheet_private.snapshot(c uuid, m uuid, opts jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare s public.socios;cl public.clubes;t public.tarifas; title text; controller text; contact text; address text; terms text; fee text; retention text; recipients text; activities text; public_channels text; guardian_expected text;
begin
 select * into s from public.socios where club_id=c and id=m and estado in ('activo','prealta');
 select * into cl from public.clubes where id=c and activo;
 if s.id is null or cl.id is null then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 if s.fecha_nacimiento is null or s.fecha_nacimiento>current_date or s.fecha_nacimiento<current_date-interval '120 years' then raise exception 'ENROLLMENT_SHEET_DOB_REQUIRED';end if;
 if jsonb_typeof(opts) is distinct from 'object' or octet_length(opts::text)>12000 then raise exception 'ENROLLMENT_SHEET_INVALID';end if;
 title:=btrim(coalesce(opts->>'title',''));controller:=btrim(coalesce(opts->>'controller',''));contact:=btrim(coalesce(opts->>'contact',''));address:=btrim(coalesce(opts->>'address',''));terms:=btrim(coalesce(opts->>'terms',''));fee:=btrim(coalesce(opts->>'fee',''));retention:=btrim(coalesce(opts->>'retention',''));recipients:=btrim(coalesce(opts->>'recipients',''));public_channels:=btrim(coalesce(opts->>'public_channels',''));guardian_expected:=btrim(coalesce(opts->>'guardian_expected',''));
 if length(title) not between 3 and 100 or length(controller) not between 2 and 180 or length(contact) not between 3 and 200 or length(address)>240 or length(terms) not between 2 and 2200 or length(fee)>350 or length(retention) not between 5 and 500 or length(recipients) not between 5 and 500 or length(public_channels)>350 or length(guardian_expected)>160 then raise exception 'ENROLLMENT_SHEET_INVALID';end if;
 if s.fecha_nacimiento>(current_date-interval '18 years')::date and length(guardian_expected)<3 then raise exception 'ENROLLMENT_SHEET_GUARDIAN_REQUIRED';end if;
 select * into t from public.tarifas where club_id=c and id=s.tarifa_id;
 select coalesce(string_agg(x.entry,'; ' order by x.entry),'') into activities from (select distinct concat_ws(' / ',d.nombre,g.nombre) entry from public.socio_disciplinas sd join public.disciplinas d on d.club_id=sd.club_id and d.id=sd.disciplina_id left join public.grupos g on g.club_id=sd.club_id and g.id=sd.grupo_id where sd.club_id=c and sd.socio_id=m and sd.activa limit 40) x;
 return jsonb_build_object('version','ES-20235.1','title',title,'club_name',cl.nombre,'club_logo',cl.logo_url,'club_cif',cl.cif,
 'controller',controller,'contact',contact,'address',address,'terms',terms,'fee_note',fee,'retention',retention,'recipients',recipients,'public_channels',public_channels,
 'member_name',concat_ws(' ',s.nombre,s.apellidos),'dob',s.fecha_nacimiento,'enrolled_on',s.fecha_alta,'phone',s.telefono,'email',s.email,
 'guardian_name',case when s.fecha_nacimiento>(current_date-interval '18 years')::date then guardian_expected else null end,'emergency_name',s.contacto_emergencia,'emergency_phone',s.telefono_emergencia,
 'minor',s.fecha_nacimiento>(current_date-interval '18 years')::date,'activities',activities,'tariff_name',t.nombre,'tariff_amount',t.importe,'tariff_period',t.periodicidad,'entry_fee',t.matricula,
 'purpose','Gestionar la solicitud, matrícula y relación con el club, actividades, contacto, pagos y obligaciones asociadas.',
 'basis','Ejecución de la relación solicitada y obligaciones legales aplicables; los usos opcionales de imagen se basan en consentimiento separado.',
 'rights','Puedes solicitar acceso, rectificación, supresión, limitación, oposición y portabilidad cuando procedan; retirar el consentimiento de imagen sin afectar a la licitud anterior. Contacta con el responsable indicado. Puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).',
 'private_image_notice','Fotografía para identificación interna y carnet privado del club; no implica publicación.',
 'public_image_notice','Fotografías o vídeos de actividades en web y redes públicas oficiales que el club identifique en sus condiciones; accesibles a terceros, potencialmente descargables. No implica publicación automática ni perfil público. Puedes negarte sin impedir la inscripción.',
 'signature_notice','Firma electrónica simple manuscrita, realizada por el firmante. No es una firma cualificada ni acredita identidad de forma independiente. El club declara haber comprobado presencialmente la identidad y, si procede, la representación; conserva la evidencia.');
end$$;
create function kx_enrollment_sheet_private.projection(r kx_enrollment_sheet_private.records, full_record boolean) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',case when r.state='pending' and r.expires_at<=now() then 'expired' else r.state end,'prepared_at',r.prepared_at,'expires_at',r.expires_at,'signed_at',r.signed_at,'title',r.snapshot->>'title','version',r.snapshot->>'version','member_name',r.snapshot->>'member_name','pdf_hash',r.pdf_hash,'pdf_archived_at',r.pdf_archived_at)
 || case when full_record then jsonb_build_object('snapshot',r.snapshot,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'evidence_hash',r.evidence_hash) else '{}'::jsonb end
$$;
create function public.app_kx_enrollment_sheet_prepare_20235(p_club uuid,p_member uuid,p_id uuid,p_token_hash text,p_settings jsonb,p_identity_checked boolean,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; h text;r kx_enrollment_sheet_private.records;
begin
 if not kx_event_publication_private.session_live() or not kx_enrollment_sheet_private.manager(p_club,auth.uid()) or p_id is null or p_token_hash is null or p_token_hash!~'^[a-f0-9]{64}$' or p_identity_checked is not true or p_confirm is not true then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 perform 1 from public.socios where club_id=p_club and id=p_member and estado in('activo','prealta') for update;
 if not found then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 s:=kx_enrollment_sheet_private.snapshot(p_club,p_member,p_settings);h:=kx_enrollment_sheet_private.hash(s);
 select * into r from kx_enrollment_sheet_private.records where id=p_id;
 if found then
  if r.club_id<>p_club or r.socio_id<>p_member or r.prepared_by<>auth.uid() or r.token_hash is distinct from p_token_hash or r.snapshot_hash<>h or r.state<>'pending' or r.expires_at<=now() then raise exception 'ENROLLMENT_SHEET_CONFLICT';end if;
  return kx_enrollment_sheet_private.projection(r,true);
 end if;
 if (select count(*) from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and prepared_at>now()-interval '1 day')>=10 then raise exception 'ENROLLMENT_SHEET_LIMIT';end if;
 update kx_enrollment_sheet_private.records set state='cancelled',token_hash=null where club_id=p_club and socio_id=p_member and state='pending';
 insert into kx_enrollment_sheet_private.records(id,club_id,socio_id,prepared_by,snapshot,snapshot_hash,token_hash) values(p_id,p_club,p_member,auth.uid(),s,h,p_token_hash) returning * into r;
 return kx_enrollment_sheet_private.projection(r,true);
end$$;
create function public.app_kx_enrollment_sheet_list_20235(p_club uuid,p_member uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_event_publication_private.session_live() or not kx_enrollment_sheet_private.manager(p_club,auth.uid()) or (p_member is not null and not exists(select 1 from public.socios where club_id=p_club and id=p_member)) then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(kx_enrollment_sheet_private.projection(r,false)||jsonb_build_object('member_id',r.socio_id) order by r.prepared_at desc),'[]') from (select * from kx_enrollment_sheet_private.records where club_id=p_club and (socio_id=p_member or (p_member is null and state='signed')) order by prepared_at desc limit 50) r);
end$$;
create function public.app_kx_enrollment_sheet_get_20235(p_club uuid,p_member uuid,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r kx_enrollment_sheet_private.records;
begin
 if not kx_event_publication_private.session_live() or not kx_enrollment_sheet_private.manager(p_club,auth.uid()) then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 select * into r from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and id=p_id;
 if not found then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 return kx_enrollment_sheet_private.projection(r,true);
end$$;
create function public.app_kx_enrollment_sheet_cancel_20235(p_club uuid,p_member uuid,p_id uuid,p_confirm boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not kx_event_publication_private.session_live() or not kx_enrollment_sheet_private.manager(p_club,auth.uid()) or p_confirm is not true then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 update kx_enrollment_sheet_private.records set state='cancelled',token_hash=null where club_id=p_club and socio_id=p_member and id=p_id and state='pending';
 return found;
end$$;
create function kx_enrollment_sheet_private.guest_record(p_token text) returns kx_enrollment_sheet_private.records language plpgsql stable set search_path='' as $$
declare r kx_enrollment_sheet_private.records;
begin
 if p_token is null or p_token!~'^[a-f0-9]{64}$' then raise exception 'ENROLLMENT_SHEET_UNAVAILABLE' using errcode='42501';end if;
 select x.* into r from kx_enrollment_sheet_private.records x join public.socios s on s.club_id=x.club_id and s.id=x.socio_id and s.estado in('activo','prealta') where x.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and x.state='pending' and x.expires_at>now() and kx_enrollment_sheet_private.manager(x.club_id,x.prepared_by) and kx_fed_event_transfer_private.active_account(x.prepared_by) and s.fecha_nacimiento::text=x.snapshot->>'dob' and concat_ws(' ',s.nombre,s.apellidos)=x.snapshot->>'member_name';
 if not found then raise exception 'ENROLLMENT_SHEET_UNAVAILABLE' using errcode='42501';end if;
 return r;
end$$;
create function public.app_kx_enrollment_sheet_guest_20235(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r kx_enrollment_sheet_private.records;
begin
 if auth.uid() is not null then raise exception 'ENROLLMENT_SHEET_UNAVAILABLE' using errcode='42501';end if;
 r:=kx_enrollment_sheet_private.guest_record(p_token);
 return kx_enrollment_sheet_private.projection(r,true);
end$$;
create function public.app_kx_enrollment_sheet_sign_20235(p_token text,p_snapshot_hash text,p_signer_name text,p_relationship text,p_terms_accepted boolean,p_privacy_read boolean,p_internal_image boolean,p_public_image boolean,p_signature jsonb,p_personal_signature boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare r kx_enrollment_sheet_private.records; v jsonb; ts timestamptz:=now(); proof text; nm text:=btrim(coalesce(p_signer_name,''));rel text:=btrim(coalesce(p_relationship,'')); s public.socios;
begin
 if auth.uid() is not null then raise exception 'ENROLLMENT_SHEET_UNAVAILABLE' using errcode='42501';end if;
 r:=kx_enrollment_sheet_private.guest_record(p_token);
 select * into s from public.socios where id=r.socio_id and club_id=r.club_id and estado in('activo','prealta') for update;
 if not found then raise exception 'ENROLLMENT_SHEET_UNAVAILABLE' using errcode='42501';end if;
 select * into r from kx_enrollment_sheet_private.records where id=r.id and state='pending' and expires_at>now() and token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') for update;
 if not found or not kx_enrollment_sheet_private.manager(r.club_id,r.prepared_by) or not kx_fed_event_transfer_private.active_account(r.prepared_by) then raise exception 'ENROLLMENT_SHEET_UNAVAILABLE' using errcode='42501';end if;
 if r.snapshot_hash is distinct from p_snapshot_hash or p_terms_accepted is not true or p_privacy_read is not true or p_personal_signature is not true or p_internal_image is null or p_public_image is null or length(nm) not between 3 and 160 or not kx_enrollment_sheet_private.valid_strokes(p_signature) then raise exception 'ENROLLMENT_SHEET_INVALID';end if;
 -- Do not sign a stale record after the member identity changed. A new prepared form is required.
 if s.fecha_nacimiento::text is distinct from r.snapshot->>'dob' or concat_ws(' ',s.nombre,s.apellidos) is distinct from r.snapshot->>'member_name' then raise exception 'ENROLLMENT_SHEET_CONFLICT';end if;
 if p_public_image and length(coalesce(r.snapshot->>'public_channels',''))<3 then raise exception 'ENROLLMENT_SHEET_IMAGE_CHANNELS_REQUIRED';end if;
 if (r.snapshot->>'minor')::boolean then
  if rel not in ('madre','padre','tutor_legal') or lower(regexp_replace(nm,'[[:space:]]+',' ','g'))<>lower(regexp_replace(r.snapshot->>'guardian_name','[[:space:]]+',' ','g')) then raise exception 'ENROLLMENT_SHEET_GUARDIAN_REQUIRED';end if;
 else
  if rel<>'titular' or lower(regexp_replace(nm,'[[:space:]]+',' ','g'))<>lower(regexp_replace(r.snapshot->>'member_name','[[:space:]]+',' ','g')) then raise exception 'ENROLLMENT_SHEET_SIGNER_MISMATCH';end if;
 end if;
 v:=jsonb_build_object('name',nm,'relationship',rel,'terms_accepted',true,'privacy_read',true,'internal_image',p_internal_image,'public_image',p_public_image,'personal_signature',true,'method','in_person_handover_simple','identity_check','declared_by_club');
 proof:=kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',v,'strokes',p_signature,'signed_at',ts));
 update kx_enrollment_sheet_private.records set state='signed',token_hash=null,signer=v,strokes=p_signature,signed_at=ts,evidence_hash=proof where id=r.id returning * into r;
 return kx_enrollment_sheet_private.projection(r,true);
end$$;
create function public.app_kx_enrollment_sheet_archive_pdf_20235(p_club uuid,p_member uuid,p_id uuid,p_evidence_hash text,p_pdf_base64 text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare r kx_enrollment_sheet_private.records;b bytea;h text; marker bytea;
begin
 if not kx_event_publication_private.session_live() or not kx_enrollment_sheet_private.manager(p_club,auth.uid()) or p_confirm is not true then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 select * into r from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and id=p_id and state='signed' for update;
 if not found or p_evidence_hash is distinct from r.evidence_hash then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 if r.pdf_hash is not null then return jsonb_build_object('id',r.id,'pdf_hash',r.pdf_hash,'pdf_archived_at',r.pdf_archived_at,'created',false);end if;
 if p_pdf_base64 is null or length(p_pdf_base64)>2000000 or p_pdf_base64!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'ENROLLMENT_SHEET_PDF_INVALID';end if;
 b:=decode(p_pdf_base64,'base64');
 marker:=convert_to(E'\n%KOMBAX-EVIDENCE:'||r.evidence_hash||E'\n','UTF8');
 if octet_length(b) not between 100 and 1500000 or substring(b from 1 for 5)<>convert_to('%PDF-','UTF8') or substring(b from greatest(1,octet_length(b)-octet_length(marker)+1))<>marker then raise exception 'ENROLLMENT_SHEET_PDF_INVALID';end if;
 h:=encode(sha256(b),'hex');
 update kx_enrollment_sheet_private.records set pdf_bytes=b,pdf_hash=h,pdf_archived_at=now() where id=r.id returning * into r;
 return jsonb_build_object('id',r.id,'pdf_hash',r.pdf_hash,'pdf_archived_at',r.pdf_archived_at,'created',true);
end$$;
create function public.app_kx_enrollment_sheet_pdf_20235(p_club uuid,p_member uuid,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r kx_enrollment_sheet_private.records;
begin
 if not kx_event_publication_private.session_live() or not kx_enrollment_sheet_private.manager(p_club,auth.uid()) then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 select * into r from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and id=p_id and state='signed' and pdf_bytes is not null;
 if not found then raise exception 'ENROLLMENT_SHEET_NOT_ARCHIVED';end if;
 return jsonb_build_object('id',r.id,'pdf_hash',r.pdf_hash,'pdf_base64',replace(encode(r.pdf_bytes,'base64'),E'\n',''));
end$$;
-- Preserve the new signed history on ordinary club hard-delete. The existing
-- privileged Owner (MFA) or backend lifecycle/deletion-rights process can still
-- carry out a deliberate permanent erasure, including the cascading record.
create function kx_enrollment_sheet_private.protect_member_history() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and kx_enrollment_sheet_private.manager(old.club_id,auth.uid())
 and not kx_event_publication_private.owner_live()
 and exists(select 1 from kx_enrollment_sheet_private.records where club_id=old.club_id and socio_id=old.id and state='signed') then
  raise exception 'ENROLLMENT_SHEET_HISTORY: Dar de baja y conservar la inscripción firmada.' using errcode='23503';
 end if;
 return old;
end$$;
create trigger kx_enrollment_sheet_protect_history before delete on public.socios for each row execute function kx_enrollment_sheet_private.protect_member_history();
revoke all on all functions in schema kx_enrollment_sheet_private from public,anon,authenticated,service_role;
revoke all on function public.app_kx_enrollment_sheet_prepare_20235(uuid,uuid,uuid,text,jsonb,boolean,boolean),public.app_kx_enrollment_sheet_list_20235(uuid,uuid),public.app_kx_enrollment_sheet_get_20235(uuid,uuid,uuid),public.app_kx_enrollment_sheet_cancel_20235(uuid,uuid,uuid,boolean),public.app_kx_enrollment_sheet_guest_20235(text), public.app_kx_enrollment_sheet_sign_20235(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_enrollment_sheet_prepare_20235(uuid,uuid,uuid,text,jsonb,boolean,boolean),public.app_kx_enrollment_sheet_list_20235(uuid,uuid),public.app_kx_enrollment_sheet_get_20235(uuid,uuid,uuid),public.app_kx_enrollment_sheet_cancel_20235(uuid,uuid,uuid,boolean) to authenticated;
revoke all on function public.app_kx_enrollment_sheet_archive_pdf_20235(uuid,uuid,uuid,text,text,boolean),public.app_kx_enrollment_sheet_pdf_20235(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_enrollment_sheet_archive_pdf_20235(uuid,uuid,uuid,text,text,boolean),public.app_kx_enrollment_sheet_pdf_20235(uuid,uuid,uuid) to authenticated;
grant execute on function public.app_kx_enrollment_sheet_guest_20235(text),public.app_kx_enrollment_sheet_sign_20235(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean) to anon;
commit;
