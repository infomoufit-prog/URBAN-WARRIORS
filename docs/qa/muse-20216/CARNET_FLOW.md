# KOMBAX 20216 · recorrido de carnets sin fricción

Base producción: 63613533a6861f086d2064b4ce897b0f6310efaa (20215). Rama de revisión, no publicar hasta autorización.

## Cambios
- Club privado: dos acciones principales, Crear carnets y Diseñar plantilla. Comprobación QR se encuentra bajo un desplegable independiente sin mezclarse con la emisión individual o diseño. La plantilla se guarda para futuras emisiones sin necesitar alumno ni QR. Se mantienen trece paletas, logotipo, vista previa marcada y control de revisiones.
- Lista: emitir o consultar requisitos por alumno; pantalla de alumno única, matrícula preseleccionada si solo existe una, descripción del consentimiento del adulto/tutor y actualización. No muestra una exigencia de escaneo antes de emitir. El consentimiento no se sustituye por autorización del gestor.
- Backend (REVIEW, no aplicado): `core_2027_club_card_flow_status_REVIEW.sql` añade únicamente estado derivado de elegibilidad a la lista existente, sin devolver fecha, cuenta ni datos adicionales sensibles. Guarda hash exacto de la función anterior y privilegios. No modifica emisión, RLS, edad, revocación, retirada, QR ni retrato. Compatible con cliente anterior; cliente nuevo tolera ausencia de campo sin convertirlo en permiso.
- Se preservan Sport ID físico y carnet digital Descubrir con sus QR independientes. La QR de club debe permanecer privada; la foto local continúa desactivada en producción.

## Evidencia
- SQL aislado: 336 aserciones PASS y 59 contratos RPC/DTO. Incluye acceso inactivo, fecha inválida, alta futura, otros clubes y anónimo denegado.
- UI/modelo: 17.450 comprobaciones y 152 de acceso/ruta en 8 idiomas. Browser renderer fixture marcado DEMO no válido: 360, 390, 430, 768 y 1280 PASS. Verificación secundaria, estado accionable, ausencia de emisión mientras bloqueado, diseño y paletas persistidas, control QR, impresión con vigencia, retirada y cambio de contexto probados. No se usaron datos reales ni se contactó a terceros.
- Sport ID y carnet digital: ejecutar pruebas focales existentes; fuente de esos módulos no se modifica.
- Pendiente: ejecutar la puerta de release completa, aplicar la migración en Supabase solo con la autorización de siguiente publicación, probar la cuenta demo realmente vinculada y consentida en PWA Android; no afirmar emisión real hasta confirmarla.
