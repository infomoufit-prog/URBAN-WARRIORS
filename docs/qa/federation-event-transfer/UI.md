# Interconexión inscripciones Federación / Club — candidato separado
## Alcance e integración
Base d904001; este cambio no modifica producción ni constituye publicación 20209. Implementa un flujo con referencias a inscripciones existentes; no replica fichas, no registra automáticamente, no envía mensajes, no publica ni cobra. El Club selecciona candidaturas únicamente devueltas por el servidor con vínculo exacto (inscripción Club confirmada / inscripción Events elegible). La Federación lleva propuestas institucionales agregadas; las inscripciones directas nominativas preexistentes y autorizadas en el mismo evento están separadas. Transmisión nominativa no habilitada.

Entradas: Federación → Competiciones (evento exacto) / espacio organizador Events; Club → Federaciones y licencias; detalle Club de evento con conexión aprobada R261. No añade accesos rápidos al inicio. Asistente guiado, contextual, local y gratuito: checklist, foco y orientación; no selecciona, llama GPT ni envía datos. Coordinación reutiliza el canal de relación existente solo cuando autorizado, sin escribir mensajes.

Dependencias: RPC app_kx_fed_event_transfer_v1 y protección legacy + app_kx_event_connection_participants_scoped_v1, preparados por agente backend. Requiere migración, comprobaciones de permisos y configuración de despliegue. Los flags federationEventTransfer y federationEventTransferWithdrawals deben estar ambos activos para aprobar/enviar; retirada/historial funciona de manera independiente. federationEventLegacyScopedRead activa lectura R261 exacta después del guard SQL, sin habilitar transferencias. Con flag desactivado se anuncia consulta pendiente de protección, nunca se vuelve a RPC nominal antiguo. Los flags/config los integra root, no este commit.

## Controles
- Actor exacto, generación de contexto, rol club coherente, relación y evento UUID exactos.
- Respuestas validadas por modelo; no nombres de club/otras identidades en bandeja agregada. Historial retiradas oculta candidatos y recuentos retenidos, incluso en época anterior.
- Confirmación explícita de selección, versión opaca de cada fuente, revisión esperada; UUID de petición permanece estable ante resultado incierto. Recepción verificada exacta incluyendo terminal oculto tras retirada.
- Transporte RPC acotado: refresca sesión, vuelve a verificar actor/contexto, token congelado, una petición sin reintento automático incluso 401. Cambio A→B→A también invalida; elimina únicamente capa propia y no muestra respuestas tardías.
- Legacy scoped lectura: club propio, organizador solo agregado incluso doble papel (seguridad servidor pendiente de integración). No demuestra permiso servidor por lógica frontend. No cuenta histórico como vigente.
- 8 idiomas, estados y errores accionables; no exposición a GPT, no exportación de datos.

## Evidencia local
- Node test-federation-event-transfer-ui.mjs: PASS validación de modelo, scope, source_version, receipt, redacción y 576 textos (72×8).
- Chromium test-federation-event-transfer-browser.cjs: PASS 360/390/430/768/1280 con fixture aislada y fetch interceptado. Clics Club → selección → vista previa → confirmación; prueba de fuente modificada → recarga; cuenta intercambiada durante fresh y A→B→A sin despacho; 401 sin retry automático, retry explícito misma key; Federación → Competiciones → agregado y directos separados; aprobación explícita; historial redacted y cancelación con flags de envío activos; retirada habilitada sola; actor equivocado y permiso denegado; respuesta tardía/capa ajena; legacy independiente con actor exacto y no request deshabilitada.
- Regresión Chromium test-federation-competitions-browser.cjs y test-federation-workspace-browser.cjs: ambos PASS 360/390/768/1280.
- No datos reales, ningún cobro, publicación, email, push, migración ni despliegue. No certifica E2E Supabase real, compatibilidad tras integración de backend ni PWA Android física. La prueba SQL/contrato corresponde al agente backend; el gate de release y activación a root.
