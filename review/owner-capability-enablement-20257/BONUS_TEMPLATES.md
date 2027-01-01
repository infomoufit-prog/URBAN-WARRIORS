# Bonos de cortesía · contrato de plantillas versionadas (laboratorio)

**NO PRODUCTIVO.** El usuario aprueba crear/editar plantillas reutilizables, asignarlas explícitamente a un club, duración temporal y revocación. Esta fase entrega un backend SQL verificable en PostgreSQL desechable. El esquema propuesto es privado, gate falso, sin EXECUTE authenticated/anon ni RPC público. No escribe ningún entitlement comercial, roles, plan, pago, ficha, evento, licencia, ticket o resultado. Las asignaciones son exclusivamente sintéticas y no consumidas por el runtime. Esta distinción es necesaria: todavía no existe adaptador específico de producción para estos cuatro extras. La plantilla futura no puede forzar un requisito legal/técnico.

## UX contractual
Owner → Planes y funciones → Bonos de cortesía: Crear plantilla, modificar crea nueva versión, estados Borrador/Activa/Retirada (plantilla), elegir club exacto y ámbito, motivo y duración entre 1 y 30 días, revisar y confirmar asignación. Mostrar concesión demo como "simulación · no habilita servicio real". Revocar asignación concreta con motivo. Editar o retirar plantilla no altera una asignación previa, su versión, periodo ni snapshot. Una futura asignación exige la versión vigente activa. No crear un cobro ni confundir una cortesía con suscripción o plan de pago. Identificadores de ejemplo únicamente sintéticos.

## Esquema de prueba restringido
- `template_head`/ `template_versions`: versión monotónica y control optimista; filas anteriores inmutables mediante la API. Etiqueta, lista allowlist, ámbito, días, motivo y estado.
- `qa_scopes`: identidad de laboratorio explícitamente permitida y habilitada, con clave club+tipo+ID de ámbito. Contiene únicamente fixtures separados; **no usar nombre DEMO para reconocer un club real**. Modo production nunca habilita estas concesiones. Sin inferencias de producto/club, sin scope comodín.
- `assignments`: snapshot inmutable de versión con origen synthetic_courtesy; inicio/fin finitos; revocación auditada. Una concesión simultánea vigente del mismo template exacto se rechaza incluso tras revisión de plantilla; el lock del scope serializa dos operadores. Después de expiración/revoke se puede asignar versión nueva, si activa.
- `requests`: registro de cada operación aceptada, actor real derivado del servidor, UUID de petición, acción y fingerprint del contenido. Serializa por UUID con lock transaccional; repetición exacta devuelve la respuesta anterior, cambio de actor/payload/scope rechaza.
- Gate false y no client grant. Todas las tablas RLS; todas las funciones privadas con search_path vacío y revocación de EXECUTE. `assert_lab_owner` usa exacto `kx_event_publication_private.owner_live()` (Owner activo nivel owner, sesión live, AAL2, admin session); lock compartido frente a desactivación de gate. En fixture, owner_live se simula explícitamente; no afirma sesión real. No SQL de activación en paquete. La revocación opera solo en laboratorio, nunca en suscripciones pagadas o consentimientos.

## Funciones en prioridad, no autorización aún

- `qa_internal_events`: plantilla club únicamente. El flujo real ya tiene comprobación de rol/membresía en evento.guardar; una futura capa comercial adicional necesitaría un adaptador en router y mutación, no quitar límites de cuota públicos ni ampliar soporte.
- `qa_private_sport_record`: plantilla club únicamente. El flujo real ya exige gestor y socio activo exacto. No habilita publicación, foto, edad, consentimiento o récord oficial.
- `qa_private_mesa`: plantilla exclusiva internal_event, sin comodín. El flujo real exige gate **actual OFF**, evento/club/rol, estado y revisión. Una futura concesión no abre global gate; en staging revisado, debe existir adaptador exacto que vuelva a comprobar club/evento y permiso de mesa; sin publicar ni convalidar resultados.
- `qa_ticketing_no_sale`: plantilla exclusiva protected_draft_event. No crea tickets, compras ni ventas. Antes de cualquier consumidor real, resolver organizer club exacto, estado borrador, privado/invitación, ticketing_mode none, ticketing_enabled false, precio de ticket NULL y cero pedido/cobro **protegido por servidor**, además de contrato de ticketing y reglas de gratuidad; no confiar en nombre/demo/texto. No introducir Stripe real ni seller verification.

El laboratorio no tiene dependencia del esquema de producción de clubes/eventos; eso es intencional para impedir que el fixture parezca autorización real. Una integración posterior requiere reemplazar la tabla de scopes sintética por un resolver de identidad y ámbito real, comprobado bilateralmente y con los consumidores operativos exactos, no relajar controles existentes. Mientras los consumidores no existan, UI siempre "requiere integración". El actual beneficio temporal de plan y review de solicitudes reales son flujos separados.

## Pruebas

`KX_EMBEDDED_PG_MODULE=/ruta/pinned/embedded-postgres/dist/index.js node review/owner-capability-enablement-20257/test-bonus-templates.mjs`

Ejecutar solo en PG desechable loopback. La prueba crea roles fixture, owner_live simulado, usa dos conexiones; prueba gate/ACL/actor, reintento exacto y conflicto, plantilla inválida/regulatoria, duración fuera de rango, scope cruzado, revisiones y snapshot, duplicidad de alcance bajo concurrencia, retiro sin afectar concesiones, expiración/revoke, prestaciones QA Mesa/ticketing con runtime/payment false. No auth real, no producción, no grant real. Native test preparado para integrador (este entorno read-only no permite iniciar PG). No afirmar PASS hasta exit0 actual.
