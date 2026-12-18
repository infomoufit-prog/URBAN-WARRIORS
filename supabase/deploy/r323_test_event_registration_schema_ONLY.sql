-- Only for an empty TEST schema; production already has the canonical table. No baseline rows or capability changes.
create table if not exists public.kombax_evento_participantes_publicos(
 id uuid primary key default gen_random_uuid(),
 evento_id uuid not null references public.kombax_eventos_publicos(id) on delete cascade,
 origen text not null default 'externa' check(origen in ('kombax','externa')),
 competidor_social_profile_id uuid references public.kombax_social_perfiles(id) on delete restrict,
 presentado_por_social_profile_id uuid references public.kombax_social_perfiles(id) on delete restrict,
 club_social_profile_id uuid references public.kombax_social_perfiles(id) on delete restrict,
 nombre_publico text not null check(char_length(btrim(nombre_publico)) between 2 and 180),
 foto_url_externa text,
 club_nombre text not null default '' check(char_length(club_nombre)<=180),
 disciplina text not null default '' check(char_length(disciplina)<=120),
 categoria text not null default '' check(char_length(categoria)<=120),
 peso numeric(6,2) check(peso is null or (peso>0 and peso<500)),
 estado_inscripcion text not null default 'pendiente' check(estado_inscripcion in ('pendiente','aceptada','rechazada','retirada')),
 visible_publico boolean not null default true,
 notas_publicas text not null default '' check(char_length(notas_publicas)<=500),
 creado_por uuid not null references public.perfiles(id) on delete restrict default auth.uid(),
 creado_en timestamptz not null default now(),
 actualizado_en timestamptz not null default now(),
 constraint kombax_evento_participante_origen_ck check(
   (origen='kombax' and competidor_social_profile_id is not null and foto_url_externa is null)
   or (origen='externa' and competidor_social_profile_id is null)
 ),
 constraint kombax_evento_participante_foto_ck check(foto_url_externa is null or foto_url_externa ~* '^https://[^[:space:]]+$')
);
create unique index if not exists uq_kombax_evento_participante_kombax_v161
 on public.kombax_evento_participantes_publicos(evento_id,competidor_social_profile_id)
 where competidor_social_profile_id is not null and estado_inscripcion<>'retirada';
create index if not exists idx_kombax_evento_participantes_public_v161
 on public.kombax_evento_participantes_publicos(evento_id,estado_inscripcion,visible_publico,creado_en,id);
create index if not exists idx_kombax_evento_participantes_presenter_v161
 on public.kombax_evento_participantes_publicos(presentado_por_social_profile_id,estado_inscripcion,creado_en desc);
alter table public.kombax_evento_participantes_publicos enable row level security;
revoke all on public.kombax_evento_participantes_publicos from public,anon,authenticated;
