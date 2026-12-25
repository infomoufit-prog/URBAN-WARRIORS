# KOMBAX 20212 — revisión previa a la publicación (solo DEMO)
Base 20211 restaurada exactamente desde respaldo Git, commit f13d287b8b997dea49a8c9480f7e8b2acf43132c, árbol 54adb0ad56896df85a0f1c80caf21c806d9d2e63. La nueva rama local review/muse-20212-official-events acumula los cuatro cierres solicitados. No se toca main, Supabase remoto ni Netlify, sin dinero real ni contacto a personas reales.

## Qué se ha implementado
1. Publicación federativa: política deportiva, categorías/edad/peso, evidencia privada y control de validez, autorización institucional, revisión Owner AAL2 por otra identidad con acceso registrado a los documentos, oficiales acreditados que aceptan explícitamente. Publicación separada y voluntaria; revocación/expiración o cambio material impide publicación o nueva visibilidad pública sin eliminar historial ni ejecutar devoluciones.
2. Inscripción de clubes: participación vigente, cupo, afiliación y licencia exactos, cuenta de titular adulto vinculada al miembro activo; propuesta privada y confirmación explícita de titular, inscripción canónica pendiente, aceptación separada del organizador. Sin duplicidades, datos de relaciones retiradas enmascarados, permiso de sesión vigente, retirada independiente incluso con combate ya activo (no se borra historial; consentimiento se retira de inmediato). Un combate privado propuesto generado queda cancelado lógicamente al retirar.
3. Control QR deportivo: permiso de cámara al pulsar, lectura local sin guardar imagen ni código, confirmación online por credencial y evento exactos; código de entrada no equivale a carnet. Modo manual y offline provisional conservados. Encabezado de producción sigue denegando cámara; solo preview aislada con flags explícitos permite cámara propia, nunca micrófono o geolocalización. El nuevo worker usa distribución jsQR 1.4.0 fijada por SHA y licencia Apache-2.0, sin red externa.
4. Informe de competición: recuento privado autorizado para organizador principal; dos formatos PDF premium, vista previa, revisión de cambios antes de descargar, agregados sin PII, vigencia de licencia/aptitud separada del histórico, propuestas privadas actuales frente a invalidadas, comunicaciones simuladas distinguidas. No es acta arbitral, certificado médico, licencia, resultado o factura fiscal.
5. Matchmaking: control apto vigente, pesaje oficial y auditoría exacta, documentación, consentimiento y licencia actuales obligatorios en federados. Evidencia por revisión, revocación invalida propuesta y bloquea reuso/publicación automática.

## Evidencia focal y conjunta
| Bloque | Pruebas |
|---|---|
| Publicación | 48 aserciones PGlite y 48 en PostgreSQL 17.12 loopback con SQL real de modelo, coordinación y publicación; RLS de reserva/evidencia privada, acceso por sesión, revisión AAL2, aceptación oficiales, publicación, revocación y bloqueos de DTO/medios/listas. |
| Inscripción y consentimiento | 103 PGlite y 107 PostgreSQL 17.12 reales de fixture policy; roles, sesiones, afiliación, cupo, carrera de dos sesiones, titular, retirada, club redaction, combates y repetición segura de migración. UI en 5 anchuras. |
| QR deportivo | 11 PGlite y 13 PostgreSQL 17.12 (2 sesiones de revocación); Chromium 5 anchuras con QR real rasterizado, vídeo de cámara emulado, worker de lectura real y 10 casos adicionales permiso/denegación/identidad/retirada/offline/cierre. No es cámara física. |
| Matchmaking | 79 PGlite y 79 PostgreSQL 17.12 aislados: incluidos los 43 previos, peso oficial fuera del rango de la categoría aprobada aunque se amplíen reglas manuales, rechazo de aptitud no vigente, licencia/consentimiento retirados, peso y revisión stale. |
| Informe | 71 PGlite + 71 PostgreSQL 17.12; 696 textos de 8 idiomas; Chromium 360/390/430/768/1280, render PDF real A4 resumen 1 pág, detallado 4, actualización y segunda confirmación si cambia la fuente. |
| Integración conjunta | PostgreSQL real aislado con las migraciones REVIEW sin modificar, adaptadores explícitos de prerequisitos legacy y mismo UUID de evento. 14 etapas PASS, 1 BLOQUEADO (Android físico). Incluye dos clubes, alta canónica obtenida por RPC y no precargada, dos sesiones, consentimiento, publicación previa controlada, control y pesaje oficial, propuesta, DEMO comunicación, informe agregado, revocación y preservación de historial. |

