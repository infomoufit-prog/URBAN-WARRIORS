# Candidato KOMBAX 20208 — 24/12/2026
Base de producción observada: `eb6a3a3416689a102025c0a83f7296af5d757d9b` (20207). Esta rama es local: no se ejecutó push, migración, despliegue, cobro ni comunicación externa. No se usó IA de Netlify.

## Cambios acumulados
- Cobros puntuales de alumnos y externos, disponibles hoy o posteriormente, efectivo y transferencia confirmados por el club, enlace y QR de tarjeta, recibo automático/manual, PDF privado A5 y borrador A4. Historial y balance de ingresos confirmados. Cliente externo por enlace privado; el aviso del cliente no prueba pago.
- NFC nativo en sandbox preparado con exclusión de Checkout/cancelación y confirmación por webhook. No se activa en producción. SEPA puntual solo diagnóstico de elegibilidad: no se autoriza el débito sin consentimiento específico y verificación del proveedor.
- Showcase: documentos de comprador/vendedor con instantánea de producto y fotos, conciliación de Stripe y reserva de inventario exacta antes de checkout. La reserva expuesta solo se libera con evidencia del proveedor, no por el mero reloj del cliente.
- Events: justificante y borrador, logo/banner/cartel, ticket PDF y acceso con modo/evidencia de pago; DEMO sin QR válido, reembolso/disputa y capacidad protegidos, categorías R266 y reintentos idempotentes.
- Se preservan permisos exactos, RLS, funciones históricas incluidas, catálogo de ayuda y ocho idiomas. El PDF fiscal oficial SIF, hardware NFC y avisos físicos Android no están certificados.

## Orden de revisión/migración (NO ejecutar sin autorización)
Todas en `supabase/deploy/`, inicialmente en proyecto aislado. No usar la carpeta de migraciones históricas.
1. `core_2027_oneoff_collection_REVIEW.sql`
2. `core_2027_oneoff_card_checkout_REVIEW.sql`
3. `core_2027_oneoff_finance_projection_REVIEW.sql`
4. `core_2027_oneoff_native_terminal_REVIEW.sql`
5. `core_2027_oneoff_native_projection_REVIEW.sql`
6. `core_2027_oneoff_sepa_eligibility_REVIEW.sql`
7. `core_2027_showcase_payment_documents_REVIEW.sql`
8. `core_2027_showcase_reconciliation_guard_REVIEW.sql`
9. `core_2027_showcase_stock_reservations_REVIEW.sql`
10. `core_2027_event_ticket_reconciliation_guard_REVIEW.sql`
11. `core_2027_event_ticket_paid_access_mode_REVIEW.sql`
12. `core_2027_event_payment_documents_REVIEW.sql`

Los guards fallan ante drift de fuentes y no infieren modo Stripe de históricos. Guard webhook en este orden: nativo, cobros puntuales, Events, Showcase stock, Showcase reconciliación, legado R267. Revisar primero el estado de cada cuenta conectada y cualquier reserva abierta; no sustituir funciones si hay cambios posteriores. Revisión de hash real de función de Finanzas confirmada con lectura de metadatos: a0911bc46e20bc108f733c39b3393d51. El preparador de categoría R266 existe en backend.

Después de aplicación y verificación de RPC/RLS, desplegar Edge Functions `stripe-checkout`, `stripe-refund`, `stripe-webhook`, `stripe-oneoff`, `notification-dispatch` y health, conservando copias de versiones anteriores. `stripe-oneoff-native` se mantiene sandbox-only y no se habilita en producción. Prueba separada de cuenta, monto, modo y eventos firmados antes de activar. Mantener `KX_ENABLE_ONEOFF_COLLECTIONS` false hasta validación; frontend por defecto false, activación explícita de publicación `KX_ENABLE_ONEOFF_COLLECTIONS_PRODUCTION` únicamente tras backend validado. Entorno preview con proyecto no productivo requiere flag específico. Sin publicación automática de flags.

## Verificación focal
- SQL cobros + native/proyección: 83 controles; puente 13; UI 44.
- SQL Showcase documentos 37, guard 67, stock 56 y cadena v1+v2 56; Events documentos 31, conciliación 93 y acceso pago 19.
- Navegador real Chromium con servidor simulado: cobro/cliente/alumno/QR en 360/390/430/768/1280; PDF Events y Showcase en 390/540/768/1280. No representa checkout Stripe real, PWA Android física ni emisión fiscal.
- No informar cierre de publicación hasta compilación final exacta, control de seguridad, sandbox Stripe (incluido webhook) y confirmación de Bryan.

## Verificación Postgres sandbox real (no producción)
Proyecto KOMBAX-PILOTO-SANDBOX, vacío de clubes, socios, pedidos y cuentas conectadas. Se aplicaron y comprobaron collection, card_checkout, native_terminal, native_projection y sepa_eligibility. La colisión temporal de versión del registro del proveedor en native_projection se resolvió comprobando la función/trigger ya instalados y registrando la comprobación por separado; no se repitió la creación. Siete tablas privadas con RLS activo y sin acceso directo anon/authenticated. RPC internas solo service_role; invitado con token inexistente no accede. Cero cobros/intentos creados. La copia sandbox no contiene showcase_order_items ni la RPC de informe fiscal, por lo que las migraciones dependientes de esos módulos no se aplicaron allí. No se repitieron migraciones antiguas ni se clonaron datos reales.

## Resultado de compilación local
Node v22.24.0, flags de producción iguales a Netlify, sin habilitar cobros puntuales ni native. Suite de publicación: 200 PASS, 0 P2, 0 fallos nuevos; 851 archivos sincronizados, 539 JS, 1600 imports locales. Adicionalmente se ejecutó el nuevo test del handler Edge real aislado: categoría UUID exacta, reserva de Showcase, webhook con firma HMAC, rechazo de firma inválida y conciliación aun pausando la creación. El artefacto `publish` informa build 20208 y excluye demos, sin tocar alojamiento. Main remoto y sitio público seguían build 20207. No certifica proveedor, dispositivo ni esquema productivo migrado.
