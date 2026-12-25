# Fase 1 — Finanzas UX (entorno local, sin producción)

- Un único botón + Registrar con opciones Cobro puntual, Cargo a socio y Gasto según permisos; 4 accesos fijos (listas y secciones existentes): Cobros puntuales, Conciliar pagos, Recibos y facturas, Gastos y presupuesto. Archivo fiscal y Presupuesto separados. Más herramientas conserva accesos anteriores. No se eliminan funciones.
- Nueva cuota recurrente con ejemplo mensual; copias específicas en es/en/fr/pt/it/de/th/fil. Estética uniforme, rojo suave de selección, iconos lineales, controles legibles.
- La vista fiscal limita categorías a facturas, gastos, fiscalidad, subvenciones (según permisos vigentes). Cambio de club invalida lecturas antiguas y formularios nuevos. Portal alumno no obtiene controles de gestión.
- Modal de Finanzas accesible con foco, Escape y restauración del disparador; Assist disponible una sola vez dentro del diálogo, no sobre CTA. No se cambia comportamiento global de otros módulos.
- Fallback sin Premium: cobra mediante los accesos disponibles en versión previa. No inventa wizard de cargo nuevo donde no existe backend para activarlo.
- Conciliar pagos conserva el explorador histórico. Panel manual nuevo es una fase separada; presupuesto anual ampliado también.

## Evidencia
Playwright/Chromium con módulos reales y fixture local aislada, 360/390/430/768/1280: 5/5 PASS; cada CTA abre ruta o formulario, archivo fiscal no incluye documento federativo, botones ausentes o desactivados para rol no permitido, respuesta tardía no cruza contexto, textos ocho idiomas, Assist único y botón enviar alcanzable por hit-test; cero escrituras y cero tráfico remoto. Capturas en finance-ui-captures/.

Focales PASS: navegación Finance layout, club finance analysis, 20080 finance premium, 20082 QA, 20087 explorer, 20088 responsive, phase1 finance scope (17), R80 (9), oneoff view (47).

Regresiones históricas fuera del gate actual con fallos reproducidos sin cambios sobre base 7c90ccf: 20081 (footer worker PDF X/Y), 20083 finance final (indicador seguridad), 20083 context isolation, 20086 (visual PDF), 20089 (literal antiguo de automatizaciones), 20161 R108 (assertion 2 vs 0). No se califican como resueltos. Requieren revisión independiente si forman parte del objetivo posterior.

No se ejecutaron pagos, envíos, migraciones, push ni deploy; tampoco se certifica cuenta real, Android instalada o circuito Stripe. Compilación y gate integrado corresponden a Fase de integración.

## Ajuste de cierre y Fase 2 — panel de conciliación

- Launcher contextual de Assist se oculta mientras su propio panel está abierto y vuelve al cerrarlo. Back y X solo conviven si hay pila de modales: Back retorna a vista padre; X cierra toda la pila. Si no hay padre, Back queda oculto.
- Flag `manualReconciliation` (habilitación depende de migración posterior, fuera de esta rama), panel nuevo en Conciliar pagos y explorador histórico intacto. Cola server paginada, pendientes/confirmadas/todas, referencias comunicada y comprobada distintas. No se conectan bancos. Es obligatorio comprobar el abono, introducir referencia y marcar confirmación explícita. Se comprueba de nuevo estado/importe/contexto antes de escritura. Error de referencia duplicada conserva código seguro solo para las dos RPC implicadas en backend.js; no muestra información técnica del servidor.
- Test browser mock a 360/390/430/768/1280: escritura solo después de confirmación, duplicado no cambia estado, referencia no precargada, payload de las dos RPC, estado programado y pagado sin confirmar, pérdida de contexto deniega, ninguna petición fuera del fixture. El wrapper real backend.writeRpc recibe respuesta simulada del transporte: no hay dinero ni escrituras Supabase. Tras confirmar se refresca la cola; explorador histórico conserva sus controles de actualización y navegación. Las garantías SQL corresponden al agente backend, no a estas pruebas de UI.
