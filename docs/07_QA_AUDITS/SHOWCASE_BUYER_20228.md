# Showcase comprador · recuperación 20228

Base: 20227 (`8273c947`). Auditoría de producción de solo lectura el 27/12/2026: RPC de catálogo r335 devuelve 12 fichas, 12 DEMO, 0 `can_continue`. La política vigente exige no contactar, comprar ni añadir estas fichas al carrito. No se convierte contenido de demostración en una oferta real ni se activa ningún vendedor. La apertura de producto auténtico sigue comprobando visibilidad pública exacta, detalle autenticado y vigencia; los servicios conservan su circuito de consultas.

## Reparaciones

- `app_showcase_commerce_details_v259` devuelve `seller_payments_active` desde `kombax_marketplace.seller_ready_r627`. El comprador sin embargo comprobaba `seller_account_active`, ausente en el DTO. Ahora se mapea exclusivamente `=== true`; un valor ausente o falso sigue bloqueando checkout. La validación de servidor permanece intacta: edad, condiciones, vendedor, modo Stripe, stock, reserva, webhook y conciliación.
- Espacio de compra visible en catálogo autenticado, con cesta, pedidos/seguimiento, consultas y guardados separados del centro vendedor. Ficha con vendedor, consulta privada y perfil público si disponible, opciones de compra y condiciones de métodos de pago. Botones siempre accesibles dentro del modal adaptativo incluso en horizontal.
- Cesta persistente local identificada por cuenta, con protección de cambio de contexto e imposibilidad de heredar el contenido global v2 de un titular desconocido. La cesta queda disponible en el mismo navegador/cuenta al volver; no prometer sincronización entre dispositivos. No se limpia por iniciar el pago.
- La compra sigue usando `stripe-checkout` y las puertas de pago autorizadas, jamás el flujo de cuotas de club. Seguimiento, incidencias, justificante verificado y PDF se conservan en `renderOrders` y `showcase-payment-documents`.

## Transferencia: límite explícito

El Edge de checkout llama a `app_stripe_payment_method_gate_internal_r80` con método `card`, contexto `showcase_checkout`. No hay máquina de estados de transferencia por pedido de Showcase ni conciliación de esa forma de pago. `pagos.metodo='transferencia'` y SEPA del club pertenecen a otro dominio. La ficha permite preguntar al vendedor de forma privada sobre disponibilidad de transferencia; ese mensaje **no es pedido, reserva, instrucción bancaria ni pago validado**.

Para un circuito real de transferencia se necesita una política de método del vendedor con elegibilidad verificable y ámbito del proveedor; cotización y reserva de stock de vencimiento compatible; intento y pedido `pending_transfer` con referencia idempotente no reutilizable; instrucciones bancarias privadas al comprador autorizado; declaración de pago del comprador separada de conciliación/validación del vendedor o proveedor; webhook/evidencia de abono, cancelación por vencimiento, liberación de inventario y devolución; auditoría y RLS de ambas partes; documento de cobro exclusivamente tras pago comprobado; prueba aislada de duplicados, concurrencia, límites y privacidad. No emitir ingreso/recibo por el mensaje de consulta.

No se ha aplicado migración, activado medios ni creado pagos en producción. QA local usa fichas sintéticas y transporte simulado. No certifica Stripe Connect del vendedor, movimiento de dinero, ni PWA instalada física.

## Ampliación: escaparate frente a venta

`app_kx_public_showcase_browse_v2` añade un único enum no personal al listado público r335: `demo`, `info`, `showcase`, `sale`, `sale_pending`. Es una clasificación informativa, no una autorización de checkout ni publicación. Sigue usando r335 como filtro exacto y el gate de vendedor real; las fichas venta sin stock/cobro/precio quedan pendientes, no se muestran como disponibles. Se conserva r335 y el frontend solo usa su fallback si la nueva RPC no existe; no se deduce disponibilidad de pago con datos ausentes.

La ficha real de escaparate permite consulta privada sin Commerce/Stripe; se explicita en editor/gestión. Se conserva el control de seguridad de producto exigido al publicar, que no es el alta del vendedor ni la activación del medio de pago. El alta de nueva consulta ahora exige cuenta no anónima, publicación vigente, proveedor publicado, producto permitido sin ocultación de moderación, información válida, no DEMO/QA. Servicios profesionales siguen siendo consultables. No altera conversaciones existentes.

Migración candidata con guardas de hashes exactos de las dos funciones existentes; test PGlite 22 PASS desde las definiciones reales, incluyendo escaparate sin pagos, venta pendiente, venta lista, DEMO, stock cero, futuro, ocultación, seguridad, borrador, permiso anon y servicio. Las pruebas Chromium añaden apertura y consulta de escaparate, ausencia de botones de compra y cesta, consulta de transferencia y persistencia, y distinción pública sin sesión. Sin cambios en producción.
