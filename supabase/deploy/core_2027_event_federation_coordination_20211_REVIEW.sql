-- REVIEW after 20210 transfer/legacy and event-model settings overlay.
-- New institutional invitations only; no fees, ticketing, real verification,
-- medical documents or official publication evidence synthesized.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_event_fed_coord_private;
REVOKE ALL ON SCHEMA kx_event_fed_coord_private FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS kx_event_fed_coord_private.config(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false
);
INSERT INTO kx_event_fed_coord_private.config(singleton,enabled) VALUES(true,false) ON CONFLICT(singleton) DO NOTHING;
CREATE TABLE IF NOT EXISTS kx_event_fed_coord_private.invitations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL REFERENCES public.kombax_eventos_publicos(id) ON DELETE RESTRICT,
 organizer_type text NOT NULL CHECK(organizer_type IN('club','perfil_directo')),organizer_id uuid NOT NULL,
 model_revision integer NOT NULL CHECK(model_revision>0),event_version text NOT NULL,kind text NOT NULL CHECK(kind IN('aval','club_participation')),
 target_id uuid NOT NULL,target_social_id uuid NOT NULL,entity_id uuid UNIQUE,
 capacity integer CHECK(capacity BETWEEN 1 AND 1000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','accepted','rejected','withdrawn','cancelled')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),decided_by uuid,
 CHECK((kind='aval' AND capacity IS NULL) OR (kind='club_participation' AND capacity IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS kx_fed_coord_one_live_aval ON kx_event_fed_coord_private.invitations(event_id) WHERE kind='aval' AND status IN('pending','accepted');
CREATE UNIQUE INDEX IF NOT EXISTS kx_fed_coord_one_live_club ON kx_event_fed_coord_private.invitations(event_id,target_id) WHERE kind='club_participation' AND status IN('pending','accepted');
CREATE INDEX IF NOT EXISTS kx_fed_coord_invite_target ON kx_event_fed_coord_private.invitations(target_id,kind,event_id);
CREATE TABLE IF NOT EXISTS kx_event_fed_coord_private.requests(
 request_id uuid PRIMARY KEY, actor uuid NOT NULL, event_id uuid NOT NULL,subject_type text NOT NULL,subject_id uuid NOT NULL,
 operation text NOT NULL,digest text NOT NULL,model_revision integer NOT NULL,invitation_id uuid REFERENCES kx_event_fed_coord_private.invitations(id),result_revision integer,created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((invitation_id IS NULL)=(result_revision IS NULL))
);
ALTER TABLE kx_event_fed_coord_private.config ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_fed_coord_private.invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_event_fed_coord_private.requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_event_fed_coord_private FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.club_staff(p_club uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT kx_fed_event_transfer_private.active_account(p_actor)
 AND EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=p_club AND c.activo)
 AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=p_actor AND m.activo AND (m.rol::text IN('direccion','secretaria') OR coalesce(m.coordinacion,false)))
$s$;
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.direct_owner(p_profile uuid,p_actor uuid,p_only_federation boolean DEFAULT false) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT kx_fed_event_transfer_private.active_account(p_actor) AND EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_profile AND d.perfil_id=p_actor AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN('verified','limited') AND (NOT p_only_federation OR d.tipo='federacion'))
$s$;
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.organizer(p_event uuid,p_type text,p_subject uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT EXISTS(SELECT 1 FROM public.kombax_eventos_publicos e WHERE e.id=p_event AND e.creador_tipo=p_type AND (CASE WHEN p_type='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END)=p_subject)
 AND CASE WHEN p_type='club' THEN kx_event_fed_coord_private.club_staff(p_subject,auth.uid()) ELSE kx_event_fed_coord_private.direct_owner(p_subject,auth.uid(),false) END
 AND coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(p_type,p_subject),false) AND coalesce(public.app_kombax_evento_puede_gestionar_v160(p_event),false)
$s$;
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.target_actor(p_kind text,p_target uuid,p_type text,p_subject uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT p_target=p_subject AND CASE WHEN p_kind='aval' THEN p_type='perfil_directo' AND kx_event_fed_coord_private.direct_owner(p_target,auth.uid(),true)
 WHEN p_kind='club_participation' THEN p_type='club' AND kx_event_fed_coord_private.club_staff(p_target,auth.uid()) ELSE false END
$s$;
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.event_version(e public.kombax_eventos_publicos) RETURNS text LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT encode(sha256(convert_to((SELECT jsonb_object_agg(k,to_jsonb(e)->k) FROM unnest(ARRAY['nombre','tipo','fecha_inicio','fecha_fin','lugar','lugar_nombre','municipio','timezone','localidad','ciudad','provincia','pais','direccion','ubicacion','descripcion','creador_tipo','creador_club_id','creador_perfil_directo_id','disciplina','disciplinas','modalidades','reglamento','organizador','requisitos']) k)::text,'UTF8')),'hex')
$s$;
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.invitation_current(i kx_event_fed_coord_private.invitations) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $s$
 SELECT EXISTS(SELECT 1 FROM kx_event_model_private.settings m JOIN public.kombax_eventos_publicos e ON e.id=m.event_id
  WHERE m.event_id=i.event_id AND m.organizer_type=i.organizer_type AND m.organizer_id=i.organizer_id AND m.revision=i.model_revision AND e.creador_tipo=i.organizer_type AND
  (CASE WHEN i.organizer_type='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END)=i.organizer_id
  AND i.event_version=kx_event_fed_coord_private.event_version(e) AND e.estado NOT IN('cancelado','finalizado') AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions a WHERE a.event_id=e.id))
 AND EXISTS(SELECT 1 FROM public.kombax_social_perfiles sp WHERE sp.id=i.target_social_id AND sp.visible AND sp.estado='activo' AND
  ((i.kind='aval' AND sp.sujeto_tipo='perfil_directo' AND sp.perfil_directo_id=i.target_id)
  OR (i.kind='club_participation' AND sp.sujeto_tipo='club' AND sp.club_id=i.target_id)))
 AND (CASE WHEN i.kind='aval' THEN EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=i.target_id AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND (i.status<>'accepted' OR kx_event_fed_coord_private.direct_owner(d.id,i.decided_by,true)))
 ELSE EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=i.target_id AND c.activo) AND (i.status<>'accepted' OR kx_event_fed_coord_private.club_staff(i.target_id,i.decided_by)) END)
$s$;

-- No auto-accepting endorsement via the legacy entity.add/respond route.
-- Historic accepted rows which have no explicit record are not retroactively
-- upgraded. New/changed accepted avals must have a current institutional consent.
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.guard_aval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
BEGIN
 IF NEW.rol='avala' AND NEW.estado='aceptada' THEN
  IF TG_OP='UPDATE' AND OLD.rol=NEW.rol AND OLD.estado=NEW.estado AND OLD.evento_id=NEW.evento_id AND OLD.origen=NEW.origen AND OLD.social_profile_id IS NOT DISTINCT FROM NEW.social_profile_id AND OLD.puede_gestionar=NEW.puede_gestionar THEN RETURN NEW;END IF;
  IF NEW.origen<>'kombax' OR NEW.puede_gestionar OR NOT EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations i WHERE i.entity_id=NEW.id AND i.event_id=NEW.evento_id AND i.kind='aval' AND i.target_social_id=NEW.social_profile_id AND i.status='accepted' AND kx_event_fed_coord_private.invitation_current(i)) THEN RAISE EXCEPTION 'KX_EVENT_AVAL_CONSENT_REQUIRED' USING ERRCODE='42501';END IF;
 END IF;
 RETURN NEW;
END $s$;
DROP TRIGGER IF EXISTS kx_event_fed_coord_guard_aval ON public.kombax_evento_entidades;
CREATE TRIGGER kx_event_fed_coord_guard_aval BEFORE INSERT OR UPDATE ON public.kombax_evento_entidades FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.guard_aval();
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.entity_revoked() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE eid uuid:=OLD.id;
BEGIN
 IF TG_OP='DELETE' THEN
   UPDATE kx_event_fed_coord_private.invitations SET status='cancelled',revision=revision+1,updated_at=now() WHERE entity_id=eid AND status IN('pending','accepted');RETURN OLD;
 END IF;
 IF NEW.estado IN('retirada','rechazada') AND OLD.estado IS DISTINCT FROM NEW.estado THEN
   UPDATE kx_event_fed_coord_private.invitations SET status='cancelled',revision=revision+1,updated_at=now() WHERE entity_id=eid AND status IN('pending','accepted');
 END IF;
 RETURN NEW;
END $s$;
DROP TRIGGER IF EXISTS kx_event_fed_coord_entity_revoked ON public.kombax_evento_entidades;
CREATE TRIGGER kx_event_fed_coord_entity_revoked AFTER UPDATE OR DELETE ON public.kombax_evento_entidades FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.entity_revoked();
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.invalidate_aval() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
BEGIN
 IF TG_TABLE_NAME='settings' THEN
  IF TG_OP='UPDATE' AND NEW.revision IS NOT DISTINCT FROM OLD.revision AND NEW.event_class=OLD.event_class AND NEW.audience=OLD.audience AND NEW.organizer_type=OLD.organizer_type AND NEW.organizer_id=OLD.organizer_id THEN RETURN NEW;END IF;
  WITH changed AS(UPDATE kx_event_fed_coord_private.invitations i SET status='cancelled',revision=revision+1,updated_at=now() WHERE i.event_id=OLD.event_id AND i.status IN('pending','accepted') RETURNING i.entity_id)
  UPDATE public.kombax_evento_entidades ee SET estado='retirada',actualizado_en=now() WHERE ee.id IN(SELECT entity_id FROM changed);
 ELSIF TG_TABLE_NAME='kombax_eventos_publicos' THEN
  IF TG_OP='UPDATE' AND kx_event_fed_coord_private.event_version(NEW)=kx_event_fed_coord_private.event_version(OLD) THEN RETURN NEW;END IF;
  WITH changed AS(UPDATE kx_event_fed_coord_private.invitations i SET status='cancelled',revision=revision+1,updated_at=now() WHERE i.event_id=OLD.id AND i.status IN('pending','accepted') RETURNING i.entity_id)
  UPDATE public.kombax_evento_entidades ee SET estado='retirada',actualizado_en=now() WHERE ee.id IN(SELECT entity_id FROM changed);
 ELSIF TG_TABLE_NAME='perfiles_kombax_directos' THEN
  IF TG_OP='UPDATE' AND NEW.estado=OLD.estado AND NEW.verificacion_estado=OLD.verificacion_estado AND NEW.moderacion_estado=OLD.moderacion_estado AND NEW.perfil_id=OLD.perfil_id AND NEW.workflow_estado=OLD.workflow_estado THEN RETURN NEW;END IF;
  WITH changed AS(UPDATE kx_event_fed_coord_private.invitations i SET status='withdrawn',revision=revision+1,updated_at=now() WHERE i.kind='aval' AND i.target_id=OLD.id AND i.status IN('pending','accepted') RETURNING i.entity_id)
  UPDATE public.kombax_evento_entidades ee SET estado='retirada',actualizado_en=now() WHERE ee.id IN(SELECT entity_id FROM changed);
 ELSE
  IF TG_OP='UPDATE' AND NEW.estado=OLD.estado AND NEW.visible=OLD.visible AND NEW.sujeto_tipo=OLD.sujeto_tipo AND NEW.perfil_directo_id IS NOT DISTINCT FROM OLD.perfil_directo_id THEN RETURN NEW;END IF;
  WITH changed AS(UPDATE kx_event_fed_coord_private.invitations i SET status='withdrawn',revision=revision+1,updated_at=now() WHERE i.kind='aval' AND i.target_social_id=OLD.id AND i.status IN('pending','accepted') RETURNING i.entity_id)
  UPDATE public.kombax_evento_entidades ee SET estado='retirada',actualizado_en=now() WHERE ee.id IN(SELECT entity_id FROM changed);
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $s$;
DROP TRIGGER IF EXISTS kx_event_fed_coord_model_changed ON kx_event_model_private.settings;
CREATE TRIGGER kx_event_fed_coord_model_changed AFTER UPDATE OR DELETE ON kx_event_model_private.settings FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.invalidate_aval();
DROP TRIGGER IF EXISTS kx_event_fed_coord_event_changed ON public.kombax_eventos_publicos;
CREATE TRIGGER kx_event_fed_coord_event_changed AFTER UPDATE ON public.kombax_eventos_publicos FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.invalidate_aval();
DROP TRIGGER IF EXISTS kx_event_fed_coord_profile_changed ON public.perfiles_kombax_directos;
CREATE TRIGGER kx_event_fed_coord_profile_changed AFTER UPDATE OF estado,verificacion_estado,moderacion_estado,perfil_id,workflow_estado OR DELETE ON public.perfiles_kombax_directos FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.invalidate_aval();
DROP TRIGGER IF EXISTS kx_event_fed_coord_social_changed ON public.kombax_social_perfiles;
CREATE TRIGGER kx_event_fed_coord_social_changed AFTER UPDATE OF estado,visible,sujeto_tipo,perfil_directo_id OR DELETE ON public.kombax_social_perfiles FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.invalidate_aval();

-- Current project has no validated registry of assigned officials/insurance
-- evidence or official federative publication approval. No checkbox or DEMO
-- will convert that missing evidence into a real official publication.
-- Do not change historic visibility or terminal cancellation/finish operations.
CREATE OR REPLACE FUNCTION kx_event_fed_coord_private.guard_publication() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE m kx_event_model_private.settings%ROWTYPE;new_publication boolean;
BEGIN
 IF NEW.estado='borrador' THEN RETURN NEW;END IF;
 IF TG_OP='UPDATE' AND NEW.estado IN('cancelado','finalizado') AND NEW.visibilidad IS NOT DISTINCT FROM OLD.visibilidad AND NEW.publicado_en IS NOT DISTINCT FROM OLD.publicado_en AND (NEW.estado='cancelado' OR OLD.estado NOT IN('borrador','cancelado')) THEN RETURN NEW;END IF;
 SELECT * INTO m FROM kx_event_model_private.settings WHERE event_id=NEW.id;
 IF TG_OP='INSERT' THEN new_publication:=true;
 ELSE new_publication:=OLD.estado='borrador' OR NEW.tipo IS DISTINCT FROM OLD.tipo OR NEW.publicado_en IS DISTINCT FROM OLD.publicado_en OR NEW.visibilidad IS DISTINCT FROM OLD.visibilidad;END IF;
 IF m.event_id IS NOT NULL AND (
   public.app_kombax_event_visibility_mode_v236(NEW.id) IS DISTINCT FROM m.audience
   OR (m.audience='public' AND NEW.visibilidad<>'publico')
   OR (m.audience='selected_clubs' AND (NEW.visibilidad<>'invitacion' OR NOT EXISTS(SELECT 1 FROM public.kombax_event_visibility_clubs_v236 vc JOIN public.clubes c ON c.id=vc.club_id AND c.activo WHERE vc.event_id=NEW.id)))
 ) THEN RAISE EXCEPTION 'KX_EVENT_MODEL_AUDIENCE_REQUIRED' USING ERRCODE='42501';END IF;
 IF m.event_class='federated' OR (new_publication AND NEW.tipo='federativo') THEN
   IF m.event_id IS NULL OR m.organizer_type IS DISTINCT FROM NEW.creador_tipo OR m.organizer_id IS DISTINCT FROM (CASE WHEN NEW.creador_tipo='club' THEN NEW.creador_club_id ELSE NEW.creador_perfil_directo_id END) THEN RAISE EXCEPTION 'KX_EVENT_FED_MODEL_REQUIRED' USING ERRCODE='42501';END IF;
   IF public.app_kombax_event_visibility_mode_v236(NEW.id) IS DISTINCT FROM m.audience THEN RAISE EXCEPTION 'KX_EVENT_FED_AUDIENCE_REQUIRED' USING ERRCODE='42501';END IF;
   IF NOT (NEW.creador_tipo='perfil_directo' AND kx_fed_event_transfer_private.organizer_eligible(NEW.creador_perfil_directo_id)) AND NOT EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations i WHERE i.event_id=NEW.id AND i.kind='aval' AND i.status='accepted' AND kx_event_fed_coord_private.invitation_current(i)) THEN RAISE EXCEPTION 'KX_EVENT_FED_AVAL_REQUIRED' USING ERRCODE='42501';END IF;
   RAISE EXCEPTION 'KX_EVENT_FED_OFFICIAL_EVIDENCE_REQUIRED' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $s$;
