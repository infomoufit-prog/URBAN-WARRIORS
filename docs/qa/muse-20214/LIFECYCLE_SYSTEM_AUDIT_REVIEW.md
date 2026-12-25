# Retención v133: auditoría de actor sistema (revisión, no aplicada)

## Diagnóstico live, solo lectura

- El trabajo activo `kombax-data-lifecycle-daily-v133` llama `app_kombax_data_maintenance_v133()` → `app_ciclo_mantenimiento_global_v133()` → `app_ciclo_expirar_club_v133(uuid)` antes de entrar al colector y a la purga. El error de la primera etapa revierte la transacción completa. Hash SHA textual (MD5 de definición de catálogo, usado únicamente como guard de deriva, no cripto): `feaeb79b9427233b22207bd69003187b` para el escritor afectado; wrappers exactos capturados en el fixture.
- Las tres ramas de archivo automático insertan `realizado_por=NULL` (correcto concepto de actor sistema, incorrecta forma de representarlo), pero el esquema productivo lo exige NOT NULL + FK a perfiles. Además, su CHECK solo permite los tres verbos humanos `archivar/papelera/restaurar`, por lo que añadir un UUID ficticio ni siquiera resolvería el siguiente fallo.
- Los triggers de ciclo de los nueve tipos exigen `kombax.lifecycle_gateway=on`; esta protección y RLS de lectura restringida por club permanecen. La función interna continúa sin EXECUTE de anon/authenticated. El wrapper de club autenticado sigue siendo el único acceso de gestores y comprueba su club.
- El RPC de eliminación definitiva existente también intenta escribir un verbo que la restricción anterior rechaza. No se amplía esa acción destructiva en este parche; requiere revisión independiente de políticas y confirmación de producto.

## Solución preparada

Migración REVIEW `supabase/deploy/core_2027_lifecycle_system_audit_REVIEW.sql` y rollback en `supabase/rollbacks`. Aplicación transaccional con límite de lock, preflight de cuatro hashes, FK, CHECK previo, RLS y privilegios. El actor queda clasificado en **usuario** (perfil real obligatorio, FK original intacta, solo acciones humanas existentes) o **sistema** (identificador canónico `kombax.lifecycle.v133`, perfil humano nulo y solo 2 transiciones automáticas no destructivas, con tipos exactos). Se sustituye el NOT NULL no representable por un CHECK condicionado más específico: el NULL no se permite para ningún actor humano ni para acciones no previstas. No crea usuario de sistema ficticio, ni nuevos permisos ni endpoint. No altera filas históricas más allá de asignarles el valor por defecto de actor humano. El escritor usa UPDATE RETURNING seguido de INSERT en la misma sentencia, registra solo filas efectivamente modificadas y reevalúa condiciones en escritura; restaura el gate al salir. No cambia plazos, ni criterios, ni el colector separado ni el cron.

No aplicar automáticamente: el cron existente reanudaría la purga previamente fallida en el próximo tick (02:20 UTC). Una autorización de publicar frontend/carnets/analytics **no autoriza** reactivar sin revisión estos borrados.

## Preflight agregado productivo 25/12/2026, solo lectura

- Auditorías existentes: 2.
- Candidatos a archivo automático: 264 avisos informativos y 1 sesión; 0 papeleras expiradas en los nueve tipos.
- Según los predicados vigentes del purgador, los candidatos a eliminación física del siguiente ciclo, incluyendo las transiciones previstas, son 10 invitaciones históricas y 9 sesiones administrativas expiradas/terminadas. En el momento de la lectura: 0 notificaciones, 0 sesiones deportivas, 0 preinscripciones, 0 desafíos admin, 0 contactos.
- Estas cifras pueden cambiar antes del próximo cron; repetir la cuenta agregada y obtener autorización específica de reanudar política antes de aplicar. No ejecutar purga manual para verificar. No cambiar el cron ni el colector independiente de Owner Analytics.

## Prueba aislada reproducible

```sh
node scripts/test-lifecycle-system-audit-isolated-20214.mjs
```

PGlite 0.5.8 del lockfile, funciones exactas de catálogo conservadas como fixture (incluidas las rutas gestor/cron; la dependencia de purga se reemplaza explícitamente por un marcador inocuo). 53 comprobaciones PASS:
- Reproduce 23502 del flujo anterior y rollback completo.
- Nueve tipos de papelera expirada, actividad de sesión/aviso, protección de aviso accionable, límites temporales, scope propio/otro club y origen del archivo; reintento idempotente.
- Acceso RLS y denegación de RPC global/interno al usuario normal/anon; ruta gestor/cron; registro humano manual y sistema diferenciado; matriz de 13 intentos de actor/acción/estado inválidos y FK.
- Inyección de error de auditoría demuestra atomicidad y no se modifica el estado si falla el registro.
- Rollback exacto antes de emitir filas de sistema; posterior rechazo seguro para preservar la auditoría histórica y no inventar autor.

No se ejecutó el purgador real ni en entorno aislado ni en producción. No se certifica el resto de la política de borrado, ni posibles otras dependencias/errores en producción. La primera verificación del job real deberá limitarse a su estado tras el tick ya autorizado y a los agregados de auditoría/retención, sin volver a ejecutar SQL destructivo. El rollback se niega tras cualquier auditoría del sistema: no se descarta evidencia; si hay incidente, preservar esquema y filas y preparar corrección hacia adelante, con revisión operativa del cron existente.
