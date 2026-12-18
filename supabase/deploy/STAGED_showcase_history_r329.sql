BEGIN;
-- Versioned qualified replacement entry point; the old R58 function remains intact.
CREATE FUNCTION public.app_kx_showcase_history_r329(p_inquiry_id uuid,p_limit integer DEFAULT 150)
RETURNS TABLE(id uuid,autor_perfil_id uuid,autor_nombre text,texto text,creado_en timestamptz,propio boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_uid uuid:=auth.uid();
BEGIN
 IF v_uid IS NULL OR NOT EXISTS (
   SELECT 1 FROM public.kombax_showcase_inquiries_r58 i
   WHERE i.id=p_inquiry_id AND (i.account_id=v_uid OR public.app_kombax_showcase_puede_gestionar_v045(i.marca_id))
 ) THEN RAISE EXCEPTION 'SHOWCASE_INQUIRY_FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT recent.id,recent.autor_perfil_id,recent.autor_nombre,recent.texto,recent.creado_en,recent.propio
 FROM (
   SELECT m.id,m.autor_perfil_id,concat_ws(' ',p.nombre,p.apellidos) autor_nombre,
          m.texto,m.creado_en,m.autor_perfil_id=v_uid propio
   FROM public.kombax_showcase_inquiry_messages_r58 m
   JOIN public.perfiles p ON p.id=m.autor_perfil_id
   WHERE m.inquiry_id=p_inquiry_id
   ORDER BY m.creado_en DESC,m.id DESC
   LIMIT least(greatest(coalesce(p_limit,150),1),300)
 ) recent ORDER BY recent.creado_en,recent.id;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_showcase_history_r329(uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_showcase_history_r329(uuid,integer) TO authenticated;

COMMIT;
