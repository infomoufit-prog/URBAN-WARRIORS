# R307 acumulativo — resultado final

**Veredicto: APTO CON CONDICIONES para tu despliegue web manual.** El código y las estructuras de backend descritas aquí están preparados y verificados con el alcance indicado. No se certifican todas las integraciones externas ni se garantiza riesgo cero.

Versión: `2.0.0-rc.13-r307-additive-1`, build **20179**. Se partió del ZIP R306 cuyo SHA-256 era `2af0e4a62b259f72bb58ff15984b7afc2b68010f28b6339586da33653e4ebdbe`. Se conservan el ZIP original, la auditoría y R305 sin modificaciones.

## Qué quedó hecho en Supabase de producción

Proyecto `poggsobhtutbuagjiydc`:

- Registro y desvinculación Android, autenticados y sin acceso anónimo.
- Invitaciones: listado, creación idempotente, ficha previa, claim/finish de envío; `invite-email` versión **13**, con autenticación. Se conserva el contrato anterior de auditoría de correo para compatibilidad.
- Conciliación Terminal: libro de conciliación, pagos parciales, deduplicación, comprobación de cuenta/importe, confirmación y reversos para revisión.
- Tablas y RPC de efectivo/transferencia de mostrador, con confirmación y referencia bancaria.
- Carnets, historial, solicitudes de colaboración y aprobación del titular. Bucket **`kx-sport-carnet` privado**, JPEG, máximo 524.288 bytes. Emisión oficial de licencias bloqueada.
- RPC versionados de vinculación de miembros y búsqueda federada. Los RPC anteriores de acceso y búsqueda se mantienen; el cliente nuevo usa las versiones preparadas y conserva fallback para ausencia del RPC nuevo.
- Copias versionadas, restringidas a service role, de los contratos Terminal anteriores. Se conserva la preparación anterior como `app_stripe_terminal_sale_prepare_pre_r282` y las versiones `app_stripe_event_apply_pre_r307` y `app_stripe_terminal_sale_attach_pre_r307`.
- Healthcheck versión **44**, respuesta real comprobada **HTTP 200, build 20179, db ok**.

La comprobación de solo lectura `supabase/releases/R307/VERIFICAR_R307.sql` devolvió todos los objetos esperados presentes, bucket privado, versiones anteriores presentes y **cero RPC nuevos accesibles a anon**. Las tablas nuevas verificadas tienen RLS. El detalle de las migraciones efectivamente aplicadas está en `APLICADO.json` y en las evidencias.

Grupos/HQ ya estaban instalados. No se habilitaron clubes ni se provisionaron agentes. El directorio anónimo sigue ausente y desactivado. No se modificaron conmutadores/cuentas Stripe, no se realizaron cobros ni se enviaron correos externos. No se borraron datos, tablas o columnas de producción.

## Protección frente al SQL histórico

Los 498 SQL y tres referencias `.sql.min` se conservaron en `supabase/migration_archive/R306_no_ejecutar`, fuera de la carpeta de migraciones ejecutables. Las pruebas locales se ajustaron para leer ese archivo histórico. No se reescribió el historial ya aplicado ni se lo ejecutó en producción.

`supabase/migrations` no contiene SQL ejecutable. `db.migrations.enabled=false` y `db.seed.enabled=false` impiden su ejecución automática en el flujo de branching. Los lanzadores antiguos de despliegue masivo de Supabase se bloquearon; remiten a la documentación de R307. La actualización del repositorio no requiere aplicar SQL.

Desde la instrucción explícita de preservar el esquema se usaron cambios acumulativos, sin eliminar tablas, columnas ni políticas existentes de producción. Las nuevas funciones de acceso/búsqueda tienen nombres propios. Las políticas del bucket se añadieron; no se retiraron políticas previas. Antes de esa instrucción se preparó la conciliación conservando la función antigua y se ensayó en pruebas la ampliación de un CHECK de método de pago para igualar el contrato ya existente en producción.

## Correcciones en el código

