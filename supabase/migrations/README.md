# Sin migraciones pendientes de ejecutar

El backend R307 ya fue preparado y verificado. El histórico se conserva en `supabase/migration_archive/R306_no_ejecutar` para pruebas locales y trazabilidad; no es una actualización ni un bootstrap autorizado. No ejecutar db push/reset ni el histórico en producción. Las migraciones automáticas y las semillas están desactivadas en config.toml.
