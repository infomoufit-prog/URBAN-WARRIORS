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
