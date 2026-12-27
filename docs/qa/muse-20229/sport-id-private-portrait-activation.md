# KOMBAX Sport ID · retrato privado — REVIEW 27/12/2026

Base exacta 0c49538b1de309cf66cb8479680fa0e328004c71 / build 20228. Rama de revisión, sin autorización de publicación ni activación. La copia mantiene diseño verde oficial, formato 54 × 85,6 mm, QR y PDF; no cambia carnet privado de club ni Descubrir. El nivel 1 sigue automático a partir de 16 años, los niveles superiores siguen en Owner. 16–17 años: foto local temporal únicamente; persistencia 18+ con autorización versionada, nunca publicación de imagen. El titular decide guardar; no se reutiliza el permiso de otro contexto. Si modifica datos de la credencial y cambia revisión, la foto anterior queda retirada por trigger existente; requiere nuevo permiso. La pantalla lo explica. Las fotos no se trasladan a otro perfil o rol.

## Orden obligatorio y reversible (operador, solo después de autorización)

1. Verificar de nuevo el esquema remoto exacto y los 2 overlays originales ya instalados: private_portrait y portrait_account_withdrawal. Bucket `kx-sport-id-portrait-v1` privado, JPEG ≤524288 bytes, versionado DISABLED, RLS de storage.objects y política restrictiva `kx_sid_portrait_v1_no_client` para anon/authenticated incluida. Antes de aplicar, verificar ACL y códigos de funciones actuales; no ejecutar si difieren de los contratos probados. Cualquier otro bucket permanece intacto.
2. Aplicar **core_2027_sport_id_portrait_maintenance_gate_REVIEW.sql** tras ambos originales. Estado inicial: maintenance false, write false, sin cron/HTTP ni activación. Service_role solo APIs exactas; guard transaccional de INSERT/attach, protege también llamadas directas de reserva. Retiro y lectura independientes de salud.
3. Bundle reproducible: entradas `supabase/functions/sport-id-portrait-v1/index.ts` + transport.mjs y `supabase/functions/sport-id-portrait-maintenance-v2/index.ts` + transport.mjs. Solo dependencia externa npm:jpeg-js@0.4.4 fijada; comprobar Deno typecheck/bundle y lock/integridad en entorno de despliegue. User endpoint verify_jwt=true (auth /auth/v1/user y session_id SQL); nuevo endpoint mantenimiento verify_jwt=false **solo ese endpoint** (RSA/JWKS GitHub de origen fijo, issuer, IDs repo/owner, workflow/ref main, entorno, audiencia específica, host runner, tiempo y replay DB; sin CORS y sin claves persistentes). Desplegar ambas funciones sin activar retratos. Mantener `KX_ENABLE_SPORT_ID_PORTRAIT` false durante pruebas. No habilitar ni usar antiguo workflow manual con secreto; el antiguo handler de maintenance responde denegado en la revisión. No usar pg_net/Vault.
4. Integrar tras QA y autorización el segundo paso del workflow ya existente `kx-club-card-portrait-maintenance.yml`. Conserva misma periodicidad y runner, sin checkout ni nueva job programada: audiencia independiente `urn:kombax:sport-id-portrait-maintenance:production:v2`, URL fija proyecto, solo recuentos, sin tokens persistentes. Fallo Sport ID no convierte la primera tarea club en fallida; comprobar health Sport ID de forma independiente. `KX_SID_PHOTO_MAINTENANCE_ENABLED` permanece sin activar hasta autorización del operador; el job acepta fallback manual `project=poggsobhtutbuagjiydc, confirm_cleanup=true, sport_id_only=true` sobre main. Mantener monitor independiente; cron GitHub puede retrasarse. No incrementar frecuencias ni iniciar IA de Netlify.
5. Con aprobación, `select kx_sport_id_private.portrait_set_maintenance_v2(true);` y habilitar variable workflow. Ejecutar uno de los runs autorizados de prueba (no datos personales): probe fijo JPEG 1×1 upload/read/delete, verificar recibo SQL `select kx_sport_id_private.portrait_maintenance_health_v2();` ready=true, zero failed, objeto de probe ausente, evidencia reciente. Si >90 min sin éxito, falla nueva reserva/attach. Lectura y retirada de foto previa siguen disponibles (aparte del kill-switch general de creación/read).
6. Solo entonces verificar acceso real de titular autorizado y retirada, activar `select kx_sport_id_private.portrait_activate_v2();` y entorno `KX_ENABLE_SPORT_ID_PORTRAIT=true`. Para publicación web autorizada: primero `KX_ENABLE_SPORT_ID_PRIVATE_PORTRAIT_WITHDRAWALS_PRODUCTION=true` y después `KX_ENABLE_SPORT_ID_PRIVATE_PORTRAIT_PRODUCTION=true`; generador requiere ambos. La rama no modifica estos valores. QA final debe confirmar ambos junto a release build y la retirada cuenta incluso flag persistencia false. No activar producción sin revisión humana, pruebas de backend remoto / dispositivo instalado.
7. Rollback: `select kx_sport_id_private.portrait_deactivate_v2();` (deshabilita nuevas escrituras), quitar flag persistencia de publicación cuando corresponda; conservar retirada y mantenimiento hasta purgar. No detener mantenimiento mientras existan objetos/retratos pendientes. No revocar ACL ni eliminar datos de titular de forma masiva.

