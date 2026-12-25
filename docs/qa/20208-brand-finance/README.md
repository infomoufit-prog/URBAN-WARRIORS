# Finanzas de Mi Marca · revisión 20208 (no publicada)

## Funciones
- Panel de tesorería privado, integrado en la misma navegación de Marca. Conserva el registro administrativo R120, distingue ingresos/gastos/devoluciones/anulados, calcula saldo solo con movimientos completados y separa EUR/USD/GBP sin conversión ni doble contabilización.
- Filtros de fecha, moneda, tipo, estado, texto literal, categoría y campaña de esta identidad; paginación y totales del mismo conjunto por servidor. Registros con campaña opcional y referencia privada; el informe excluye notas y actores.
- Registro confirmado de movimientos manuales ya recibidos/pagados/devueltos; no conecta ni ejecuta cobros, abonos o reembolsos. Anulación lógica preserva historial; idempotencia y auditoría R120 intactos. Acceso al centro de vendedor Showcase y a las plantillas/justificantes existentes; no hay conciliación bancaria ni agregación automática de ventas.
- Informe privado PDF resumido/detallado con portada, tablas y barras por una sola moneda; detalle máximo 200 movimientos por consulta, filtro obligatorio si supera ese límite. El PDF no es factura fiscal ni sustituye SIF/extracto bancario.
- core_2027_brand_finance_workspace_REVIEW.sql agrega RPC de lectura exacta solo propietario/administrador real con cuenta activa; conserva RLS original. No concede acceso directo a tablas ni cambia estado/pago. Rollout independiente brandFinance apagado salvo configuración específica de entorno certificado; el panel actual R120 sigue disponible mientras esté apagado.

## Evidencia
- 513 comprobaciones de PGlite / PostgreSQL 17.12 aislado, incluye el delegado real R120 del repositorio para crear, repetir idempotentemente y anular un movimiento; asociación de campaña de otra marca rechazada; informes sin datos cruzados, permiso de rol revocado, montos exactos y 8 idiomas.
- Chromium real 360/390/430/768/1280, render de la interfaz, menú contextual único, filtros, previo PDF.js, confirmación y dos llamadas de escritura simuladas únicamente; permiso revocado bloquea envío. Capturas DEMO no contienen datos reales.
- Supabase producción consultado solo por metadatos; remoto de prueba no dispone del esquema base R120/Marca/Federación. El diferencial total es 347 tablas presentes en producción y ausentes del sandbox (170 en public), con 13 tablas exclusivamente de pruebas. Producción 585 migraciones; sandbox 36. La nueva rama de QA sin datos no se creó al cancelarse la autorización. No se puede validar la migración remota ni la ruta real de Stripe o PWA instalada.
- No se ha hecho push, despliegue, cobro, envío de correo, ni cambio en producción.

- Gate final: 214 suites PASS, 0 P2, 0 fallos nuevos; 877 recursos, 562 archivos JS, 1728 imports. Build 20208 y artefacto de producción sin DEMO. Todos los flags nuevos permanecen cerrados.
