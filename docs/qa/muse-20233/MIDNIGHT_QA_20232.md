# QA nocturna: incidencias KOMBAX 20232

Base publicada: `099064e1c18046e098e8e84b3cd9110c4e9af2c1`. Revisión segura; ningún cambio de producción ni real money.

## Evidencia recibida en HQ (declarada por tester, no certificación independiente)
- 27/12 22:31 Madrid: batería 20232, navegación y datos financieros/club de lectura, PDF de recibo renderizado: PASS declarado. Emisión de carnet, correo, adjuntos guardados, compras y cobros no ejecutados por alcance.
- 27/12 23:13: alta demo 19→20 e invitación pendiente; activación sin email error genérico, falta selección de tarifa/grupo/rol. Aceptación de segunda cuenta/Sport ID bloqueada.
- 27/12 23:13: Showcase consulta DEMO local correctamente visible; no aparece en Mis consultas/Mensajería. DEMO no es un mensaje real al vendedor. Cesta/seguimiento/Stripe bloqueados. Assist guía genérica con pregunta larga sin texto exacto.
- 27/12 23:28: evento demo 0 EUR, QR y solicitud/revisión de ticketing. Venta interna/no botón comprar con Connect sin completar; no se certifica una compra gratuita.
- Bryan 23:13–23:15: flujo carnet club confuso al guardar/revocar/confirmar/matrícula, carga de retrato confusa, PDF/impresión junto a guardar; Assist móvil tablas poco legibles y rotación no adaptable.

## Criterios de aceptación
1. Carnet privado: selección, foto y vista previa, guardar/emitir según estado, PDF/impresión junto a guardar, QR legítimo, revocar secundario, permisos intactos, persistencia y error seguro.
2. Assist: preservar todos los datos, formularios y confirmación; vertical/horizontal y opción ampliar el mismo chat; no perder contexto, no cargos de IA.
3. Invitaciones: mensajes accionables, tarifas/grupos/roles únicamente bajo autorización nativa y contrato; no inventar correo enviado.
4. Showcase/Events: distinguir DEMO, consulta real de vendedor, venta o escaparate; no relajar Stripe, edad, roles ni publicación; evidencia explícita de bloqueos.

## Estado
En revisión; pruebas y commits se añadirán únicamente tras ejecución. Android instalada, correo real y Stripe no certificados en esta fase.

## Primera ronda (rama segura)
- Showcase: aviso explícito DEMO temporal, lista real sin alteración; contrato reserva gratuita separado de Stripe y acceso visible desde gestor. PASS 19 comprobaciones cesta, test reserva gratuita, 7 anchos Showcase y 5 anchos mensajería integrada con transportes aislados. No compra real.
- Assist: tablas Markdown válidas en fichas accesibles (texto literal, HTML hostil no ejecutado), diálogo adaptable a orientación, conserva conversación, borrador, adjunto y confirmación; PASS 6 anchos conversación + 6 archivo privado con rotación en Chromium aislado. Manifiesto no bloquea orientación; Android físico no disponible. Pregunta larga genérica no reproducible sin texto exacto (solicitado a Muse).
- Invitaciones: CTA Añadir correo y activar, requisitos concretos de adulto/tutor, ocho traducciones y control de cambio de cuenta/club. RPC existente no permite enviar tarifa/grupo/rol arbitrario; matrícula/preinscripción y Equipo son accesos válidos. PASS del test de activación Node y entrada nativa Alumnos 5 anchos, casos sin correo, conflicto, actor obsoleto y un único envío simulado. No entrega correo real ni aceptación segunda cuenta.
- Carnet club: foto preparada sin subida hasta Guardar; vista previa, guardado junto a Imprimir/PDF, matrícula única preseleccionada, renovación/revocación secundarios, confirmaciones para cambios delicados y estado explícito si diseño guardó pero retrato no. El servidor almacena hash del QR, no se puede recuperar el token original tras recarga; preparar nuevo QR requiere confirmación y deja inválido anterior, no reemite carnet. No se modifican permisos ni Storage. Chromium integrado 360/390/430/768/1280 PASS con matrícula única automática, fallo parcial de guardado de foto, recarga, QR, PDF y controles de acceso.
- Build de revisión sincronizado: 1071 archivos idénticos web/dist/Android. Conserva número 20232 hasta coordinación con siguiente publicación para no pisar trabajo de rendimiento separado.

## Regresión de cambio de día
La CI en UTC encontró dos discrepancias de fixture al cruzar la medianoche de Madrid (colección `current_date` y alta de socio `current_date+1`). Los cuatro fixtures financieros y el helper de base aislada ahora fijan explícitamente la zona de negocio Europe/Madrid en cada conexión de prueba; no se cambió una RPC/política/migración de producción. Reproducido con TZ=UTC durante la hora de diferencia: 32 pruebas SQL aisladas sensibles a `current_date` ejecutadas, 32 PASS. Se conservan las aserciones, incluido rechazo de matrícula futura. La regresión acumulativa completa sigue siendo el criterio de publicación. La revisión de navegador anterior exacta (e67b827) pasó. Los scripts históricos fuera de la batería vigente no se usan como certificación; se encontraron tres fallos de aserciones históricas de rutas/compatibilidad (fuera de la batería vigente, no certificados), un import local histórico no disponible y una prueba integrada que exige PostgreSQL real de dos conexiones; no se eliminaron ni se modificaron sus expectativas.

La CI e832981 confirmó navegador PASS y encontró dos fixtures financieros antiguos fuera del helper común (`tests/oneoff-native*-isolated.mjs`). Se reprodujo el desajuste de fecha de las colecciones y se fijó Madrid en sus sesiones aisladas; 83 + 65 aserciones PASS con host UTC en la hora de diferencia. No cambia ninguna operación real, ni se alteran aserciones.

## Seguimiento de invitaciones del 28/12 01:06 Madrid
Producción: 2 invitaciones de alumno con rechazo definitivo, 2 de equipo con error; 0 sellos de envío entre estas cuatro. Resend recibió las llamadas de Supabase y devolvió 422: validación del destinatario de ejemplo no admitido (dos logs correlacionados con hora de creación); dominio kombax.es verificado, envío habilitado. No se reenviaron correos. En revisión se distingue rechazo definitivo del alumno de pendiente y error registrado del equipo de envío no confirmado, sin exponer destinatario ni cambiar estados. Las direcciones de prueba oficiales solo validan integración, no recepción de cuenta real. Se añadió el caso de regresión al gate y se revisó el índice de fuentes de Assist (154 temas preservados) tras los cambios UX; 2498 comprobaciones PASS.
