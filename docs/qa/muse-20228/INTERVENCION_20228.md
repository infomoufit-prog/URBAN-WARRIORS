# Candidata KOMBAX 20228 — 27/12/2026

Base exacta 8273c947f13694a045c8933ab2c73a68f8f47c9c (20227 publicado). Candidata de revisión, no publicación. No cambios de producción, no uso de IA de Netlify, ni dinero real, ni comunicación a clientes.

## Carnet privado del club

Recuperación explícita de logo oficial y selección de hasta tres escudos institucionales en Diseño, accesible desde edición individual. Permite upload JPEG/PNG re-encode, vista ambas caras e impresión. Usa carpeta propia del club en bucket institucional existente y RLS acotada a gestor; el contenido de los escudos no admite sobrescrituras; desvincular no borra el objeto ni altera el logo oficial. En Archivos sin uso, el gestor propio puede confirmar la eliminación únicamente de un escudo dedicado no utilizado ni protegido por histórico, con bloqueo transaccional compartido. Dos carreras concurrentes comprobadas en PostgreSQL 17 loopback; no se ha borrado Storage real. No altera retratos privados, paletas, QR, fingerprint, permisos anteriores. Pendiente aplicar migración revisada y retest en sesión autorizada; no confundir navegador fixture con PWA física.

- Migración `supabase/deploy/core_2027_club_card_crests_REVIEW.sql` con preflight hash template_v1 y card_model exactos y nuevas políticas restrictivas; verificación de permisos y revisiones en fixture SQL aislado.
- Producción consultada solo lectura: 6 clubes activos, 2 con logo oficial; almacenamiento de retratos sigue independiente.

## Showcase

Centro de comprador separado de vendedor, productos y proveedor visibles, consulta privada y cesta local persistente por cuenta, pedidos y seguimiento. Se corrigió incompatibilidad de DTO (`seller_payments_active` vs `seller_account_active`); el backend de pagos, elegibilidad, reservas, Stripe y conciliación permanecen intactos. Se ajustaron controles del modal móvil, estado agotado y método de pago.

12 productos que el catálogo público devuelve hoy son DEMO, todos escaparate, 0 continuables a compra real. Distintivos escaparate/venta/venta pendiente y consulta auténtica sin Commerce añadidos. Migración `supabase/deploy/core_2027_showcase_buyer_catalog_mode_REVIEW.sql` conserva listado anterior, modo público derivado y refuerza consulta ante contenido no disponible sin exigir Stripe. No se convierte contenido de demostración en venta ni se habilita proveedor ficticio. Se añade solicitud formal de transferencia (ficha y cesta), cotización de precio/stock/comisión, aceptación/rechazo por vendedor autorizado, caducidad y cancelación, bandejas comprador/vendedor y auditoría aislada. Migración `supabase/deploy/core_2027_showcase_transfer_requests_REVIEW.sql` con solicitud desactivada por defecto, configuración proveedor vacía y cobro bancario bloqueado. La aceptación no reserva stock ni genera pedido pagado. No se emiten instrucciones de transferencia ni recibo sin integración y conciliación Stripe del vendedor verificado; véase `docs/07_QA_AUDITS/SHOWCASE_BUYER_20228.md`. Compra real Stripe y PWA física no certificadas.

## Assist

El cierre ordinario del chat ya no oculta permanentemente la invitación. Se reinicia el estado ambiguo v1 que confundía cierre con descartar, y se conserva la X explícita en v2: plegado persiste, pulsar avatar devuelve texto y X. Mantiene entrada en flujo autenticado (no cubre CTA), modalidades y aislamiento de identidad. Prueba real en Chromium con transporte controlado en 360×900, 390×844, 430×900, 768×1024, 844×390 y 1280×900. Sin solicitudes de red externas ni escrituras.

## Events

Centro de actividad personal dentro de Events: entradas, favoritos, inscripciones y pendientes. Separado de gestión del organizador, filtros por borrador/publicado/cancelado/historial y acceso a creación o solicitud de servicio según identidad. Conserva QR, permisos, consultar eventos internos desde su ámbito y rutas existentes. Migración aditiva `supabase/deploy/core_2027_my_events_activity_REVIEW.sql` únicamente lectura de actividades de la propia cuenta; eventos privados/no públicos/moderados redactados, sin exponer terceros. Pendiente aplicar migración autorizada y revisar cuenta real. Pruebas SQL aisladas y navegador 6 geometrías, sin red ni escrituras.

## Conocimiento Assist

La regresión acumulativa detectó referencias desactualizadas; se revisaron las fuentes nuevas y se actualizaron las instrucciones de escaparate/venta/transferencia, Events, escudos y cierre de Assist en el corpus local y servidor sin eliminar funciones históricas. 1582 comprobaciones de frescura, recuperación y aislamiento PASS. Si se autoriza el release, sincronizar también las Edge Functions que importan ese corpus (`kombax-usage-help`, `kombax-assist-r38`, `kombax-owner-agents-r105`) respetando su configuración y verificar versión/estado junto a health. No afirmar despliegue actual.