## Regresión integrada en interfaz
100 PASS y 0 FALLO en 360/390/430/768/1280; 5 BLOQUEADO (la misma prueba física Android en cada ancho). Fixture de interfaz real y transporte controlado, mismo evento y audiencia pública prevista que la prueba SQL, registro no precargado. Matriz UI_COMBINADA_20212.json con identidades, pasos y esperado/obtenido; SQL_COMBINADO_20212.json confirma los 17 SQL exactos por SHA y 14 pasos PASS. Capturas de 390/1280 en captures/integrated, PDF renderer local del DTO exacto del escenario en examples.

## Protección y regresión
La revisión independiente identificó puntos de alto impacto y exigió correcciones antes del cierre: detalles de miembros revocados, retirada con combates, JWT revocado en RPC históricas, acceso privado de evidencia por sesión, DTO directos y nueva firma de media tras retirada de publicación, aptitud y candidatos desactualizados en informe/matching. La ayuda conserva 113 temas y 1.552 comprobaciones de fuentes/permisos contextuales; R79 y runtime registran cero textos sin cobertura, ocho idiomas. Pruebas focales y SQL combinado acreditan estos contratos en un entorno local con actores sintéticos; no acreditan un esquema Supabase alojado completo ni dispositivos reales. Las URL firmadas ya emitidas pueden seguir válidas hasta expirar según su TTL original; la nueva creación debe quedar bloqueada tras revocación.

## Orden de migraciones 20212 (REVIEW, no ejecutar en producción)
Aplicar previamente el estado 20211 y verificar sus contratos originales de afiliación, coordinación, modelo/visibilidad, consentimiento de licencia, control deportivo, matcher, comunicaciones, lifecycle y credenciales profesionales R118/R120. En ensayo aislado:
1. supabase/deploy/core_2027_federated_publication_20212_REVIEW.sql
2. supabase/deploy/core_2027_event_license_live_session_20212_REVIEW.sql (después de control deportivo).
3. supabase/deploy/core_2027_event_club_registration_20212_REVIEW.sql
4. supabase/deploy/core_2027_event_sport_apt_policy_20212_REVIEW.sql
5. supabase/deploy/core_2027_event_matchmaking_control_20212_REVIEW.sql
6. supabase/deploy/core_2027_event_matchmaking_policy_20212_REVIEW.sql
7. supabase/deploy/core_2027_federated_competition_report_20212_REVIEW.sql
Control de aptitud: 14 fases de PostgreSQL real integrado, 13 fases PGlite de revisión independiente, peso oficial 72kg fuera del rango aprobado 68–71 denegado incluso con reglas manuales 60–80, decisión histórica separada de efectiva. El artefacto preview aislado generado localmente pasó la comprobación de Permissions-Policy camera=(self), geolocation=(), microphone=() y noindex. El nativo preview queda sin conexión Supabase ni cámara. No hay nueva migración para la cámara: usa el contrato SQL seguro de control deportivo ya presente. Las tablas privadas y RPC deben permanecer con flags false, grants explícitos y RLS. El orden definitivo se verifica con la prueba SQL combinada y los hashes del archivo de evidencia.

## Pendiente indispensable antes de autorizar producción
- Probar el mismo código y las migraciones en instancia Supabase de prueba con esquema completo autorizado, sin activar flujos en producción.
- Probar PWA Android instalada real en el dispositivo: autorización de cámara, escaneo de un carnet DEMO físico, confirmación online, retirada mientras se lee, botón de cancelar, cambio de identidad y desconexión. En navegador virtual se prueba software, no sensor/permiso real Android.
- Revisar la evidencia reglamentaria por autoridad humana; un archivo cargado o un fixture no demuestran seguro real, titulación o validez legal. No publicar un evento real sin esa evidencia. No activar producción mediante modificaciones de flags de prueba ni crear PR remoto que dispare un deploy-preview sin autorización.
