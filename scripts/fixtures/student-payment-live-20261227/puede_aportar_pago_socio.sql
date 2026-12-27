CREATE OR REPLACE FUNCTION public.puede_aportar_pago_socio(p_socio_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select exists (
    select 1 from public.socios s
    where s.id=p_socio_id
      and (
        s.perfil_id=auth.uid()
        or exists (
          select 1 from public.tutores_socios ts
          where ts.club_id=s.club_id and ts.socio_id=s.id and ts.tutor_perfil_id=auth.uid()
        )
      )
  );
$function$
