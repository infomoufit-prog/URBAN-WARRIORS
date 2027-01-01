# Federación / Marca: cortesía temporal del plan comercial, separada de pagos y verificación

**REVIEW ONLY, secuencia posterior al candidato de Club.** Exacta fuente del resolver del Club blob `f8fdc74b605f0c14dd1f63e5f5307237dd1935c9` / body MD5 `cc74af5bb6ea2a9bb423a2701dad070e`. Se mantiene el caso Club byte-equivalente en lógica y se exige ese predecessor mediante pg_proc.prosrc antes de instalar. No modificar Club review branch ni main. Esta revisión tiene gate OFF, no EXECUTE authenticated/anon, no despliegue. Prueba incluye el cuerpo exacto del predecessor y el contrato activo de active_plan; no sustituye al test integrado completo de las dos migraciones Club/plantillas.

## Direct profile: qué significa la cortesía

Los planes activos pricing comerciales modernos son:
- Marca: brand_start, brand_growth, brand_enterprise, audiencia brand.
- Federación: federation, federation_partner, audiencia federation. No hay un código literal federation_premium en el catálogo pricing vigente; federacion_institucional es legado de otras capas, no una fila pricing actual. No inventar plan.
- Club conserva su implementación separada sin modificación funcional.

La concesión se dirige a un **perfil directo exacto**, tipo marca/federacion activo, verificación verificado y workflow verified/limited, además de plan activo en la audiencia exacta. No modifica estado de identidad, afiliación, persona, rol, Stripe ni capacidades de registro. Perfil pendiente, suspendido, competidor o plan tipo incorrecto se deniega. Un perfil ya concedido que pierde elegibilidad deja de resolver courtesy; Owner puede revocarlo. La duración es limitada (inicio ahora ±5 min o programado hasta 1 año, vencimiento hasta 1 año desde inicio); no es un cobro ni una prueba de pago. Fecha/revisión/motivo/confirmación explícita. Founder/courtesy son origen de la concesión, no creación de membresía oficial. Editar o conceder otra requiere resolver conflictos; nunca truncar beneficio legado o suscripción.

### Por qué sidecar en vez de escribir en plan_benefits_r97

`app_kombax_usage_help_access_r272` lee filas crudas de `plan_benefits_r97` y considera ciertos códigos como ai_allowed. Si se añadiera una fila comercial de regalo se alteraría potencialmente acceso Assist no previsto; un gate central o revocación lateral no lo evitaría. El nuevo registro privado `kx_owner_direct_benefit_review.grants` solo se consume en el **resolver central** `effective_benefit_r97`, no por las consultas de filas crudas. Preserva todos los beneficios históricos de Club/Federación/Marca en plan_benefits, no duplica filas ni crea derechos genéricos. `kombax_ai_ops.resolve_context` usa effective_benefit para Club, y para perfil directo usa tipo/suscripción/tenant override; por tanto este cambio no modifica directamente su cálculo de perfil directo. No se toca crédito AI, pago, facturación, legal ni soporte. Aun así, revisar consumidores de cada nueva ampliación antes de activarla y mantener gestión Assist autorizada/credit metering aparte.

`consumer-coverage.json`: 65 funciones live identificadas por referencias literales: active_plan 23, effective_benefit 4, seller_plan 10, raw benefits 6, raw subscriptions 17, capability entitlements 22 (categorías solapadas). Es un inventario estructural, no verificación de cada consumidor. Por ejemplo:
- central: profile_operations_access_r120 (identidad/wf requeridos), publicación Events, seller plan, commerce/catalog capacity, commercial context, ticketing y equipos de evento, fees. Una cortesía de plan comercial puede cambiar disponibilidad comercial al activarse, **sin** certificar vendedor ni conectar Stripe. Es necesario testear consumidores exactos en QA.
- raw benefit: usage_help_access_r272, founder/pilot y métricas. Se dejan intactos.
- raw subscription/capability: app_kombax_profile_capabilities_v196 y reconciliador, entre otros; no se infiere que la cortesía central añada todos los derechos de identidad/plan.
- billing: `app_kombax_billing_prepare_r118` bloquea checkout de nueva suscripción si active_plan distinto de null. Un plan de cortesía efectivo bloquea nueva contratación por esa vía hasta que se expire/revoque; **no** relajar guard, diseñar flujo explícito de conversión a pago legítimo y revisión, sin consumo automático. No anunciar cambio de plan pagado completo hasta resolver. 

## Contrato de revisión

