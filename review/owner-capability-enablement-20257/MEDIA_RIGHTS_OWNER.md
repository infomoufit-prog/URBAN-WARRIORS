# Owner · derechos de imagen, documentación y edad — inventario de control (REVIEW)

Base productiva investigada 20256, 3ef28c7e5ee1704384b06cc5133dd1f91cbd331c. Metadatos de contratos y estados consultados exclusivamente en lectura. No se consultaron fotografías, fechas de nacimiento, documentos ni nombres de alumnos. No se han activado servicios ni derechos. Esta matriz es independiente de los planes, bonos y pago.

## Organización de Owner

1. **Organizaciones → club/federación → Fotos y documentación**: por función, muestra elegibilidad de rol, permiso técnico (concedido/revocado/caducado), habilitación del servicio/integración y carga disponible. Mantiene el ámbito club/evento/miembro. La única política de concesión técnica por club localizada para medios de eventos privados es `kx_club_event_media_policy_next`, con Owner AAL2, plazo 1–90 días confirmado y revocación por época. No equivale a una autorización de imagen personal.
2. **Personas → Verificaciones**: estado de edad (desconocido / 16–17 / adulto / menor vinculado), identidad y relación tutelar según evidencia válida, sin exponer fecha de nacimiento ni originales en los listados. Abrir únicamente el flujo existente de revisión si faltan pruebas. Documento no aportado, pendiente, válido, denegado, revocado y caducado son estados distintos. Nunca inferir edad de una foto.
3. **Derechos y documentación**: mostrar la clase de finalidad exacta (carnet privado, foto privada, publicación deportiva, retrato público, evento, documento compartido) y si existe prueba firmada vigente; si documento previo ya autoriza esa finalidad concreta, reutilizar la evidencia autorizada existente. Una firma para actividades no implica publicación de fichas ni cesión federativa. No pedir dos veces idéntica autorización si el contrato permite su reutilización, pero no marcar aceptada una opción que no fue otorgada. El titular/tutor/club competente o federación usa su flujo; Owner no se hace pasar por ninguno.
4. **Planes y funciones**: nunca activar una función de pago, un bono, una venta o un contrato comercial para superar consentimiento, edad, control de roles, alcance de datos, verificación o Stripe. Los interruptores sin consumidor servidor se rotulan «Requiere integración» y no hacen mutaciones ficticias.

## Matriz perimetral (13 funciones)

| Función | Estado técnico comprobado | Acción Owner / límite |
|---|---|---|
| Club → Alumnos → Carnet privado | private_club_card enabled; documentary enabled; roster_portrait enabled; identification enabled | Owner can review policy/status; no generic ability to fabricate student consent or force photo. |
| Club → carnet → foto | club card portrait/maintenance backend enabled | Display technical readiness and evidence; no blanket per-club grant; existing manager/holder flow. |
| Club → eventos privados → portada/galería | frontend clubEventMediaNext=true; 0 active club policy/event activation; upload env default false | Existing actual Owner scoped policy; disclose activation/transport/consent separately. |
| Evento interno → Arena cartelera → imagen participante | frontend Arena portrait true; 0 active event activations; upload env default false | No discovered Owner grant UI for event activation: integration required; never use club-event-media grant for person portrait. |
| Club → alumno → ficha deportiva privada | member directory/transition gates true | Existing role path; no Owner override, do not infer consent/photo. |
| Ficha deportiva → publicar Descubrir | adult evidence/publication/transition gates true; native sport scope true | Owner evidence review may resolve actual age documentation, not substitute consent or publish minor. |
| Ficha deportiva → foto privada/pública | both member private/public portrait backend OFF; club fighter portrait OFF | No per-club generic override; integration/gate activation and evidence separately reviewed. |
| Perfil → Sport ID → foto | maintenance/transport/write backend gates true; Edge readiness and actual auth separate | Owner sees readiness/level review; no side-door upload on behalf of arbitrary person. |
| Descubrir → foto pública | directory web portrait backend gate true; public projection RPC anon only allowlisted | No blanket public imagery switch, no PII in projection. |
| Mi Club → Mis federaciones → Assist archivos | existing role/scope + file transport; OCR analysis only via authorized Assist | Owner technical status only; no universal access to real documents. |
| Mis federaciones → archivo → compartir | fed_doc_share backend enabled | Owner cannot grant holder consent nor bypass affiliate terms. |
| Federación → ficha/directorio | fed_directory backend enabled; federation portrait review may have missing RPCs separately | Owner evidence review/technical status, not replace federation authority or publish minor. |
| Owner → Verificaciones → acreditación de edad / Sport ID | adult evidence and sport doc age enabled | Owner can review evidence legitimately, never fake date/guardian or lower age rules. |

## Edad y publicación

- El alta de cuenta independiente conserva 16+: `web/js/app.js` (501/632), `web/js/modules/gateway.js` (619) y `web/js/core/backend.js` (444) validan `minAge:16`. Menor vinculado según relación tutelar, no cuenta propia independiente. La política de ficha deportiva pública vigente es distinta: exige evidencia de adulto 18+, consentimiento de publicación específico y fuente/precondiciones válidas. De 16 a 17 se conserva el ámbito privado conforme al contrato y tutor; directorio junior aún diferido. No cambiar esas reglas por una clasificación visual en Owner.
- Existe una condición heredada >=14 para actor Social miembro (`app_kombax_social_puede_actuar_v051`), no equivale a alta independiente ni acceso a publicar ficha. Revisarla separadamente si se solicitan cambios de menores.

## Evidencia operativa y siguientes pasos

- 21 estados backend leídos, 0 políticas activas club-evento, 0 activaciones club-evento y 0 activaciones retrato Arena. Frontend desplegado clubEventMediaNext y Arena private portrait ON; no demuestra subida. Los transportes Edge de medios de eventos y retrato Arena exigen variables explícitas true, defecto OFF; valor actual aún no verificado. Nunca leer/exportar secretos para demostrar disponibilidad. Sport ID portrait backend transport/write/maintenance ON y Edge/auth/ID independiente. Backend member portrait private/public OFF y club fighter portrait OFF, aunque directory web portrait esté ON. No prometemos publicación o retrato solo por existir botón.
- Los permisos de foto carnet, archivos federativos y publicación son por finalidad y sujeto, no permisos globales de Owner. El archivo físico firmado puede servir de prueba documental con referencia y alcance, no se exige otro PDF idéntico si el flujo existente admite la prueba. No declarar consentimiento genérico a partir de inscripción sin firma ni cláusula específica.
- La proyección pública y el modo TV no muestran retrato privado. Quitar el permiso/revocar/expirar quita acceso, no convierte datos reservados en datos públicos. La interfaz Owner debe presentar estados y enlaces efectivos, no duplicar formularios. No hay migración de activación en este inventario.

Fuente estructurada: `media-rights-owner.json` (13 filas, metadatos de relación/contratos y estados, ningún dato personal). El test valida invariantes del inventario, no acredita que el usuario haya subido/tomado foto en Android ni que una inscripción real tenga consentimiento.
