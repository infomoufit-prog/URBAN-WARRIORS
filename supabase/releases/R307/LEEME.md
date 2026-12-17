# Backend R307 ya instalado

Proyecto de producción: `poggsobhtutbuagjiydc`. Proyecto de pruebas: `ltsqqpgsjmkyhxtgnsbx`.

Las tablas, RPC y el bucket privado necesarios para esta entrega ya están preparados. `invite-email` está desplegada como versión 13 en producción, con autenticación requerida.

Este directorio contiene comprobaciones de solo lectura, no una instalación pendiente. No ejecutar el histórico, `db push`, `db reset` ni desplegar masivamente funciones. El histórico de 498 SQL se conserva fuera de `supabase/migrations`, en `supabase/migration_archive/R306_no_ejecutar`, para trazabilidad y ensayos locales desechables. No debe aplicarse a producción. Las migraciones automáticas y las semillas están desactivadas.

Los cambios posteriores a la instrucción de preservar el esquema son acumulativos: nuevos objetos o nuevas versiones de RPC. Se conservaron los RPC anteriores de acceso y búsqueda. La preparación Terminal anterior se conserva como `app_stripe_terminal_sale_prepare_pre_r282`; también existen copias versionadas de aplicación de eventos y asociación de sesión como `app_stripe_event_apply_pre_r307` y `app_stripe_terminal_sale_attach_pre_r307`, restringidas a service role. No se ha eliminado ningún dato, tabla o columna de producción.

No se han habilitado cuentas de cobro, cambiado conmutadores Stripe, ejecutado pagos ni enviado correos externos. No se han habilitado el directorio anónimo, clubes de Grupos ni credenciales de agentes HQ. Se mantiene bloqueada la emisión oficial de licencias.

Las pruebas alojadas usaron datos ficticios en transacciones deshechas. No certifican entrega real de correo, FCM con la app cerrada ni NFC/Stripe físico. Esas comprobaciones requieren sus integraciones y dispositivos.
