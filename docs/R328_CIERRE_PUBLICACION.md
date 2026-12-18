# R328 cierre acumulativo · control de publicación

- Fuente base: GitHub `b3ad1c96f50a2788138e3582a207c282cbc480ff`. La revisión desplegada antes de este trabajo era R327 (`a319411`, Netlify `6b2592850024a411acf3e9de`).
- Cambios de cierre: invitaciones R329 con aceptación explícita y filtro de cuenta eliminada; no mostrar totales personales en perfiles o áreas de organización; compatibilidad de claves del adaptador de Events; almacenamiento privado y gateway R330 de imágenes en grupos generales, sin activar ningún club.
- El bucket de Events `kx-private-event-media-r322` ya existía en producción. No duplicar, recrear ni ensanchar sus permisos.
- Bucket nuevo solo para imágenes de grupos: `kx-group-images-r313`, privado, máximo 2 MiB, salida WebP, acceso directo de navegador bloqueado. R330 primero debe validar la configuración y crear la política restrictiva; el gateway es una operación separada. No ejecutar el SQL histórico R313 ni una tanda de migraciones archivadas.
- Push Android: producción ya tiene los RPC de alta del dispositivo y liberación comprobados por catálogo. No reaplicar. Esto no demuestra entrega real ni que todos los chats produzcan avisos.
- Mantener desactivados los adjuntos de grupos privados R329, Events multimedia general, voz y automatismos de push de mensajería hasta comprobar sus contratos y que exista la autorización operativa correspondiente. No confundir activación de infraestructura con permisos de producto. No falsificar recuentos en bandejas sin estado de lectura.
- No usar entornos de prueba alojados. Verificación local con datos ficticios. Tras aprobación y preparación, comprobación no destructiva de la revisión exacta en producción.
- Antes de habilitar un club: cerrar conservación, moderación, borrado de cuenta/club y reconciliación de huérfanos. El gateway de grupos base no acepta IDs de conversaciones R329. Activar Netlify/Supabase y cohortes reales son decisiones por separado.
- Orden propuesto: cerrar compilación y QA en local; empaquetar el candidato con SHA; pedir a Bryan aprobación del commit, push, SQL exactos y activación; comprobar SHA remoto y estado del despliegue. Antes de pasar a main, confirmar el SHA base y la versión de recuperación. Restaurar Netlify no restaura Supabase.
- No hay autorización implícita de publicación. No reemplazar el repositorio a ciegas: integrar una revisión acumulativa, preservar cambios ajenos y nunca hacer force push.


## Paquetes SQL revisados por separado

1. `STAGED_showcase_history_r329.sql`: requerido **antes** del frontend 20191. Agrega historial moderno con columnas cualificadas y conserva el RPC anterior. El error 42702 fue reproducido con la definición R58 en PostgreSQL local; la versión nueva protege los permisos y conserva el límite de 300.
2. `STAGED_private_club_rooms_r329.sql`, `STAGED_private_club_candidates_r329.sql`, `STAGED_private_club_blocks_r329.sql`: R329 aditivo, en ese orden, con lista de clubes habilitados vacía. Conservar visible_author de R299 y no habilitar reportes sin inbox moderador. El bloqueo sí tiene flujo privado y pruebas locales.
3. `r330_group_image_bucket_REVIEW.sql` y `r330_base_group_image_gateway_REVIEW.sql`: primero el almacenamiento vacío, luego el RPC interno sin habilitar ningún club. Comprobar catálogo y grants después de cada operación si se autoriza.
4. `r330_event_media_reservations_ADD_ONLY.sql`: límite reservado antes de Storage en Events; mantiene el bucket existente. El frontend y el handler de medios siguen apagados. Reconciliación manual acotada y aprobada antes de un piloto: esperar fin de la reserva y máximo de ejecución, verificar que no hay post vinculado, eliminar solo el objeto exacto mediante Storage, y verificar ausencia antes de liberar su reserva. Nunca borrar directamente filas de storage.objects.
5. `STAGED_showcase_buyer_unread_r329.sql`: opcional y separado. No aplicar para publicar el historial, no activar ni mostrar recuentos hasta su integración. No hay contadores globales de Events o de grupos en este build.

## Reproducción del build desde GitHub

La copia limpia de `b3ad1c9` detectó que el identificador de versión de Android todavía marcaba 20189. Se añadió una sincronización del identificador activo por el mismo paso que actualiza HTML/PWA/health. No se modifican los marcadores históricos ni se relaja la prueba.

