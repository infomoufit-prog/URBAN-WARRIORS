# KOMBAX 20232 · intervención conversacional y financiera

Estado: candidato de revisión; no se ha aplicado ninguna migración de este candidato ni publicado en producción. Base: 20231, fb7fb1f9957f3b03aa4e4fa67b8d80a47006ee18.

## Objetivo de producto

- Escribir y adjuntar en una conversación única, con preguntas por datos imprescindibles. Sin selector obligatorio de equipo, modo ni formulario y sin enviar al usuario a otro módulo.
- Una ventana legible, ampliable y reversible, en móvil vertical y horizontal, tablet y escritorio. Conservar su conversación al ampliar.
- Asistencia, guía y consulta determinista nativa gratuita, con identidad y permiso comprobados. Gestión con reconocimiento de IA requiere consentimiento, créditos y caso autorizado. Los comandos nativos deterministas no llevan consumo de IA ficticio.
- Propuestas y datos faltantes no se confunden con operaciones ejecutadas. Mostrar revisión, confirmar, validar nuevamente contexto y comprobar resultado del servidor.
- Las fuentes de cuenta son actuales y restringidas al espacio autorizado; una ausencia de fuente no equivale a cero. Memoria de caso autenticado del propio actor: reanudación explícita de referencia cifrada y vinculada al rol durante 72 horas, sin trasladar datos a otro espacio ni sincronización entre dispositivos.
- Retirar marca del proveedor de la interfaz ordinaria sin ocultar costes ni tratamiento de datos que deban informarse.

## Cobertura candidata (condicionada al rol, estado y API real)

| Área | Operaciones de conversación | Límites |
|---|---|---|
| Personas | Preparación de alta directa de adulto ya matriculado, preinscripción pendiente, preguntas y revisión | No crea cuenta, invita ni cobra automáticamente; menores requieren flujo autorizado. |
| Equipo | Invitaciones a club/federación/perfil, destinatario y rol autorizados | La invitación no es acceso activo. Correo solo con confirmación expresa; no afirmar entrega por envío. |
| Entrenamiento | Programar sesión y serie semanal tras confirmación, por roles aplicables | No ampliar permisos de monitor, no asistencia arbitraria. |
| Comunicaciones | Borrador privado de aviso/anuncio/cartel | No publicar o enviar sin contrato y confirmación; borrador no enviado. |
| Finanzas | Cargo a socio, cobro puntual pendiente, regla recurrente inicialmente en pausa, recibo existente, consulta cronológica/por referencia de cargos e informe | No ejecutar cobro bancario, transferir dinero ni emitir factura fiscal no certificada. Reglas no activadas automáticamente. |
| Federación | Borrador de competición soportado, solicitud de licencia de club, revisión de licencia e intercambio bilateral autorizado | No aprobar por otra entidad ni simular licencias oficiales; operaciones sin adaptador quedan no disponibles. |
| Marca y Showcase | Borrador de campaña, ficha de producto con datos y fotografías revisadas | No publicar, comprar, cobrar o activar Stripe por inferencia. |
| Events | Consultas y reportes disponibles según permisos | Creación de evento, inscripciones, check-in y matchmaking son flujos no soportados directamente por estos nuevos adaptadores; mantener módulos existentes sin redirección automática desde Assist. |
| Perfiles | Consultas de visibilidad y datos permitidos | No prometer editar carnet o publicar perfil si no existe adaptador conversacional certificado. |

## Adjuntos

CSV/XLSX, DOCX seguro de texto y PDF con texto seleccionable: lectura y vista local limitada, duplicados, filas incompletas y validación. JPG/PNG/WebP: validación, imagen y previsualización, no OCR local. PDF escaneado o imagen puede requerir análisis de IA autorizado, sujeto al soporte de transporte y crédito. XLS antiguo: conversión manual. No importar en bloque sin un mecanismo autorizado y confirmado; no enviar documentos al proveedor por mera selección. Las instrucciones dentro de un adjunto son datos no confiables.

## Finanzas flexibles

Registrar ingresos y gastos reales con trazabilidad aunque no se genere un justificante informativo, cuando sea admisible. Los cobros puntuales conservan estado, libro canónico e históricos; sin recibo automático no significa sin registro. Emisión posterior explícita si corresponde. Separar registro interno pagado, justificante informativo y factura de proveedor o referencia válida. No declarar IVA deducible sin soporte ni omitir obligaciones ordinarias, ni presentar un PDF de borrador como factura fiscal. Preservar todas las gráficas, balance y documentos existentes.

Requisitos previos al despliegue: validar migraciones `core_2027_finance_document_flex_20232_REVIEW.sql`, `core_2027_assist_recurring_draft_20232_REVIEW.sql` y `core_2027_assist_charge_read_20232_REVIEW.sql` en la base autorizada tras aprobación del responsable; comprobación exacta de grants, RLS, roles y no modificación histórica. Solo después activar las capacidades de producción, no activar mediante una revisión aislada. El calendario de SIF no elimina la obligación ordinaria; no se afirma certificación SIF.

## Catálogo

68 guías existentes + 73 casos especializados (28 nuevos, 45 anteriores preservados) = 141 temas. Fuentes revisadas, herencia de permisos y aprendizaje supervisado; no reutilizar datos privados como conocimiento común. Regeneración no destructiva, sin eliminar los artículos editados previamente.

## Validación

