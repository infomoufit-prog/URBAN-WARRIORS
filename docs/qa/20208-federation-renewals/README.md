# Mi Federación · renovación de licencias por temporada (20208 candidata)

## Flujo y límites de alcance
- Acceso desde Administración federativa con permisos efectivos de lectura + revisión, identidad federativa activa, verificada y sin moderación restrictiva. La flag `federationRenewals` debe permanecer cerrada hasta certificar migración y circuito autenticado.
- Selección paginada y buscable de licencias ya verificadas activas o expiradas, exclusivamente con club activo, relación federativa activa, socio activo y enlaces de identidad exactos. Se sugiere la fecha posterior al vencimiento más tardío de la selección. Lote máximo 100.
- Previsualización de la temporada y vigencia, sin crear licencia; datos bloqueados aparecen con motivo, y el lote debe ser corregido íntegro. Token privado vinculado al actor y entidad, válido 15 minutos. La confirmación explícita comprueba permiso, contexto, fuentes y vigencias de nuevo.
- Confirmación transaccional crea exclusivamente borradores (`draft`, verificación `pending`) sin número, emisión, cobro ni QR. Se conserva la licencia anterior. No se copian documentos privados ni notas históricas. Se utiliza el flujo existente de presentación y aprobación para cualquier emisión oficial; esta función no aprueba licencias, ni altera carnets o Sport ID.
- Duplicados y solapamientos: comprueba registros existentes del mismo titular/disciplina/categoría; protege el propio flujo contra concurrencia, doble confirmación y dos previsualizaciones para la misma temporada. No modifica los RPC históricos de creación de licencias ni promete unicidad global de escrituras ajenas a este flujo.
- Migración `supabase/deploy/core_2027_federation_renewals_REVIEW.sql`, RPC `app_kx_fed_renewals_v1(uuid,text,jsonb)`, dos tablas privadas con RLS sin acceso directo y auditoría en la tabla federativa existente. Sin efectos en producción.

## Evidencia
- 48 comprobaciones en PGlite y 54 en PostgreSQL 17.12 real local aislado (dos sesiones, identificación del bloqueo, mismo token idempotente y distinta previsualización para mismo objetivo deduplicada). Actor autorizado como rol authenticated, acceso directo y anon denegados, perfil moderado, vínculo de titular y relación revocados, fechas inválidas, vista previa expirada o alterada, confirmación atómica y auditoría. Solapamiento rechazado incluso con otra etiqueta de temporada.
- 444 comprobaciones de textos completos (8 idiomas), fechas y selección. Chromium 360/390/768/1280: flag cerrada, selección, revisión de bloqueos, edición, confirmación explícita, reintento con mismo token, cambio de contexto y layout sin desbordamientos. Capturas adjuntas: datos sintéticos DEMO solo en el navegador; ninguna persona o expediente real creado.
- Supabase producción inspeccionado únicamente por metadatos de tablas/funciones: campos y permisos existentes corresponden a la migración. Sandbox `ltsqqpgsjmkyhxtgnsbx` carece de tabla de licencias, auditoría, relaciones y helper de permisos federativos. Por ello no se ha aplicado esta migración a ningún proyecto remoto; requiere alinear schema y retest autenticado real. No se ha ejecutado push ni emitido/cobrado/comunicado nada real.

## Ejecutar local
- `node scripts/test-federation-renewals-isolated.mjs`
- `node scripts/test-federation-renewals-ui.mjs`
- `KOMBAX_CHROMIUM_PATH=/tmp/chromium node scripts/test-federation-renewals-browser.cjs`
- Opcional `KX_EMBEDDED_PG_MODULE=/ruta/embedded-postgres/dist/index.js node scripts/test-federation-renewals-isolated.mjs` inicia un PostgreSQL efímero loopback, nunca un URL remoto.