- Compatibilidad Android: camino anterior conservado, uso del RPC nuevo cuando el backend está preparado, sin fallback tras un error de permisos del contrato nuevo.
- Operaciones nuevas condicionadas a preparación declarada; fuente acumulativa y backend de esta entrega alineados.
- Corregido el detalle de carnet: `kx_sport_card_extensions_r280` recibe **`p_athlete`**, no `p_id`. Se añadió una prueba que ejecuta la llamada del componente y comprueba el parámetro real.
- Ejemplos solo con habilitación explícita y host local. Eliminadas las excepciones que dejaban pasar productos/eventos demo en el catálogo normal.
- Paquete **`publish`** separado: excluye gráficos demo y sustituye los módulos de datos de ejemplo por colecciones vacías. Los activos Android finales se generan a partir de ese mismo paquete. `dist` queda como material de compilación/pruebas y no se debe publicar.
- CSP generada para el backend del entorno. Las Preview exigen URL/key/web de TEST y rechazan el proyecto de producción o configuración ausente.
- Los lanzadores Netlify antiguos delegan en R307 y publican exclusivamente `publish` tras compilar y pedir confirmación local al usuario.
- Corregidas pruebas desalineadas de recuperación, Android y enlace del módulo de carnets. Las pruebas de linaje verifican versiones acumulativas en lugar de limitarse incorrectamente a R112–R119.

## Pruebas ejecutadas

| Área | Resultado final | Límite |
|---|---|---|
| Node 22.22.0 / build / gate Netlify | **136 PASS, 3 P2 heredados, 0 fallos nuevos** | Las tres excepciones de traducción siguen visibles; la suite estricta no está completamente verde. |
| Compatibilidad | **442 JS, 1.133 imports**, build 20179; comprobación final PASS | No se compiló ni firmó una APK/AAB. |
| Artefacto / seguridad de entorno | PASS | Sin activos demo publicables; histórico fuera de migraciones; Preview cerrada sin TEST explícito. |
| Navegador aislado | PASS en espacios/roles, clases, finanzas, vendedor, ayuda, Grupos y aviso Android | Sesiones y resultados ficticios, CSP local y puertos exclusivos; no es un E2E completo alojado. |
| Mostrador | PASS tras actualizar el fixture al contrato preparado | Confirmación de efectivo, transferencia pendiente y validación única; sin dinero real. |
| Catálogo y detalle de carnet | PASS en Edge; contrato del componente **18/18** | El runner de ventana pequeña se ejecutó con viewport real 496 px; otras pruebas móviles usan emulación 390/320 px. |
| Recuperación | **22 comprobaciones PASS** con API simulada | Sin proveedor de correo ni Auth real. |
| Handler invitaciones | **16 casos PASS** | Proveedor simulado. |
| Recorrido invitaciones | SMTP loopback + SQL persistente PASS | Auth y alta futura final parcialmente simulados; cero correo externo. |
| Android en Supabase TEST | PASS | Registro, reintento, cambio de cuenta, desvinculación y rechazo sin identidad; no prueba FCM físico. |
| Invitaciones en Supabase TEST | PASS | Creación, deduplicación, claim/finish, correo de otra cuenta rechazado, ficha previa activada y creación de invitación futura. Fixtures deshechos. |
| Conciliación en Supabase TEST | PASS con contexto SQL y recibo reales | 15/35, cuenta Stripe incorrecta, reintento, 20/35 y un recibo; transferencia pendiente/validada. No se llamó a Stripe. |
| Carnets en Supabase TEST | PASS | Propuesta de club, aprobación adulta, privado por defecto, visibilidad, escritura de imagen solo del titular, retirada y emisión bloqueada. Fixtures deshechos. |
| Alta/vinculación en Supabase TEST | PASS | Cuenta verificada solicita, reanuda sin duplicar, no obtiene rol antes de aprobar y queda vinculada a la ficha explícita tras aprobación. No prueba el email de alta. |
| Búsqueda en Supabase TEST | PASS de ejecución de consulta de personas | Se comprobó contrato y dependencias; los casos positivos de filtros también se ensayan localmente con fixtures. |
| Edge invitaciones TEST/PROD | OPTIONS 200 / POST sin credenciales 401 | Protección de autenticación; no confirma entrega de correo. |

El staging se preparó con definiciones de catálogos y código, sin copiar filas de producción. Las pruebas alojadas crearon datos ficticios solo dentro de transacciones deshechas. El healthcheck de TEST responde degradado porque ese entorno no replica todo el servicio público de categorías; no se presenta como un staging completo de la aplicación.

## Pendiente de comprobación externa

Entrega real de invitaciones y confirmaciones Auth; recuperación por correo; asistencia completa alojada; FCM con app cerrada; carga y descarga reales de archivos; actualizaciones realtime; NFC/Stripe físico y liquidación real; transporte externo HQ. No se activaron esas integraciones mediante pruebas ficticias.

No se hizo commit/push ni se publicó Netlify. La web actual permanece hasta que hagas tu despliegue manual. Publica **`publish`** y conserva `.git`, credenciales y configuración privada fuera del ZIP/repositorio.