Resultados focales ya obtenidos en ramas individuales: contexto 46 casos; adjuntos 239; equipo, licencia y coordinación, ocho idiomas; finanzas flexibles PostgreSQL aislado y Chromium 390/1280; regla pausada PostgreSQL aislado 18 y conversación financiera Chromium 360/390/430/768/1280. Catálogo 2231 comprobaciones baseline. Los ensayos emplean datos sintéticos, no envíos, pagos, archivos privados ni créditos reales.

Regresión integrada local: 7 suites Chromium, 32 ejecuciones por resolución (incluido 844 horizontal), ocho idiomas, pruebas adicionales de Marca y Federación, PASS. Build 1047 archivos web/dist/Android idénticos. Las pruebas SQL aisladas de Finanzas documentales, recurrencia y consulta de cargos también PASS. Falta CI completa y despliegue. No certificar la aplicación Android instalada ni las pruebas en sesión real hasta observarlas. QA especialmente: mismo periodo y unidad de Finanzas; pregunta compuesta con cargo, homónimos, rol denegado, cambio de identidad/cuenta, reintento sin duplicado, respuesta ambigua, adjuntos hostiles, lectura previa y confirmación, no cerrar ni redirigir. Las capacidades no soportadas deben indicarse como tales.

## Ampliación 27/12, 18:38–19:03 Madrid · candidata acumulativa

Esta sección sustituye las limitaciones funcionales de la tabla anterior donde se amplió la cobertura. Los tests usan fixtures reales de navegador con transporte interceptado y PostgreSQL aislado, no usuarios, dinero ni IA de producción. Cualquier acción no soportada indica ruta protegida o limitación; no se abre otra pantalla por defecto.

- Personas/equipo: alta/preinscripción separadas, edición de nombre/apellidos/teléfono de ficha activa, asignación ámbito, cambio de función de equipo con revisión CAS, invitación pendiente con envío opcional explícito e historial enmascarado. No cambia email de acceso, fecha de nacimiento, tutor ni promueve a un alumno a staff sin aceptación.
- Clases/sesiones y asistencia: grupos autorizados, sesión puntual/serie, asistencia de alumno de grupo y periodo permitido, guardado nativo con readback, detección duplicados. Evento interno en borrador privado y propuesta federada pendiente, no inscripción confirmada. Edición concurrente de evento requiere contrato CAS; no promete edición por chat.
- Comunicaciones: borrador y edición de aviso propio, revisión final, verificación por servidor; cartel público solo si se indica consentimiento independiente de almacenamiento público. Social: borrador de texto privado por actor/identidad, edición CAS y recuperación; foto local no persistida ni publicada.
- Archivo privado de entidad: PDF/JPG/PNG/WEBP/CSV/XLSX, categoría y vista de archivos, confirmación única, reserva, finalización y lectura posterior, sin envío a proveedor; si fallo, estado parcial exacto, sin reintentar automáticamente. XLSX/CSV se descargan, no se ejecutan; límite 5 archivos y 10 MB por archivo. Expediente individual del alumno continúa bajo su ruta y permisos.
- Finanzas: tesorería, cargos en orden cronológico/referencia, pagos/cobros, recibos existentes, informes, presupuesto CAS, gasto interno ya pagado, conciliación con evidencia y validación de cuota comunicada únicamente por personal autorizado. No pagos reales; factura no fiscal en borrador sin lectura canónica independiente se etiqueta como tal. Vistas previas PDF y recibos emitidos verifican identidad/registro. Conserva Finanzas Premium y su historial.
- Carnets, Federación: licencia interna por diálogo, titular exacto, revisión y confirmación, guardado privado y lectura. Sport ID/carnets/fichas/licencias oficiales y trámites no cubiertos indican ruta exacta protegida, no crean credenciales por inferencia ni publican datos.
- Showcase: datos completos del producto por diálogo, fotos antes de revisión y solo upload después de confirmación, escaparate independiente de venta. Consulta de ficha abre hilo exacto tras primer envío y reserva continuidad; cesta vuelve a verificar vendedor, stock, precio, variante y modo antes de pagar. DEMO claramente local y sin contactar vendedores. Producción previa contiene 10 DEMO y cero venta habilitada; no se certifica checkout real.
- Events: grupo privado Organización/Equipo/Competidores/Cobros, aceptación explícita, enlace de evento exacto y acceso desde Mensajería; consultas del evento separadas para asistente con opt-in y edad válida. Activación explícita de organizador elegible mediante nuevo backend, global OFF por defecto, no sobrescribe bloqueo Owner. No enviar mensajes reales ni activar cobros.
- Corpus: 154 temas (68 base y 86 complementos, 13 últimos nuevos; anteriores preservados), 2498 comprobaciones. No se usa un generador que borre ediciones anteriores.

Migraciones nuevas acumulativas pendientes de aplicación y verificación real: flex de documento financiero, recurrencia pausada, lectura exacta de cargos, archivo privado (CSV/XLSX), edición equipo/invitaciones, Social borradores y activación protegida de grupos Events. Edge y flags se activan después de verificación, no por una prueba sintética. Producción sigue 20231. No se ha certificado Android PWA física, proveedor IA real, entrega de email, pagos Stripe ni publicación externa.

Regresión acumulativa adicional: se conservó el contrato de actualización del hilo al cerrar sin pisar otro modal; las pruebas históricas de Showcase verifican ahora el hilo exacto y el control real de disponibilidad de cesta en lugar de exigir navegación antigua. Se corrigió el seguimiento de consultas de sesiones para que un nuevo artículo de asistencia no sustituya el tema de creación de clase; historial acotado y permisos vigentes. Tests focales de estos casos aprobados.