DROP TRIGGER IF EXISTS kx_event_fed_coord_publication ON public.kombax_eventos_publicos;
CREATE TRIGGER kx_event_fed_coord_publication BEFORE INSERT OR UPDATE OF estado,tipo,publicado_en,visibilidad ON public.kombax_eventos_publicos FOR EACH ROW EXECUTE FUNCTION kx_event_fed_coord_private.guard_publication();

CREATE OR REPLACE FUNCTION public.app_kx_event_federation_coord_v1(p_event_id uuid,p_subject_type text,p_subject_id uuid,p_action text DEFAULT 'state',p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $s$
DECLARE u uuid:=auth.uid();e public.kombax_eventos_publicos%ROWTYPE;m kx_event_model_private.settings%ROWTYPE;
 i kx_event_fed_coord_private.invitations%ROWTYPE;k kx_event_fed_coord_private.requests%ROWTYPE;
 enabled boolean:=false;organizer boolean:=false;recipient boolean:=false;actor_ok boolean:=false;manageable boolean:=false;
 target_social uuid;target uuid;v_kind text;v_capacity integer;v_request uuid;v_invite uuid;v_rev integer;v_digest text;v_model_rev integer;
 items jsonb:='[]';receipt jsonb;blockers jsonb;lim integer;off integer;ct integer;success_status text;
BEGIN
 IF p_subject_type IS NULL OR p_subject_type NOT IN('club','perfil_directo') OR p_subject_id IS NULL OR p_action IS NULL OR p_action NOT IN('index','state','request_aval','invite_club','accept','reject','withdraw','cancel') OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR length(p_payload::text)>4000 THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
 actor_ok:=CASE WHEN p_subject_type='club' THEN kx_event_fed_coord_private.club_staff(p_subject_id,u) ELSE kx_event_fed_coord_private.direct_owner(p_subject_id,u,false) END;
 IF NOT actor_ok THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
 SELECT c.enabled INTO enabled FROM kx_event_fed_coord_private.config c WHERE c.singleton FOR SHARE;enabled:=coalesce(enabled,false);
 IF p_action='index' THEN
   IF p_event_id IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('limit','offset')) THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
   lim:=coalesce((p_payload->>'limit')::int,30);off:=coalesce((p_payload->>'offset')::int,0);
   IF lim NOT BETWEEN 1 AND 50 OR off NOT BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
   IF NOT enabled THEN RETURN jsonb_build_object('subject_type',p_subject_type,'subject_id',p_subject_id,'items','[]'::jsonb,'has_more',false);END IF;
   SELECT coalesce(jsonb_agg(z.row ORDER BY z.id),'[]'::jsonb),count(*)::int INTO items,ct FROM (
    SELECT ev.id,jsonb_build_object('event_id',ev.id,'name',ev.nombre,'event_class',mm.event_class,'audience',mm.audience,
    'role',CASE WHEN kx_event_fed_coord_private.organizer(ev.id,p_subject_type,p_subject_id) THEN 'organizer' ELSE 'recipient' END,'status',ev.estado) row
    FROM kx_event_model_private.settings mm JOIN public.kombax_eventos_publicos ev ON ev.id=mm.event_id
    WHERE kx_event_fed_coord_private.organizer(ev.id,p_subject_type,p_subject_id) OR EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations x WHERE x.event_id=ev.id AND kx_event_fed_coord_private.target_actor(x.kind,x.target_id,p_subject_type,p_subject_id) AND x.status IN('pending','accepted'))
    ORDER BY ev.id LIMIT lim+1 OFFSET off
   ) z;
   IF ct>lim THEN items:=items-lim; END IF;
   RETURN jsonb_build_object('subject_type',p_subject_type,'subject_id',p_subject_id,'items',items,'has_more',ct>lim);
 END IF;
 IF p_event_id IS NULL THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
 PERFORM 1 FROM auth.users WHERE id=u FOR SHARE;
 IF p_subject_type='club' THEN PERFORM 1 FROM public.miembros_club x WHERE x.club_id=p_subject_id AND x.perfil_id=u AND x.activo AND (x.rol::text IN('direccion','secretaria') OR coalesce(x.coordinacion,false)) FOR SHARE;
 ELSE PERFORM 1 FROM public.perfiles_kombax_directos x WHERE x.id=p_subject_id AND x.perfil_id=u FOR SHARE;END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
 IF p_action='state' THEN SELECT * INTO e FROM public.kombax_eventos_publicos x WHERE x.id=p_event_id FOR SHARE;
 ELSE SELECT * INTO e FROM public.kombax_eventos_publicos x WHERE x.id=p_event_id FOR UPDATE;END IF;
 SELECT * INTO m FROM kx_event_model_private.settings x WHERE x.event_id=p_event_id FOR SHARE;
 organizer:=kx_event_fed_coord_private.organizer(p_event_id,p_subject_type,p_subject_id);
 recipient:=EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations x WHERE x.event_id=p_event_id AND kx_event_fed_coord_private.target_actor(x.kind,x.target_id,p_subject_type,p_subject_id));
 IF e.id IS NULL OR NOT (organizer OR recipient) THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
 manageable:=enabled AND m.event_id IS NOT NULL AND m.organizer_type=e.creador_tipo AND m.organizer_id=(CASE WHEN e.creador_tipo='club' THEN e.creador_club_id ELSE e.creador_perfil_directo_id END) AND e.estado IN('borrador','publicado','inscripciones_abiertas','proximo') AND NOT EXISTS(SELECT 1 FROM kx_event_lifecycle_private.actions x WHERE x.event_id=e.id);
 IF p_action='state' THEN
  IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
 ELSE
  v_request:=nullif(p_payload->>'request_id','')::uuid;IF v_request IS NULL THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
  IF p_action IN('request_aval','invite_club') THEN
    IF NOT manageable OR NOT organizer OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('request_id','target_id','capacity')) THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
    v_kind:=CASE WHEN p_action='request_aval' THEN 'aval' ELSE 'club_participation' END;target:=nullif(p_payload->>'target_id','')::uuid;
    IF target IS NULL OR (v_kind='aval' AND p_payload ? 'capacity') OR (v_kind='club_participation' AND (p_payload->>'capacity' IS NULL OR (p_payload->>'capacity') !~ '^[0-9]{1,4}$')) THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
    IF v_kind='aval' THEN
      IF e.creador_tipo='perfil_directo' AND e.creador_perfil_directo_id=target THEN RAISE EXCEPTION 'KX_EVENT_COORD_SELF_AVAL' USING ERRCODE='42501';END IF;
      PERFORM 1 FROM public.perfiles_kombax_directos d WHERE d.id=target AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' FOR SHARE;
      IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_COORD_TARGET' USING ERRCODE='42501';END IF;
      SELECT sp.id INTO STRICT target_social FROM public.kombax_social_perfiles sp WHERE sp.sujeto_tipo='perfil_directo' AND sp.perfil_directo_id=target AND sp.visible AND sp.estado='activo' FOR SHARE;
    ELSE
      v_capacity:=(p_payload->>'capacity')::int;IF v_capacity NOT BETWEEN 1 AND 1000 OR (e.creador_tipo='club' AND e.creador_club_id=target) THEN RAISE EXCEPTION 'KX_EVENT_COORD_TARGET' USING ERRCODE='42501';END IF;
      PERFORM 1 FROM public.clubes c WHERE c.id=target AND c.activo FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_COORD_TARGET' USING ERRCODE='42501';END IF;
      SELECT sp.id INTO STRICT target_social FROM public.kombax_social_perfiles sp WHERE sp.sujeto_tipo='club' AND sp.club_id=target AND sp.visible AND sp.estado='activo' FOR SHARE;
    END IF;
    IF target_social IS NULL THEN RAISE EXCEPTION 'KX_EVENT_COORD_TARGET' USING ERRCODE='42501';END IF;v_model_rev:=m.revision;
  ELSE
    IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) x WHERE x NOT IN('request_id','invitation_id','expected_revision')) THEN RAISE EXCEPTION 'KX_EVENT_COORD_INVALID' USING ERRCODE='22023';END IF;
    v_invite:=nullif(p_payload->>'invitation_id','')::uuid;v_rev:=(p_payload->>'expected_revision')::int;
    SELECT * INTO i FROM kx_event_fed_coord_private.invitations x WHERE x.id=v_invite AND x.event_id=e.id FOR UPDATE;
    IF i.id IS NULL OR v_rev IS NULL OR (p_action='cancel' AND NOT organizer) OR (p_action<>'cancel' AND NOT kx_event_fed_coord_private.target_actor(i.kind,i.target_id,p_subject_type,p_subject_id)) THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
    IF p_action='accept' AND (NOT manageable OR NOT kx_event_fed_coord_private.invitation_current(i)) THEN RAISE EXCEPTION 'KX_EVENT_COORD_STALE';END IF;
    v_model_rev:=i.model_revision;
  END IF;
  v_digest:=encode(sha256(convert_to((p_payload-'request_id')::text,'UTF8')),'hex');
  INSERT INTO kx_event_fed_coord_private.requests(request_id,actor,event_id,subject_type,subject_id,operation,digest,model_revision) VALUES(v_request,u,e.id,p_subject_type,p_subject_id,p_action,v_digest,v_model_rev) ON CONFLICT(request_id) DO NOTHING;
  SELECT * INTO k FROM kx_event_fed_coord_private.requests x WHERE x.request_id=v_request FOR UPDATE;
  IF k.actor IS DISTINCT FROM u OR k.event_id IS DISTINCT FROM e.id OR k.subject_type IS DISTINCT FROM p_subject_type OR k.subject_id IS DISTINCT FROM p_subject_id OR k.operation IS DISTINCT FROM p_action OR k.digest IS DISTINCT FROM v_digest OR k.model_revision IS DISTINCT FROM v_model_rev THEN RAISE EXCEPTION 'KX_EVENT_COORD_REQUEST_REUSED' USING ERRCODE='42501';END IF;
  IF k.result_revision IS NULL THEN
    IF NOT (CASE WHEN p_subject_type='club' THEN kx_event_fed_coord_private.club_staff(p_subject_id,u) ELSE kx_event_fed_coord_private.direct_owner(p_subject_id,u,false) END) THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
    IF p_action IN('request_aval','invite_club') THEN
      IF NOT kx_event_fed_coord_private.organizer(e.id,p_subject_type,p_subject_id) THEN RAISE EXCEPTION 'KX_EVENT_COORD_FORBIDDEN' USING ERRCODE='42501';END IF;
      INSERT INTO kx_event_fed_coord_private.invitations(event_id,organizer_type,organizer_id,model_revision,event_version,kind,target_id,target_social_id,capacity,created_by) VALUES(e.id,p_subject_type,p_subject_id,m.revision,kx_event_fed_coord_private.event_version(e),v_kind,target,target_social,v_capacity,u) RETURNING * INTO i;
      IF v_kind='aval' THEN
        INSERT INTO public.kombax_evento_entidades(evento_id,rol,origen,social_profile_id,puede_gestionar,estado,orden,creado_por) VALUES(e.id,'avala','kombax',target_social,false,'pendiente',0,u) RETURNING id INTO v_invite;
        UPDATE kx_event_fed_coord_private.invitations x SET entity_id=v_invite WHERE x.id=i.id RETURNING * INTO i;
      END IF;
    ELSE
      IF i.revision<>v_rev OR (p_action IN('accept','reject') AND i.status<>'pending') OR (p_action='withdraw' AND i.status NOT IN('pending','accepted')) OR (p_action='cancel' AND i.status NOT IN('pending','accepted')) THEN RAISE EXCEPTION 'KX_EVENT_COORD_REVISION';END IF;
      success_status:=CASE p_action WHEN 'accept' THEN 'accepted' WHEN 'reject' THEN 'rejected' WHEN 'withdraw' THEN 'withdrawn' ELSE 'cancelled' END;
      UPDATE kx_event_fed_coord_private.invitations x SET status=success_status,revision=i.revision+1,updated_at=now(),decided_by=u WHERE x.id=i.id RETURNING * INTO i;
      IF i.entity_id IS NOT NULL THEN UPDATE public.kombax_evento_entidades ee SET estado=CASE p_action WHEN 'accept' THEN 'aceptada' WHEN 'reject' THEN 'rechazada' ELSE 'retirada' END,respondido_por=u,respondido_en=now(),actualizado_en=now() WHERE ee.id=i.entity_id AND ee.evento_id=i.event_id;IF NOT FOUND THEN RAISE EXCEPTION 'KX_EVENT_COORD_STALE';END IF;END IF;
    END IF;
    UPDATE kx_event_fed_coord_private.requests x SET invitation_id=i.id,result_revision=i.revision WHERE x.request_id=k.request_id RETURNING * INTO k;
  END IF;
  receipt:=jsonb_build_object('request_id',k.request_id,'invitation_id',k.invitation_id,'operation',k.operation,'revision',k.result_revision);
 END IF;
 IF enabled THEN
  SELECT coalesce(jsonb_agg(z.row ORDER BY z.created_at DESC,z.id),'[]'::jsonb) INTO items FROM (
   SELECT x.id,x.created_at,jsonb_build_object('id',x.id,'kind',x.kind,'target_id',x.target_id,'target_name',coalesce(sp.nombre_publico,''),
   'status',CASE WHEN x.status IN('pending','accepted') AND NOT kx_event_fed_coord_private.invitation_current(x) THEN 'stale' ELSE x.status END,
   'capacity',x.capacity,'responsible_confirmed',x.status='accepted' AND kx_event_fed_coord_private.invitation_current(x),'revision',x.revision,
   'can_accept',manageable AND x.status='pending' AND kx_event_fed_coord_private.target_actor(x.kind,x.target_id,p_subject_type,p_subject_id) AND kx_event_fed_coord_private.invitation_current(x),
   'can_reject',x.status='pending' AND kx_event_fed_coord_private.target_actor(x.kind,x.target_id,p_subject_type,p_subject_id),
   'can_cancel',organizer AND x.status IN('pending','accepted'),
   'can_withdraw',x.status IN('pending','accepted') AND kx_event_fed_coord_private.target_actor(x.kind,x.target_id,p_subject_type,p_subject_id)) row
   FROM kx_event_fed_coord_private.invitations x LEFT JOIN public.kombax_social_perfiles sp ON sp.id=x.target_social_id AND sp.visible AND sp.estado='activo'
   WHERE x.event_id=e.id AND (organizer OR kx_event_fed_coord_private.target_actor(x.kind,x.target_id,p_subject_type,p_subject_id))
   ORDER BY x.created_at DESC,x.id LIMIT 100
  ) z;
 END IF;
 blockers:=CASE WHEN m.event_class='federated' THEN jsonb_build_array('officials_unverified','insurance_review_required','license_policy_unverified') ELSE '[]'::jsonb END;
 IF m.event_class='federated' AND NOT (e.creador_tipo='perfil_directo' AND kx_fed_event_transfer_private.organizer_eligible(e.creador_perfil_directo_id)) AND NOT EXISTS(SELECT 1 FROM kx_event_fed_coord_private.invitations x WHERE x.event_id=e.id AND x.kind='aval' AND x.status='accepted' AND kx_event_fed_coord_private.invitation_current(x)) THEN blockers:=blockers||jsonb_build_array('aval_required');END IF;
 RETURN jsonb_build_object('event_id',e.id,'subject_type',p_subject_type,'subject_id',p_subject_id,'role',CASE WHEN organizer THEN 'organizer' ELSE 'recipient' END,'enabled',enabled AND m.event_id IS NOT NULL,
 'event_class',m.event_class,'audience',m.audience,'publication_ready',coalesce(m.event_class='open',false),'publication_blockers',blockers,'can_request_aval',manageable AND organizer,'can_invite_club',manageable AND organizer,'invitations',items)
 || CASE WHEN receipt IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('receipt',receipt) END;
END $s$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_event_fed_coord_private FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.app_kx_event_federation_coord_v1(uuid,text,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_event_federation_coord_v1(uuid,text,uuid,text,jsonb) TO authenticated;
COMMIT;
