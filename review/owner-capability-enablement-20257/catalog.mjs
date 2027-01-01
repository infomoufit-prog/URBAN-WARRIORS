/* REVIEW ONLY. No runtime import, RPC, grant or DDL. This module projects synthetic
 * server-authoritative snapshots for Owner UI design. Browser inputs are NEVER authority.
 * The final server must independently re-read every prerequisite and entitlement. */
export const catalog = Object.freeze([
  {
    "id": "events_publish",
    "family": "Events",
    "name": "Eventos públicos",
    "category": "commercial",
    "subject": "club,direct_profile",
    "policy": "plan_quota_or_punctual",
    "contract": "app_kombax_eventos_mutate_v253"
  },
  {
    "id": "events_ticketing",
    "family": "Events",
    "name": "Ticketing",
    "category": "commercial",
    "subject": "event",
    "policy": "event_scoped_activation",
    "contract": "event_ticketing_active_r628"
  },
  {
    "id": "content_promotion",
    "family": "Events",
    "name": "Promoción",
    "category": "commercial",
    "subject": "content",
    "policy": "exact_content_and_period",
    "contract": "promotion_can_serve_r64"
  },
  {
    "id": "showcase_catalog_plus_25",
    "family": "Showcase",
    "name": "Ampliación de catálogo",
    "category": "commercial",
    "subject": "club,direct_profile",
    "policy": "blocks_and_pricing",
    "contract": "provider_showcase_capacity_r72"
  },
  {
    "id": "showcase_commerce",
    "family": "Showcase",
    "name": "Comercio",
    "category": "commercial",
    "subject": "club,direct_profile",
    "policy": "plan_or_activation",
    "contract": "provider_commerce_allowed_r64"
  },
  {
    "id": "showcase_marketplace",
    "family": "Showcase",
    "name": "Vendedores",
    "category": "regulated",
    "subject": "showcase_provider",
    "policy": "dedicated_verification",
    "contract": "app_kombax_marketplace_owner_seller_review_r627"
  },
  {
    "id": "showcase_professional_services",
    "family": "Showcase",
    "name": "Servicios profesionales",
    "category": "free",
    "subject": "direct_profile",
    "policy": "role_listing",
    "contract": "app_kombax_commercial_owner_service_mutate_r628"
  },
  {
    "id": "internal_events",
    "family": "Club",
    "name": "Eventos privados",
    "category": "role",
    "subject": "club",
    "policy": "native_club_role",
    "contract": "evento.guardar"
  },
  {
    "id": "fight_desk",
    "family": "Events",
    "name": "Mesa de combate",
    "category": "feature",
    "subject": "event",
    "policy": "server_gate_event_role",
    "contract": "app_kx_fight_desk_review"
  },
  {
    "id": "fight_desk_history",
    "family": "Events",
    "name": "Historial de Mesa",
    "category": "feature",
    "subject": "event",
    "policy": "server_gate_event_role",
    "contract": "app_kx_fight_desk_review"
  },
  {
    "id": "fight_desk_rings",
    "family": "Events",
    "name": "Mesas por ring",
    "category": "feature",
    "subject": "event",
    "policy": "server_gate_event_ring_role",
    "contract": "app_kx_fight_desk_review"
  },
  {
    "id": "club_member_sport_record",
    "family": "Club",
    "name": "Ficha deportiva privada",
    "category": "feature",
    "subject": "club",
    "policy": "server_gate_member_scope",
    "contract": "kx_club_member_sport_record_read_20237"
  },
  {
    "id": "sport_record_publication",
    "family": "Club",
    "name": "Publicar en Descubrir",
    "category": "privacy",
    "subject": "club",
    "policy": "adult_evidence_consent_canonical",
    "contract": "kx_member_sport_public_set_20237"
  },
  {
    "id": "sport_record_portrait",
    "family": "Club",
    "name": "Foto privada y pública",
    "category": "privacy",
    "subject": "club",
    "policy": "separate_portrait_scope",
    "contract": "kx_member_sport_portrait_status_20241"
  },
  {
    "id": "interclub_pass",
    "family": "Club",
    "name": "Pases Interclub",
    "category": "feature",
    "subject": "event",
    "policy": "server_gate_club_role",
    "contract": "app_kx_interclub_configure_20249"
  },
  {
    "id": "family_cards",
    "family": "Club",
    "name": "Carnets familiares",
    "category": "feature",
    "subject": "club",
    "policy": "server_gate_guardian_scope",
    "contract": "kx_family_card_issue_20249"
  },
  {
    "id": "nutrition",
    "family": "Club",
    "name": "Nutrición y seguimiento",
    "category": "privacy",
    "subject": "private_member",
    "policy": "adult_eligibility_private_consent",
    "contract": "app_kx_nutrition_context_20236"
  },
  {
    "id": "federation_licenses",
    "family": "Federación",
    "name": "Licencias y equipo",
    "category": "role",
    "subject": "direct_profile",
    "policy": "federation_verification_role",
    "contract": "app_kombax_federation_context_v200"
  },
  {
    "id": "federation_competitions",
    "family": "Federación",
    "name": "Competiciones y resultados",
    "category": "feature",
    "subject": "direct_profile",
    "policy": "federation_scope_source",
    "contract": "app_kx_federation_competition_scope_review"
  },
  {
    "id": "federation_awards",
    "family": "Federación",
    "name": "Medallero privado",
    "category": "feature",
    "subject": "direct_profile",
    "policy": "federation_scope_provenance",
    "contract": "kx_fed_award_review"
  },
  {
    "id": "brand_showcase",
    "family": "Marca",
    "name": "Escaparate marca",
    "category": "role",
    "subject": "direct_profile",
    "policy": "brand_eligibility_capacity",
    "contract": "provider_showcase_capacity_r72"
  },
  {
    "id": "brand_events",
    "family": "Marca",
    "name": "Eventos de marca",
    "category": "commercial",
    "subject": "direct_profile",
    "policy": "organizer_and_quota",
    "contract": "app_kombax_eventos_mutate_v253"
  },
  {
    "id": "training_timer",
    "family": "Club",
    "name": "Temporizador libre",
    "category": "free",
    "subject": "public",
    "policy": "none",
    "contract": "local_timer"
  }
].map(Object.freeze));
export const WRITE_GATE = false;
const origins = new Set(['included','paid','bonus','free','none']);
const allowedScopes = new Map(catalog.map(x=>[x.id,new Set(x.subject.split(','))]));
const featureIds=new Set(catalog.map(x=>x.id));
export function describe(id,snapshot){
  if(!featureIds.has(id))return {state:'not_enableable',commercialOrigin:'none',mutationAllowed:false,reason:'unknown_feature'};
  if(!snapshot||snapshot.verifiedServerSnapshot!==true||!allowedScopes.get(id).has(snapshot.subjectType))return {state:'not_enableable',commercialOrigin:'none',mutationAllowed:false,reason:'unknown_scope'};
  const now=Number(snapshot.now), origin=origins.has(snapshot.origin)?snapshot.origin:'none';
  const expiry=snapshot.endAt===null?null:Number(snapshot.endAt);
  const started=snapshot.startAt===null||Number.isFinite(Number(snapshot.startAt))&&Number(snapshot.startAt)<=now;
  const alive=Number.isFinite(now)&&started&&(expiry===null||Number.isFinite(expiry)&&expiry>now)&&snapshot.revoked!==true;
  // A bonus must have a finite end and provenance. Never infer one from a plan.
  const source=(alive&&(origin!=='bonus'||(expiry!==null&&snapshot.bonusProvenance===true)))?origin:'none';
  const result={commercialOrigin:source,mutationAllowed:false};
  if(snapshot.releaseReady!==true||snapshot.serverContractReady!==true)return {...result,state:'not_enableable',reason:'backend_not_ready'};
  if(snapshot.actorAuthorized!==true||snapshot.exactScope!==true)return {...result,state:'pending_requirement',reason:'scope_or_role'};
  if(snapshot.prerequisitesReady!==true)return {...result,state:'pending_requirement',reason:'legal_or_operational_requirement'};
  if(snapshot.commercialApplicable===true&&source==='none')return {...result,state:'not_included',reason:'commercial_source_missing'};
  return {...result,state:source==='bonus'?'bonus':source==='paid'?'paid':source==='included'?'included':source==='free'?'free':'available_existing',reason:'verified_readiness_only'};
}
export function proposeOwnerMutation(_request,_context){
  // No approval/state change, not even with simulated AAL2. All write adapters remain OFF.
  return Object.freeze({allowed:false,code:'OWNER_FEATURE_ENABLEMENT_REVIEW_ONLY'});
}
