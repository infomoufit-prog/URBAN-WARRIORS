# Fase 8 · Events / Showcase · candidato local

Base d7e9937. Preparación aislada, no cierre de fase ni autorización de despliegue. No cuentas/datos reales, transacciones, webhooks reales, Stripe remoto, comunicaciones, Supabase remoto ni push. La prueba de navegador intercepta todas las peticiones ajenas a loopback. Las etiquetas DEMO y los identificadores de ticket/orden son fixtures sintéticos: no sirven para entrar a eventos.

## Hallazgos corregidos
- La prueba de elegibilidad anterior permitía respuestas incompletas/no booleanas por comprobar solamente eligible===false. Ahora se requiere true explícito en ambos módulos; la comprobación de condiciones de Showcase requiere contrato buyerTrust válido (ok=true, policies array). El backend sigue siendo autoridad y las políticas se solicitan una vez con confirmación; no hay aceptación automática.
- Checkout podía navegar a cualquier URL de respuesta y, si el contexto cambió durante un await, abrir una sesión de un contexto anterior. La nueva guardia verifica cuenta, rol, espacio/identidad, ancla del módulo y generación, incluyendo A→B→A; acepta exclusivamente HTTPS checkout.stripe.com/c/pay/<id>, sin credenciales ni otros puertos/hosts. Se comprueba antes y después de la mutación, conserva request ID para reintentos de la misma elección y no considera el pago completado tras redirigir. En Events cantidad debe ser entero válido.
- Wallet Mis entradas, ventas/finanzas de eventos, pedidos/finanzas del vendedor podían abrir datos de una respuesta tardía. Guardias antes/después, cierre y eliminación del contenido sensible ante cambios de contexto; preservan PDF, QR, flujo de devolución, estados y permisos existentes. Reembolsos y cambios de envío no se envían si perdió contexto; una solicitud ya iniciada aún debe conciliarse con el backend. El guard frontend no sustituye permisos ni revalidación servidor.
- No se tocó SQL ni Edge en esta fase: pruebas existentes de reconciliación, reserva, permisos y webhook ya pasan; no se atribuye al cambio frontend una nueva capacidad de pago.

## Matriz de verificación local

| Área | Prueba | Resultado |
|---|---|---|
| Checkout Edge | test-commerce-checkout-edge-isolated | PASS; destino mock, firma inválida, primera delegación, flag y conciliación sin proveedor |
| Events actor/contexto | test-event-exact-actor-isolated, test-event-exact-context-ui | PASS; club/perfil exactos, invitado permitido, otro actor/revocado/baneado denegados |
| Events lifecycle | test-event-lifecycle-recovery | PASS; borrador, enlaces conservadores, cancelación, historial cobros, QR, gratuita, grants |
| Events documentos | test-event-payment-documents-isolated | 31/31; recibo idempotente, conciliación, reembolso, permiso, sin factura fiscal |
| Events acceso | test-event-ticket-paid-access-mode-isolated | 19/19; DEMO, no verificado, revisión manual, consumo previo no QR; gratuita independiente |
| Events settlement | test-event-ticket-reconciliation-guard-isolated | 93/93; modo/cuenta, importe, categoría, reserva, async, duplicado, devolución/disputa y delegaciones |
| Showcase documentos | test-showcase-payment-documents-isolated | 37/37; foto producto, importe, datos autorizados, refund, recibo/draft y PDF |
| Showcase settlement | test-showcase-reconciliation-guard-isolated | 67/67; evidencia Stripe exacta, async/retries, refunds y delegación |
| Showcase reservas | test-showcase-stock-reservations-isolated | 56/56; capacidad, variante, expiración, rechazo, debit exacto y reversión |
| Showcase cadena reserva | test-showcase-stock-guard-chain-isolated | 56/56; PostgreSQL embebido aislado con dos conexiones, contención, mismo pago/debit único, permisos |
| PDF | test-event-payment-documents-pdf; test-premium-commerce-renderers; test-showcase-payment-document-i18n | PASS; A5 recibo horizontal/A4 draft no fiscal, foto/banner/logos, PDF acceso independiente, 248 claves |
| Checkout elección | test-event-checkout-request-scope; test-r280-neutral-account-showcase | PASS; IDs exactos/reintentos, cuenta neutra, edad falsa/malformada, stale confirmación, destino inválido |
| Cartelera y multimedia | test-events-cartelera-p1; test-events-published-media-20200; test-kombax-core-public-media-revocation | PASS; seis assets publicados aprobados, demos de entorno local, exclusión, permisos |
| Entrada gratuita | test-free-event-admission | PASS; entrada y QR independiente de pago |
| Navegación Showcase | test-kombax-20126-r75-showcase-context-separation | 11/11; roles y espacios separados |

