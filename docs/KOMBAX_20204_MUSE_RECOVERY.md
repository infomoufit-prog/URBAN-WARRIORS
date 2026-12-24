# KOMBAX 20204 — recuperación acumulativa de auditoría Muse

Fecha: 24-12-2026. Base de producción conservada: `f36bd15d4db445fff563b44dbd9c6fd8edeb8ce9` (20202). El candidato local original se perdió tras reinicio; esta reconstrucción tiene una huella nueva. No confundir las dos compilaciones.

## Cambios recuperados
- Mis espacios: selector agrupado sin gestión duplicada visible; entrada Crear identidad mediante la política y el formulario existentes, Gestionar cuenta separado; cuenta y perfiles contextualizados. URL conserva identidad y rol elegidos, con revalidación servidor de los destinos. No concede permisos. Atrás y recarga restauran el contexto. Una identidad revocada/no autorizada no se abre.
- Espectador: Social, Descubrir, Events y Showcase disponibles para exploración, sin conceder publicación o venta. Perfil contextual de club: gestor, personal de club, alumno y familia mantienen sus ámbitos; vista pública y ficha privada separadas. Acceso a perfil personal preservado como acción separada.
- Perfil público: error de referencia de estado corregido; club exacto, lectura global autorizada, edición, logo y portada, visibilidad original preservada; Media verificado puede editar solamente campos editoriales conforme a permisos y auditoría. Sin ampliar acceso Storage.
- Carnet digital: retirar/restaurar en privado conservando historial y licencias; publicación pública revocada. Sport ID físico independiente: revocación por titular exacto, QR invalidado, 16+ y protección de 16–17 conservadas.
- Events: retirada lógica solo de borrador propio sin historial/participantes/vínculos; cancelación de evento propio con razón, sin reabrir, sin cobro ni devolución automática; preserva órdenes, historial y reembolsos pendientes, bloquea nuevo acceso QR. La UI revalida la cartera antes de imprimir. Las dos funciones preexistentes de limpieza demo de Owner conservan su ámbito exacto.
- Showcase: catálogo público canónico para invitado y sesión, vendedor privado y servicios profesionales conservados; demos informativas sin compra ni contacto; detalle de producto real revalidado por ID. Assist integrado sin superponerse a acciones.

## Migraciones versionadas
- `sport_lifecycle_v1_REVIEW.sql` SHA256 `0e7e612a4d814736a8d4224097545884f595a3c15fb9a494997f9fa5c50b01d5`.
- `core_2027_event_lifecycle_REVIEW.sql` SHA256 `6ac9855763908819542775540ab0e03ec771a7090e3cfc0bd7020f1cfeca6cb0`.
- `core_2027_verified_media_editorial_REVIEW.sql` SHA256 `93f6324d9bd24c93a5b340e7881c10c719c9be6ceb2b09529bfd26dd175f0011`.

## Controles
- Navegador Chromium aislado con datos de fixture, en 390, 540, 768 y 1280 px: seis identidades, vuelta al club, recarga/atrás y URL no autorizada, CTA creación; 24 combinaciones de rol/anchura club, tres Owner y denegación ordinaria; familia 3 anchuras; edición de portada/perfil club, carnet digital/físico, Events, Showcase y Assist.
- Tres suites PGlite para lifecycle y editorial: autorización, usuario activo, privacidad, datos y auditoría, vínculos y negativa a acciones no autorizadas, QR inválido y sin movimientos de dinero. Incorporadas al pretest obligatorio de release.
- Pruebas heredadas históricas ajenas al gate: `test-kombax-20048-prefreeze.mjs` y `test-rc13-social-profiles.mjs` fallan en la misma primera aserción literal en base 20202 (reproductor separado). No son nuevas regresiones. El gate estricto del candidato sí debe superar todas las suites ejecutadas.
- Ocho idiomas completos, sin avisos de claves y sin literales nuevos sin traducir. Prueba QR actualizada para comprobar token invariable y ausencia de QR en cancelado/reembolsado.
- El acceso real de un usuario a producción y PWA Android instalada se validan específicamente tras publicación con cuenta autorizada; las pruebas locales no equivalen a certificar sesión comercial ni envío de invitaciones, compras, pagos o recepción real de correo.

Política de publicación: no push parcial, no Netlify AI. Tras superar el gate, confirmar integridad de la copia y main anterior, aplicar tres migraciones controladas y verificar permisos y RLS sin modificar registros comerciales. Crear commit GitHub de mismo árbol exacto y actualización normal sin force, confirmar Netlify Ready y manifiesto/huellas públicas.

Resultado final local: Node 22.24.0, flags de producción, **157 suites PASS, 0 P2 del gate, 0 nuevos fallos**, 783 archivos sincronizados, 483 módulos JS y 1.342 imports comprobados; legal y R307 PASS, artefacto de producción sin assets demo. Ocho idiomas, 2.087 claves cada uno, sin avisos. Pruebas reales de navegador local aislado completadas en cuatro tamaños. Build 20204 verificado en `publish/_release-r307.json`.