- Owner real AAL2/sesión viva via owner_live, sin support, request UUID con actor/fingerprint de exacto perfil/revisión/acción/plan/dates/reason. Revisión optimista del snapshot sin datos privados de identificación. Lock de tabla plan_benefits y subscriptions igual orden que Club, más lock de target profile. Releer identidad antes de write; rechazar solapamiento con cualquier suscripción activa/prueba dentro del intervalo (no rank inference), todo beneficio legado y cortesía activa propia. Dos operadores, idempotencia exacta y conflicto de parámetros.
- Si una suscripción válida comienza posteriormente, la cortesía se inhibe automáticamente y active_plan cae al pago existente; no altera la suscripción. Si entra un beneficio legado, prevalece el legado. Si revoca Owner, se archiva estado inmutable con motivo, no borrar registros. Si gate OFF, resolver no aplica cortesía y no acepta grants, pero permite revocar asignaciones propias; pago/beneficios legacy permanecen. Si perfil pierde verificación/estado, sidecar no se usa.
- Read status devuelve efectivo, evidencia estado, suscripciones/beneficios acotados, regalo y expiración, pago/factura no confirmado, no AI/verification changed. No muestra datos reales privados fiscales/bancarios/personales. El consumidor UI debe mostrar origen real y prereqs. No hay EXECUTE authenticated/anon ni activación en SQL entregada. No activar new gate hasta integración y auditoría exacta.

## Recorridos comerciales exactos (Club, Marca, Federación)

| Servicio | Solicitud / revisión Owner existente | Qué se puede activar / qué falta |
|---|---|---|
| Plan Club/Marca/Federación | commercial plan request r64 → Owner solicitar revisión/activar/rechazar plan r642 | Solicitud/plan existente. No prueba pago ni alta Stripe. Beneficios temporales nuevos son separados, con contrato exacto. |
| Publicación Events | `EVENT_PUBLICATION` vía request r64, decide r642 | Evento scope requerido y días 7/15/30/60, pero helper de consumo actual no filtra scope y Premium 2/mes rechaza antes del puntual. Corregir adaptador y tests, NO bono general todavía. |
| Ticketing Events | app_kombax_event_ticketing_service_request_r628 → Owner commercial_service_mutate_r628 | Exacto evento, quote por capacidad; Enterprise/brand Enterprise incluido salvo grande. Activación de servicio no es pago; service_access actual sin expiry. Contratos firmados y event_seller/seller/payment readiness independientes. Subida QR/gratuito precisa sus propias pruebas. No venta real en QA. |
| Promoción contenido | CONTENT_PROMOTION request/decide 7/15/30 días; event promotions owner action dedicado 1–365d | Exacto contenido/evento, aprobación/revisión, publicación y consentimiento; deployed gate eventPromotionsP0 sin verificar. No gasto implícito. |
| Comercio Showcase | SHOWCASE_COMMERCE request 30 días y verified seller + decide r642 | Planes brand/club incluidos según política, puntual solo vendedor legítimo. No activa checkout ni Stripe/KYC. |
| Capacidad Showcase +25 | SHOWCASE_CATALOG_PLUS_25 request 30 días y decide r642 | Bloques acumulables +25, precio convencional 800 minor units. Consumidor actual suma todos los bloques en monthly. Un bonus necesita separar bloques pagados/gratuitos y no incrementar importe/cobro. Revocar/expirar no borrar productos; capacidad fuera de límite conforme ciclo existente. |
| Vendedor Marketplace | Owner seller_review_r627 solicitud real | Base verification/policies/declarations + marketplace seller/app/compliance/connected charges/payouts independiente. Ningún bono ni plan crea venta o identidad verificada. |
| Servicios profesionales free_listing | service catalog/owner review existing | Tipo/rol legítimo y listing; sin checkout. |

Para implementación de bonos puntuales futura:
1. EVENT_PUBLICATION: seleccionar exacto evento ID y organizer subject, `scope_id=event_id`; si Premium cuota agotada, revisar entitlement válido exacto, consumir una vez con locks event and quota/entitlement, actualización/audit atómica, no duplicidad/republish, expiry/revoke; otro evento/club/actor denegado. No cambiar autoridad federativa ni oficialidad.
2. Showcase +25: separate grant origin (`paid`, `courtesy`) con fechas/alcance y SKU; capacity += both, commercial monthly += paid only; verificar cap y stack; reentrada/expiry/revoke adjusted capacity, no eliminación, no generación payment reference, plan Enterprise unlimited independent. 
3. Ticketing: adapter temporal por exact event scope con fecha y provenance, revoke expira solo courtesy y no pago/contract already valid; no venta sin KYC/charges and payouts where required. QA no-sale protected draft. Existing free checkout path separately tested.
4. Seller: remains application review with evidence, not a courtesy. Owner UI lists eligibility, pending official requirements and status, never forces verified seller or provider payment readiness.

## Prueba

`KX_EMBEDDED_PG_MODULE=/ruta/pinned/embedded-postgres/dist/index.js node review/owner-capability-enablement-20257/test-direct-profile-benefit.mjs`

Native PG disposable fixture exact predecessor resolver and active_plan definitions, synthetic verified Marca/Fed, unverified/unknown tipo, wrong audience/premium fictitious, paid overlap and future paid precedence, legacy conflict and future legacy priority, schedule/expiry/revoke gate OFF, concurrent idempotent audit and conflict, unchanged raw benefit row counts (except explicit fixture), no payment/AI/verification writes. Native integrated test pending parent; no production writes. Source exact predecessor assertion md5(prosrc) provided. No broad scope grant until separate approval and actual consumer certification.
