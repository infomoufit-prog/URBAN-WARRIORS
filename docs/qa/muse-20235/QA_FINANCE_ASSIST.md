# KOMBAX 20235 — correcciones Finanzas Premium y Assist (revisión, no publicación)

Base producción verificada 20234: `b2e1b60fdff46ce4e604d7d745f2986155c8b732`.
No se aplicaron migraciones, no se cambió main y no se realizaron cobros reales.

## Regresiones focales

- Bloqueo de botones: reproducido en 20234 mediante un cobro puntual sintético, cierre y reconstrucción real de sesión al recuperar el foco. La pestaña Recibos no cambia (timeout 2500 ms). Se conserva la referencia exclusivamente ante una identidad completa equivalente; si cambia algún dato, se vuelve a validar el contexto y actualizan los controles. Prueba Chromium 360, 390, 430, 768 y 1280: recibo PDF, retorno, Conciliar y Cobros puntuales; exactamente una creación y confirmación; degradación del rol deniega controles.
- Anulación motivada (Dirección/Tesorería): usa RPC R264 auditada; histórico sin borrar, importes originales intactos, saldo anulado/exento cero, tanto en fila como nueva proyección PDF. Rechazar una comunicación de pago no anula la deuda. Anular posteriormente una comunicación manual rechazada y documentada es explícito; cualquier pago pendiente/validado, recibo o intento de proveedor bloquea la anulación. Validación terminal no puede revertir un rechazo. Pruebas SQL con definiciones exactas y navegador 5 anchuras; prueba multiconexión PostgreSQL de carrera real pendiente.
- Conciliación: RPC v2 aditiva con efectivo y transferencia, conservando v1. El efectivo no exige referencia bancaria, transferencia sí; pago confirmado e histórico sin contabilizar dos veces. 83 comprobaciones SQL aisladas, repetición idempotente y navegador sintético 5 anchuras. Tarjeta visible pero deshabilitada sin capacidad autorizada, ruta positiva sólo proveedor simulado. No se afirma integración Stripe real: 0 cuentas listas en la consulta de producción.
- Assist: autorización de créditos una vez por cuenta, identidad y rol en el mismo navegador/origen, revocable desde indicador superior. Saldo del servidor real antes de cada gestión y tras respuesta, no saldo fijo inventado; cuando no hay créditos o permisos, no se llama al proveedor. Guía gratuita conserva acceso y no consume créditos. Confirmación de escritura y consentimiento separado de adjuntos conservados. Recarga, cambio de identidad/rol, revocación y almacenamiento no disponible probados en Chromium, ocho idiomas.
- Cuotas recurrentes: motor SQL existente ejecutado en aislamiento con 35 EUR, fecha de vencimiento y regla mensual. Primera ejecución crea una cuota pendiente, segunda no duplica, pausa impide siguiente ciclo, ningún cobro bancario ni recibo; aislamiento de otro club y denegación de actor no autorizado. En producción, global de seguridad y flags por club desactivados, scheduler ausente antes de esta intervención. Se prepara cron diario 05:10 UTC: cero HTTP hasta que el global y las cinco autorizaciones por club estén activas; usa Vault preexistente, una petición por club activo elegible, sin fecha forzada ni pasarela bancaria. No activar estas protecciones sin proceso real de aprobación y verificación operativa. La prueba sintética no prueba ejecución del servicio Stripe ni cron productivo.

## Migraciones de revisión
1. `core_2027_finance_void_history_20235_REVIEW.sql` — proyección histórica del saldo.
2. `core_2027_finance_void_rejected_20235_REVIEW.sql` — anulación tras rechazo manual y cierre de la transición de pago. Guarda hashes exactos y ACL.
3. `core_2027_manual_cash_reconciliation_REVIEW.sql` — lectura v2, compatibilidad preservada.

4. `core_2027_finance_recurring_scheduler_REVIEW.sql` — programación condicionada, sin activar flags; no peticiones ni nuevas cuotas hasta la habilitación aprobada.

Aplicación y despliegue condicionados a autorización de Bryan, comprobaciones de migración, compilación y regresión acumulativa. No Netlify AI, no gasto ni datos reales. Validación física en Android instalado y Stripe sandbox conectado siguen pendientes.
