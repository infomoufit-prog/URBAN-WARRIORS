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