Total focal inicial 20 tests: 19 PASS y un harness VM r280 roto por falta de crypto. Corregido harness (webcrypto real, destino Stripe simulado, sin redirect real) y ampliado con negativas: 20/20 focales PASS. SQL y Edge no modificados y se mantienen resultados de base. Tres suites históricas adicionales que no son equivalentes a las reglas actuales fallan: test-kombax-20111-r63-commercial-compliance (aserción de fee siempre cero), test-kombax-20110-r61-payments-commerce (prohíbe application_fee_amount), test-kombax-20110-r62-5-showcase-events-ticketing (antiguo RPC app_kombax_event_ticket_sales_r625). Los archivos Stripe Edge y repositorio que dependen de estas expectativas son idénticos a base d7e9937; no se cambió ningún test para encubrir estas discrepancias. Revisar en gate global conforme al contrato actual y no declarar esas tres suites verdes.

### Chromium / frontend real con transporte controlado
- test-event-payment-documents-browser, test-event-lifecycle-browser-recovery, test-showcase-payment-documents-browser, test-event-exact-context-browser, test-showcase-assist-recovery-browser: 30/30 combinaciones PASS (360, 390, 430, 540, 768, 1280). Preserva 540 histórico, añade 360 y 430. Modal y PDF real sobre canvas; emitir justificante solo confirmación, factura borrador NF, revocación objeto URL; borrador/cancelación con motivo/ámbito; cartel vertical contain, banner diferencia, fechas año, etiquetas KOMBAX/Descubrir; pública Showcase 14 fichas parity, demos informativas, exact/revocación.
- test-commerce-context-browser: 5/5 PASS 360/390/430/768/1280. Formulario de compra Events real bloquea elegibilidad malformada y redirección host falso; ningún transporte real. Mis entradas: formato live únicamente con fixture comprobado y QR sintético, sandbox DEMO sin código válido, no verificado/cancelado/consumido sin QR; banner/logo local realmente decodificado. Clic en imprimir ticket DEMO genera visor PDF real, snapshot mock test_mode y nombre DEMO, cambio identidad limpia canvas/descarga y wallet, lectura atrasada no aparece. Verificación de no overflow y cero page errors.
- Capturas DEMO en commerce-captures; no son prueba del proveedor, escáner real o contenido de producción.

Pendiente: cuenta real autorizada de prueba, seller Stripe sandbox operativo, webhook real de sandbox, conexión y PDF/Storage sobre datos aprobados, móvil físico/PWA instalada, migraciones y gate global por fases. No publicar ni presentar demos como transacciones o carnets reales.

## Regresión PWA y revisión pública
- Hallazgo real: service worker antiguo cacheaba cualquier respuesta con destination=image, incluso media revocable de /.netlify/functions/kx-public-explorer-media-r316 que responde private,no-store. Podía dejar imagen antigua visible offline/después de retirar autorización. Ahora todas las funciones Netlify y peticiones bearer se consultan red sin cache, sólo se almacenan assets estáticos del paquete y se respetan private/no-store/Vary/redirect/HTML fallback y ranges. Conserva CSS versionado para arranque y actualiza cache con marcador de build.
- Chromium real service worker sobre servidor HTTP loopback: carga dinámica revocable, segunda lectura 404 tras revocar, offline denegado para media privada/dinámica, asset público estático sigue offline, cache antigua purgada. PWA R270 31/31 (aserción histórica de build fija sustituida por marcador actual real), R336 VM con cache y auth, public-media revocation SQL PASS. Android instalado físicamente no certificado.
- Producción 25/12 13:24 Madrid, solo lectura: Netlify current 6b2e2bf739df240e48ae361a Ready en main/0a724d8...; GET público portada 200 y enlaces build 20208. Supabase agregado: 3 Connect records, 0 cuentas listas con details_submitted/charges_enabled/payouts_enabled; 0 pedidos Events, 0 Showcase, 0 reembolsos, 3 categorías. No se puede certificar pago real/Stripe sandbox a partir de estos datos. No cambios remotos.