## Evidencias locales, no certificación Supabase real

- SQL PGlite 23/23, schema fixture real REVIEW SQL: service-only, edad 16/17, revocación, retirada después de perder edad/perfil, CAS, cierre al cambiar revisión/rol, aislamiento, guard OFF, recibo y activación, salud stale, no detener mant. con objetos. No se usó PostgreSQL nativo de dos sesiones en esta intervención.
- Edge transport 12/12 real codec JPEG pin 0.4.4 y mocks Auth/RPC/Storage: valida bytes, versión explícita y readback, mantenimiento stale, retiro por cuenta flag off, epoch, revocación, límites y EXIF eliminada. RSA OIDC 68 assertions firmadas por clave sintética y mock JWKS/Storage; audiencia club rechazada. Scripts Python exactos de los dos pasos 6/6 cada uno; no red.
- Chromium real, 360/390/430/768/1280: persistir y reabrir, PDF real, QR original, foto no arrastrada a otra identidad, 16/17 local-only, bloqueo de guardado por salud, relectura y retiro; cuenta/rol ABA bloqueado; retirada independiente flag off 5/5, roles personales 5/5. Fixture simula RPC, no certifica dispositivo físico ni storage remoto.
- Verde, diseño club 13 colores intacto y R307 PASS. Node JS/TS syntax PASS. Compilación local sincronizó 1002 archivos y legal gate PASS; release gate se detiene por evidencia secreta acumulativa previa al diff, que debe regenerarse al integrar todas las ramas. Deno no instalado: bundle/typecheck exacto y Edge remoto pendientes antes de activación.
- Ninguna modificación main/producción ni Netlify. Branch context ignora builds. No PR/deploy preview.

Comandos focales:
```
node scripts/test-sport-id-private-portrait-isolated.mjs
node scripts/test-sport-id-private-portrait-transport.mjs
node scripts/test-sport-id-portrait-maintenance-oidc.mjs
python3 scripts/test-club-card-portrait-maintenance-workflow.py
python3 scripts/test-sport-id-portrait-maintenance-oidc-workflow.py
node scripts/test-sport-id-private-portrait-browser.cjs
node scripts/test-sport-id-portrait-withdrawal-browser.cjs
node scripts/test-sport-id-v4-personal-roles-browser.cjs
node scripts/test-sport-id-design.mjs
node scripts/test-release-safety-r307.mjs
```
