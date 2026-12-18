-- Staged additive Showcase buyer proof. Does not enable the user-facing capability.
BEGIN;
CREATE SCHEMA kx_showcase_unread_r329;
REVOKE ALL ON SCHEMA kx_showcase_unread_r329 FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE kx_showcase_unread_r329.activation (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled_since timestamptz NOT NULL
);
-- Keep this row absent until an authorized rollout chooses the cutoff.
CREATE TABLE kx_showcase_unread_r329.receipts (
  account_id uuid NOT NULL REFERENCES public.perfiles(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES public.kombax_showcase_inquiry_messages_r58(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (account_id,message_id)
);
ALTER TABLE kx_showcase_unread_r329.activation ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_showcase_unread_r329.receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_showcase_unread_r329 FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.app_kx_showcase_buyer_unread_r329()
RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_uid uuid:=auth.uid(); v_since timestamptz;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  SELECT enabled_since INTO v_since FROM kx_showcase_unread_r329.activation WHERE singleton;
  IF v_since IS NULL THEN RETURN NULL; END IF;
  RETURN (
    SELECT count(*) FROM public.kombax_showcase_inquiries_r58 i
    JOIN public.kombax_showcase_elementos e ON e.id=i.elemento_id
    JOIN public.kombax_showcase_marcas b ON b.id=i.marca_id
    JOIN public.kombax_showcase_inquiry_messages_r58 m ON m.inquiry_id=i.id
    JOIN public.perfiles author ON author.id=m.autor_perfil_id
    WHERE i.account_id=v_uid AND m.autor_perfil_id<>v_uid AND m.creado_en>=v_since
      AND NOT EXISTS (SELECT 1 FROM kx_showcase_unread_r329.receipts r
                      WHERE r.account_id=v_uid AND r.message_id=m.id)
  );
END $$;

CREATE FUNCTION public.app_kx_showcase_buyer_mark_read_r329(p_inquiry_id uuid,p_message_ids uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_uid uuid:=auth.uid(); v_since timestamptz; v_inserted integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.kombax_showcase_inquiries_r58 i
                JOIN public.kombax_showcase_elementos e ON e.id=i.elemento_id
                JOIN public.kombax_showcase_marcas b ON b.id=i.marca_id
                WHERE i.id=p_inquiry_id AND i.account_id=v_uid) THEN
    RAISE EXCEPTION 'SHOWCASE_BUYER_REQUIRED' USING ERRCODE='42501';
  END IF;
  SELECT enabled_since INTO v_since FROM kx_showcase_unread_r329.activation WHERE singleton;
  IF v_since IS NULL THEN RETURN NULL; END IF;
  IF p_message_ids IS NULL OR cardinality(p_message_ids) NOT BETWEEN 1 AND 300
    OR EXISTS (SELECT 1 FROM unnest(p_message_ids) as requested(id)
       WHERE NOT EXISTS (SELECT 1 FROM public.kombax_showcase_inquiry_messages_r58 m
                         JOIN public.perfiles author ON author.id=m.autor_perfil_id
                         WHERE m.id=requested.id AND m.inquiry_id=p_inquiry_id)) THEN
     RAISE EXCEPTION 'SHOWCASE_BUYER_READ_BATCH_INVALID' USING ERRCODE='22023';
  END IF;
  INSERT INTO kx_showcase_unread_r329.receipts(account_id,message_id)
  SELECT v_uid,m.id FROM public.kombax_showcase_inquiry_messages_r58 m
  WHERE m.inquiry_id=p_inquiry_id AND m.id=ANY(p_message_ids)
    AND m.autor_perfil_id<>v_uid AND m.creado_en>=v_since
  ON CONFLICT (account_id,message_id) DO NOTHING;
  GET DIAGNOSTICS v_inserted=ROW_COUNT;
  RETURN v_inserted;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_showcase_buyer_unread_r329() FROM PUBLIC, anon, authenticated,service_role;
REVOKE ALL ON FUNCTION public.app_kx_showcase_buyer_mark_read_r329(uuid,uuid[]) FROM PUBLIC, anon, authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_showcase_buyer_unread_r329() TO authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_showcase_buyer_mark_read_r329(uuid,uuid[]) TO authenticated;
COMMIT;
