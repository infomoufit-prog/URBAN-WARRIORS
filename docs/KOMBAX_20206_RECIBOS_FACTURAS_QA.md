# KOMBAX — emisión voluntaria de recibos y factura (apartado 7 actualizado)

Base: candidato acumulativo 20205 recuperado desde sus dos parches verificados y PDF.js fijado por SHA-256; no se pierde el trabajo previo. Producción 20204 permanece sin modificaciones.

## Decisión funcional y fiscal

El registro económico de un cobro y la emisión de un documento son actos distintos. La política voluntaria solo afecta a la emisión de documentos nuevos, no altera importes, movimientos, deudas, recibos ya emitidos ni el historial. El modo sin configurar debe conservar el comportamiento anterior. Se distingue recibo informativo no fiscal, documento borrador de factura y factura formal emitida por un sistema con cumplimiento verificado. No se puede presentar un PDF incompleto ni un borrador como factura fiscal válida. Una opción de interfaz no exime de obligaciones de facturación aplicables.

Referencias oficiales consultadas (24-12-2026): Reglamento de facturación RD 1619/2012 artículo 6, https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696 ; AEAT, contenido de las facturas, https://sede.agenciatributaria.gob.es/Sede/iva/facturacion-registro/facturacion-iva/contenido-facturas.html ; AEAT, requisitos de sistemas de facturación y supuestos aplicables, https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/cuestiones-generales-ambitos-aplicacion.html . No se certifica cumplimiento tributario o de sistemas de facturación; la emisión formal queda protegida hasta confirmar requisitos correspondientes, incluyendo conectividad/registro/rectificación cuando sean exigibles. No se solicitan datos fiscales reales ni se emite dinero o documentos fuera.

## Causa raíz de incompatibilidad

La base existente crea el recibo mediante `trg_emitir_recibo_cuota_pagada` tras el cambio de estado, y cinco funciones de integridad/diagnóstico consideran crítico todo cargo pagado sin recibo. La intervención separa la política de emisión de la contabilidad y utiliza la decisión capturada al completar el pago; si se elige manual o no emitir, la falta del documento no es anomalía. Sin decisión registrada se conserva la comprobación histórica. La migración de compatibilidad compara huellas de las cinco funciones de producción antes de sustituirlas y conserva sus comprobaciones, firmas y permisos; no modifica registros. Las pruebas aisladas verifican que las anomalías antiguas reales y los recibos prematuros siguen detectándose y que otro club queda denegado.

## Resultado club/Assist 13:36 Madrid

- Migración nueva `core_2027_optional_billing_documents_REVIEW.sql`: política por club/categoría, modo automático/manual/desactivado, entrega automática en plataforma o manual, contador anual original y prefijo configurable, vista previa vinculada a estado/pagos/política, confirmación y snapshot privado de recibo. Borrador de factura con datos mínimos revisados, sin numeración fiscal, sin emisión formal ni correo externo. El total y método proceden del registro económico, no se inventan.
- Migración `core_2027_receipt_qa_compat_REVIEW.sql`: exactas cinco funciones de integridad; no se confunde ausencia voluntaria con fallo y no se esconde una anomalía histórica previa. Prueba aislada con ambas migraciones reales y decisión histórica registrada: PASS.
- Assist usa política de club y evita enviar CIF o datos internos al proveedor; ofrece ruta autorizada a revisión. Alumnos/familia consultan recibos emitidos, no un marcador vacío.
- Compilación acumulativa Node 22.24.0: 169 suites PASS, 0 fallos nuevos/0 P2 conocidos en gate, 810 archivos, 504 JS/1455 imports, ocho idiomas, artefacto 20206 sin demos. Cinco pruebas navegador aislado × cuatro tamaños (política/recibos, Assist, finanzas, creación y archivo) PASS. La rama recuperada 20205 inicial también superó sus 166 suites.
- Pendiente publicación autorizada y cuenta/PWA real. No se han ejecutado nuevas migraciones, no se ha enviado correo/documento a terceros y no se ha movido dinero.

## Extensión Marca/Federación

- Política de justificante informativo manual por categoría de ingreso administrativo para titular activo/verificado de identidad exacta, control de servicio y propietario/actor de registro, sin permisos del club ni bypass de soporte. Emisión opcional, plantilla/CIF, confirmación y revisión vigente, numeración anual, snapshot inmutable, no retroactividad ni duplicados. Un aviso explícito distingue el ingreso registrado administrativamente de validación bancaria o Stripe. La anulación conserva el historial, y el borrado físico autorizado de su registro no fiscal conserva la semántica de borrado anterior. No hay emisión de factura formal, entrega externa ni automatización de Stripe para estos perfiles.
- Assist consulta la política por perfil/categoría mediante RPC exacta, no muestra el CIF ni invoca una escritura, y abre las Finanzas de la identidad activa para su revisión. Si cambia el espacio antes de confirmar se cierra, no se emite.
- Migración adicional `core_2027_profile_receipts_REVIEW.sql` preparada, no aplicada. PGlite y navegador aislado verifican roles y cuenta activa, numeración, snapshot, identidad exacta y cambio de contexto.

## Aplicación productiva autorizada — 24-12-2026

Las nueve migraciones fuente se verificaron por SHA-256 y ejecutaron en el proyecto productivo antes del push. Registro Supabase:
- 20261224132559: core_2027_entity_documents_20261224.
- 20261224132612: core_2027_finance_expenses_20261224.
- 20261224132928: core_2027_entity_pdf_index_20261224.
- 20261224141355: core_2027_20206_remaining_six_20261224, transacción atómica que incluye, por orden, profile_documents, grant_checklists, assist_migration_conflicts, optional_billing_documents, receipt_qa_compat y profile_receipts. SHA-256 del SQL compuesto: 6ab5ad7c26777cfa96c9ebef2e952e94648163d9f76f0b455d453f6cd5214394. No reaplicar los archivos REVIEW ya registrados.

Verificación productiva: 18 tablas privadas con RLS habilitada y sin acceso directo anon/authenticated; 38 RPC nuevas con EXECUTE authenticated, sin EXECUTE anon; siete denegaciones 42501 sin sesión y cuatro comprobaciones de Storage denegadas. Dos nuevos buckets privados con límite 10 MiB y MIME PDF/JPEG/PNG/WebP; 14 políticas específicas. Los cinco diagnósticos de recibos respetan receipt_expected; trigger original habilitado, política heredada automática conservada. Recuentos de clubes, alumnos, cuotas, pagos, recibos, perfiles, operaciones y objetos Storage intactos. Sin emisión de documentos, envío de correo, pago ni cambios de datos de clientes por la migración. El frontend de producción permanecía build 20204 y la publicación de 20206 requería autorización separada. No utilización de IA de Netlify.

Recompilación local de recuperación con Node 22.24.0 el 24-12-2026: 170 suites PASS, 0 P2 conocidos en el gate y 0 fallos nuevos; 811 archivos, 505 JavaScript, 1463 imports; artefacto build 20206 y gate legal/R307 PASS. Prueba real de cuenta y PWA instalada todavía no certificada.
