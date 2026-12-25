# Events 20212 — regresión integrada DEMO

## Alcance y método reproducible

- El mismo caso sintético se comparte entre Federación, clubes, deportistas, Owner, árbitro, cartelera y comunicaciones mediante `qa/fixtures/federation-events-20211.json`, evento `00000000-2021-4000-8000-000000000017`. No contiene datos personales reales, dinero, identidad oficial ni destinatarios reales.
- `qa/fixtures/federation-events-20212-schema.sql` proporciona los adaptadores mínimos de prerrequisitos canónicos (Auth/capacidades, tablas Storage, escritura anterior de eventos/participantes/combates). No modifica el esquema de producción ni certifica los adaptadores históricos desplegados. Los SQL REVIEW nuevos y de 20211 se ejecutan sin modificación en PostgreSQL 17 local, con dos conexiones reales para la carrera de registro. Ninguna aprobación se inyecta por fixture.
- `scripts/test-events-20212-integrated-sql.mjs` inicia y elimina la base aislada. Produce JSON con pasos y SHA-256 de cada SQL exacto, incluido el agregado real para el informe.
- `scripts/test-events-20212-demo-flow.cjs` prueba los módulos frontend reales con transporte RPC/Storage de fixture aislado; no afirma que la red, el SDK ni el navegador hayan conectado a la base anterior. El agregado del informe se toma del JSON PostgreSQL real, no se inventan los datos. Mantiene una distinción explícita entre simulación UI, PostgreSQL y pruebas físicas.

```sh
KX_EVENTS_20212_SQL_REPORT=/tmp/kx-20212-combined.json \
KX_EMBEDDED_PG_MODULE=/ruta/embedded-postgres/dist/index.js \
node scripts/test-events-20212-integrated-sql.mjs

KX_EVENTS_20212_SQL_REPORT=/tmp/kx-20212-combined.json \
KX_EVENTS_20212_UI_REPORT=/tmp/kx-20212-ui.json \
KX_EVENTS_DEMO_CAPTURES=/tmp/kx-20212-captures \
KOMBAX_PLAYWRIGHT_PATH=/ruta/playwright \
KOMBAX_CHROMIUM_PATH=/ruta/chromium \
node scripts/test-events-20212-demo-flow.cjs
```

## Resultados PostgreSQL 17.12 aislado

|Identidad|Paso / esperado|Obtenido|Resultado|
|---|---|---|---|
|Federación y 2 clubes|Relaciones bilaterales y permiso de coordinación|Consentimiento de actores distintos, invitaciones aceptadas; mismo evento|PASS|
|Federación|Crear borrador y participación|Exactitud de ID y replay idempotente; tercero denegado|PASS|
|Federación, Owner AAL2, profesional|Normativa/seguro privados y revisión; publicar solo tras pruebas|RLS bloquea tercero, Owner sin concesión; evidencia registrada, revisión explícita y árbitro acepta; trigger publicación exacta|PASS|
|Espectador|Cartelera y multimedia del evento|Detail, slug, keyset devuelven mismo ID tras aprobación; Storage permite objeto de demo; sesión autenticada caducada deniega detalle/slug/listado y multimedia|PASS|
|Club y titular|Competidor candidato exacto, registro pendiente con consentimiento|Cruce de clubes denegado; dos conexiones simultáneas, una gana y otra denegada; registro no visible|PASS|
|Organizador|Aceptar inscripción separadamente|Dos registros aceptados mediante adaptador antiguo con trigger nuevo|PASS|
|Titular y oficial|QR, llegada, pesaje, revisión y aptitud|Token incorrecto/sin consentimiento denegado; peso canónico; aptitud previa a revisión imposible|PASS|
|Organizador|Pesaje fuera de categoría aunque reglas propias lo permitan|Peso oficial 72kg frente a reglamento aprobado 68–71: revisión y aptitud denegadas, búsqueda ampliada a 60–80 sin candidato, informe vigente 0; escenario negativo revertido en la base aislada antes del flujo correcto|PASS|
|Organizador|Emparejar solo aptos válidos y conservar propuesta privada|No candidato antes de apto; propuesta por confirmación, replay exacto; promoción directa denegada|PASS|
|Federación|Comunicación simulada aprobada|1 mensaje, 3 entregas y 1 lectura simuladas; nunca envía|PASS|
|Organizador|Informe agregado privado|2 registros aceptados, 2 consentimientos, 2 pesajes, 2 aptos, 1 propuesta privada, sin nombres/tokens ni registros individuales; tercero denegado|PASS|
|Owner y espectador|Revocar política invalida visibilidad y acceso|Detalle/slug nulo, listado vacío, multimedia espectador denegada; organizador conserva acceso operativo; Owner conserva revisión histórica solo con sesión vigente y concesión corta; sesión caducada deniega Storage|PASS|
|Organizador|Revocación invalida aptitud y propuestas anteriores|Licencias y aptos vigentes 0; 2 aptos históricos conservados, ninguno efectivo; ni replay ni propuesta nueva|PASS|
|Titular|Retirada accesible con sesión válida incluso tras revocación|Sesión caducada denegada incluso en consentimiento anterior; retirada conserva historial, propuesta exacta cancelada lógicamente, informe 2 registros, 1 aceptado, 0 aptos/propuestas vigentes|PASS|
|Usuario Android real|Permiso cámara, lectura y PWA instalada|Sin dispositivo físico real|BLOQUEADO (alto para release)|

Las funcionalidades nuevas permanecen desactivadas por defecto. No autoriza producción, no sustituye validación de migraciones contra el esquema real, no equivale a aprobación de federación real, no incluye dinero, correo, contactos, Netlify, publicación ni resultados oficiales. Un resultado de navegador emulado no equivale a prueba del dispositivo Android/PWA instalado.
