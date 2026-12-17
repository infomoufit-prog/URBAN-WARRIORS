# KOMBAX R307 acumulativo — build 20179

Esta entrega completa sustituye los archivos de la aplicación en tu repositorio. Conserva su carpeta `.git` y tus archivos locales privados; no subas `.env`, claves de servicio ni credenciales.

## Despliegue web manual

1. Extrae este ZIP en una carpeta nueva y revisa `MANIFEST_SHA256_R307.json`.
2. Copia el contenido de la entrega al repositorio que ya utilizas, conservando `.git`.
3. Usa Node 22. Ejecuta `npm ci` y `npm run release:build` si vas a comprobarlo localmente.
4. Publica tus cambios en GitHub. Netlify debe usar `npm run release:build` y publicar la carpeta **`publish`**. No publiques `dist` ni `web`: conservan material de pruebas y fuentes.
5. Si haces un despliegue local con la herramienta de Netlify, `DESPLEGAR_R307_WEB.cmd` exige confirmación y publica exclusivamente `publish` en el sitio conocido de kombax.es. Los accesos antiguos delegan en ese archivo.

Yo no he modificado tu repositorio GitHub ni he publicado la web. El sitio anterior sigue activo hasta que hagas tu despliegue.

## Supabase

El backend de esta entrega ya está preparado en producción: invitaciones, registro/desvinculación Android, conciliación y ventas de mostrador, carnets y bucket privado, acceso multirol y búsqueda federada. Consulta `supabase/releases/R307/LEEME.md` y su comprobación de solo lectura. **No tienes que ejecutar SQL histórico.**

El histórico se conserva fuera de la carpeta de migraciones ejecutables. Las migraciones y semillas automáticas están desactivadas para que un push no las reaplique. No se han borrado datos, tablas o columnas de producción. Las funciones antiguas de acceso y búsqueda siguen disponibles.

## Cambios de la entrega

- Android mantiene compatibilidad con el gateway anterior y usa el contrato nuevo preparado. El aviso nuevo requiere el servicio completo.
- Invitaciones disponibles sin reemplazar el contrato anterior de auditoría de correo; el Edge nuevo utiliza claim/finish idempotentes.
- Conciliación con pagos parciales, comprobación de cuenta/importe, reintentos y recibo al liquidar. No se activaron cuentas ni conmutadores de cobro.
- Carnets privados por defecto, aprobación del titular y bucket privado `kx-sport-carnet`; corregido el parámetro del detalle a `p_athlete`.
- Ejemplos visibles solo en un entorno local configurado explícitamente. `publish` y los activos Android finales excluyen los gráficos y datos de demostración.
- Una Preview exige configuración explícita de Supabase y web de pruebas (`KX_TEST_SUPABASE_URL`, `KX_TEST_SUPABASE_KEY`, `KX_TEST_WEB_URL`); falla si intenta usar el proyecto productivo o no tiene configuración.
- Identidad de entrega propia: R307, build 20179, manifiesto y SHA del ZIP.

## Límites

El gate mantiene tres excepciones de traducción heredadas y visibles. Las pruebas SQL alojadas no certifican correo externo, FCM con app cerrada, NFC ni cobros Stripe reales. Se mantienen excluidos directorio anónimo, emisión oficial de licencias, activación de clubes de Grupos y agentes HQ.

La entrega permite una publicación manual revisada; no constituye una garantía de riesgo cero ni certifica todas las integraciones externas.
