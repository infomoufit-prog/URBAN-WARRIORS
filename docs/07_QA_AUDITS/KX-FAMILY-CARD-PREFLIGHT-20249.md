# Carnet familiar: preflight de producción (solo lectura)

Revisión de catálogo del 31/12/2026, sin acceder a nombres, identificadores, JWT ni registros individuales. PostgreSQL 17.6; sesión de inspección `postgres` con BYPASSRLS. No existe todavía `kx_family_card_private`; 0 funciones y 0 triggers con el prefijo familiar. 2 vínculos de tutor, 1 relación adulto/club distinta elegible actualmente, 0 relaciones huérfanas. No se han creado carnets.

Dependencias existentes: `auth.users` y `auth.sessions` pertenecen a `supabase_auth_admin`, RLS habilitada, sin políticas públicas ni SELECT/UPDATE para anon/authenticated; `postgres` tiene TRIGGER. Las seis tablas públicas (clubes, perfiles, miembros_club, socios, tutores_socios y kombax_account_private_r117) son tablas reales, propietario postgres, RLS habilitada, columnas y tipos requeridos presentes; la tabla de límite de solicitudes también es privada, RLS habilitada y sin acceso anon/authenticated. Las funciones privadas de tarjeta existentes tienen ACL exclusiva postgres y search_path vacío; actor/sesión se obtienen de claims del middleware Auth, no de parámetros aportados por cliente. Se revisó el cuerpo: edad 18–120, cuenta confirmada/no anónima/no eliminada/no bloqueada, session_id UUID de auth.sessions vigente y mismo actor, club activo, rol Dirección o miembro activo con coordinación autorizada, socio vigente con fecha de alta/baja/edad y acceso activo. El token contiene 64 hex; límite de verificación 60/minuto por actor/club.

Huellas SHA256 de `pg_get_functiondef` leídas del catálogo (no datos de cuenta):

| función | SHA256 |
|---|---|
| adult_account | bb91911f260ff8cc0e0c2f862b0031ad6567d7d1e3da39d96e837e1a0e5de4a4 |
| account_valid | 8864632b5abdd085c0806c5120bde049a95191e4c55bc4aee113f54eb01ca485 |
| today | 910ca15574ad9084a2e10b89fdd92ea5c99731747e513131fa28caefaadffa0c |
| lock_active_club | 7050cbe937a4045429691be158441773d7c25bf08a8b4961da3a0e7ff526516b |
| lock_manager | 7992e458162bfbee2d01e9aa2369304cbd91e935559616d37bd304f100d6339f |
| manager | 1eac2e7b8bd7caea13cbcc335a4308af6c01cebcc7cb4112340a0ce5546e66d2 |
| member_valid | 9e21912bcee9029d39fed58b7b2099469de239e6e81d74d793b19744ae60efa8 |
| new_token | 2da0f86ea9c87bc6b294fc98a6b3ddcad4d4960ceab92892c6f5d5d845456dab |
| rate_allow | 36c84ba77a5a0d8c97984b6472422388812d43afdfb030bc5c61585852f4802c |
| require_live | f88bdc1dec467d668e672a19f61d7c595de46ad39f8ff3be74a1c33bafb40e3e |
| require_live_write | 6f9f12ffcfb76f04029c217545ed6c7fc31ac7e0ea7c45c32af5526433b5d0f3 |
| session_valid | 5421c5aaa2372f85a60cd4f86810f391419730ecfa5d628af41bb38210e8b621 |
| auth.uid | 7c1ff2ecbe653c9358b3115a2607db9573f88a2944ae4eca9e296a89cc5186a7 |
| auth.jwt | 7ce3ad8fb99f7ad5f5cd869fbd5479a6325e9444da472c26394cfa66c83b2d11 |

## Secuencia de operador, no ejecutada

1. Repita preflight inmediatamente antes de autorizar la ejecución. Exija auditoría independiente, revisión de triggers de Auth/roster y pruebas PostgreSQL de concurrencia, RLS y roles; restaure staging sintético sin PII. Revise permisos de navegador físico en PWA/Android, impresión física y verificación privada manual. No cambiar el lector general ni confundir esta muestra con carnet vigente.
2. Con autorización explícita, instale el script de revisión completo en una única transacción del método de migración autorizado. Compruebe `SELECT enabled FROM kx_family_card_private.config WHERE singleton;` = false; 4 tablas con RLS, solo seis RPC públicas ejecutables por authenticated y funciones/esquema privado inaccesibles. No otorgar permisos a anon/service_role. Verifique 0 credenciales generadas y que los RPC privados no exponen nombres/identificadores infantiles.
3. Publique frontend manteniendo `familyCard20249:false`; el adulto/gestor elegible ve muestra DEMO sin validez, sin RPC real. Tras auditoría independiente y GO explícito para el alcance **manual privado**, ejecute primero `supabase/deploy/core_2027_family_card_20249_MANUAL_ACTIVATION_REVIEW.sql` sin modificarlo (dry-run y ROLLBACK), lea el resultado y compruebe gate false. Solo después de nueva verificación y aprobación explícita para activar, cambie exclusivamente el marcador dry-run por `approved-manual-private-20249-concurrency-pg17.12` y el ROLLBACK final por COMMIT en una copia revisada, no en la rama. El script comprueba 12 huellas de funciones existentes, auth.uid y auth.jwt, propietarios, ACL/RLS, fuentes, 6 RPC/7 triggers y directorio privado vacío; bloquea exclusivamente la fila de config con timeout 3s y exige exactamente una fila actualizada. Relea gate y haga pruebas de muestra y flujo manual privado. Cámara/impresión/dispositivo físico quedan para aceptación real posterior; no se certifica hardware por las pruebas de navegador. No toca plan de club, permisos, Stripe, menor, lector público ni otros flags.
4. Parada de emergencia reversible: `BEGIN; UPDATE kx_family_card_private.config SET enabled=false WHERE singleton AND enabled; COMMIT;` (transacción aislada, no coger locks de otros objetos); frontend vuelva a flag false/demo. Las mutaciones y la verificación toman FOR SHARE de config, por tanto la parada espera operaciones en curso y rechaza las posteriores. Confirme estado false y respuesta no disponible. Conserve tablas/auditoría/credenciales; no eliminar ni reemitir masivamente. Si se requiriese revocación total permanente, nueva autorización y estrategia auditada; no confundir pausa temporal con revocación individual. No aplicar rollback destructivo a Auth o tablas existentes.

## Resultado de concurrencia local

PASS, PostgreSQL 17.12 desechable en loopback, dos conexiones separadas. 76 comprobaciones (12/12 huellas iguales a producción, más dos Auth exactas y pruebas de ejecución del guard); espera de bloqueo observada para segunda emisión (conflicto de revisión, una sola credencial), presentación/revocación (ambos QR rechazados), y emisión/deshabilitar (parada espera y operaciones posteriores rechazadas). Las consultas de observación de locks usan rol de administrador local, nunca el RPC de negocio. La PWA física, el despliegue integrado y la autorización explícita siguen pendientes.
