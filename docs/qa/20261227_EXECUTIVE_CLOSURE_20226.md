# KOMBAX 20226 · Cierre técnico CEO

Base acumulativa: `0a4f44250612f2694686ea2e8555139c39d6d55b` (CI 52035529383, browser + isolated SUCCESS). Producción anterior: `80479d312a997c3a233f8cf2c0f8c1ae33077260` (20224). El vídeo autorizado 123392.mp4 se mantiene en `web/assets/brand/kombax-corporate-123391.mp4` (derivado 960×540 H.264, 16 segundos, sin audio, SHA256 8dd6a414dd6eab4f0244011ea5267eddb80b2e6ef7c3119f459aa1d905e78d32). No se altera el diseño Sport ID verde.

## Migraciones aplicadas y verificadas antes de publicación

| Migración | Versión Supabase | Evidencia |
|---|---|---|
| `kx_20226_student_payment_communication` | `20261227001104` | Declaración titular/tutor sin autoaprobación; 35 pruebas aisladas. |
| `kx_club_card_persistent_portrait_v1` | `20261227002134` | Implementación base; bucket privado, emisión persistente cerrada. |
| `kx_sport_id_personal_only_v1` | `20261227002140` | Sport ID personal independiente. |
| `kx_20226_hq_grant_lifecycle` | `20261227012049` | Guardas fuente exacta y readback; status RPC solo authenticated, helper privado; 5 anchos Chromium. |
| `kx_20226_club_card_portrait_manager` | `20261227012434` | 114 SQL/transporte JPEG; tabla permiso y uploader independiente; foto persistente aún OFF. |
| `kx_20226_club_card_onboarding_photo` | `20261227012513` | 63 SQL, 218 UI, 5 anchos Chromium; RLS y sin DML directo, retirada autenticada independiente. |

Ninguna de estas migraciones concede permisos a agentes sin cuenta verificada, registra cobros reales o publica fotografías privadas. Las pruebas aisladas usan únicamente datos sintéticos. Las comprobaciones de navegador de HQ y onboarding no certifican una PWA Android física ni sesión de terceros.

## Autorizaciones

El adulto titular o tutor verificado puede registrar en la vinculación permisos diferenciados para foto privada, impresión e intención de imagen pública (adulto). No se presume que la matrícula permita publicación de retratos. Se conserva la vinculación incluso al retirar esos permisos. No se convierte la foto privada en avatar ni se publica en el QR. El gestor puede reutilizar autorización documental específica vigente y no repetir el permiso en cada operación.

## Límites de certificación

La activación del almacenamiento privado requiere evidencia real de mantenimiento y purga; no se certifica con una simulación. La prueba local de Chromium Headless Shell no incluye H.264; el MP4 exacto debe probarse con Chrome en CI (la candidata base ya superó esa prueba). Stripe Connect y PWA Android física conservan su propio estado de aceptación; no se procesó dinero real. IA Netlify: 0.

## Cierre backend federativo y mantenimiento · 02:30 Madrid
- `kx_20226_club_card_portrait_maintenance_gate` (20261227012919) aplicada. Bucket exacto 524288 B JPEG privado sin versionado, política restrictiva válida; mantenimiento habilitado, foto OFF hasta prueba real. Edge `club-card-portrait-maintenance-v2` v1 ACTIVE con verificación OIDC propia, solicitudes anónimas HTTP401; `club-card-portrait-v1` v2 ACTIVE mantiene gateway JWT y rechaza falta de autorización HTTP401. 121 SQL/RSA/metadata y 6 pruebas workflow aislado PASS. El primer workflow de main debe completar una subida, lectura y eliminación de un JPEG técnico de 1 píxel no asociado a usuarios, con ausencia comprobada, antes de habilitar cargas.
- `kx_20226_federation_card` (20261227013008) aplicada. Tres tablas RLS; acceso directo authenticated denegado, gestión auth sí/anon no, verificador QR solo veredicto; prueba QR desconocido `{valid:false}`. 70 SQL, 8 idiomas y 5 resoluciones Chromium con PDF real y QR decodificado PASS. Cero licencias verificadas y vigentes en producción; no emisión artificial.

## Mantenimiento real OIDC · 27/12 02:44 Madrid
El primer push de main `f27a7c8` superó la CI completa 52038648953 (302 suites sin P2/fallos; navegador PASS), pero el mantenimiento real 52039468500 devolvió HTTP403 sin iniciar ninguna operación. GitHub documenta tokens con `nbf` 600 segundos anterior a `iat`; la corrección `77843ec` acepta únicamente ese margen documentado, conserva la caducidad máxima de 600 s y todos los claims de identidad, y solo registra categorías estáticas de rechazo. Verificación local posterior: 135 pruebas SQL/RSA/metadata PASS. Edge mantenimiento v2 desplegada, reejecución job 160905517839 SUCCESS, SQL `ready=true`, `last_probe_success=2026-12-27T01:44:18.942986Z`, `last_failed=0`, `pending_purge=0`. El probe técnico de subida, lectura y eliminación real se completó sin usar una foto de usuario; la habilitación de escritura permanece condicionada al despliegue frontend Ready. Este ajuste es exclusivamente backend y no cambia los activos del despliegue frontend f27a7c8.

## Validación de pagos · 27/12 03:29 Madrid
Cinco intentos desde Android devueltos HTTP400/P0001 por `LIFECYCLE_GATEWAY_REQUIRED`: `validar_pago_cuota` provocaba el archivo automático de avisos de revisión en el trigger privado `kombax_payment_validation_notification_sync_r117` sin el marcador local requerido. Migración `kx_20226_payment_notification_lifecycle_guard_fix` (20261227022925) aplicada y verificada. El fix abre y restaura el marcador exclusivamente dentro del trigger, restringe el archivo a las claves exactas de dirección/secretaría/economía del club y pago, y conserva `app_guard_ciclo_v038`, `validar_pago_cuota` y el wrapper de autorización sin modificaciones. Test aislado reproduce el rollback original con guard real y luego verifica pago validado, avisos archivados, claves ajenas intactas, permisos no relajados y recibos automáticos/manuales. No se validó ningún pago real en nombre de un usuario. El club puede reintentar sin desplegar frontend. Ajuste únicamente backend y prueba; conservar el despliegue frontend 20226.
