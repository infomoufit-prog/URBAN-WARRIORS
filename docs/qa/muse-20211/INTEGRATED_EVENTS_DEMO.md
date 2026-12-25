# Regresión transversal Federación–Club–Events · DEMO 20211

**No es una certificación de producción.** El recorrido del navegador ejecuta interfaces reales con un único fixture ficticio, identidad activa y transporte controlado en memoria. No conecta a Supabase, no utiliza credenciales reales, no publica, cobra ni contacta con destinatarios. Los tests SQL aislados de cada fase son evidencia separada; no sustituyen una base QA donde todos los módulos se hayan aplicado juntos.

## Ejecución reproducible

```bash
KOMBAX_PLAYWRIGHT_PATH=/tmp/kx-tools/node_modules/playwright \
KOMBAX_CHROMIUM_PATH=/tmp/chromium \
KX_EVENTS_DEMO_REPORT=/tmp/kombax-events-20211-demo-report.json \
node scripts/test-events-20211-demo-flow.cjs
```

Por defecto ejecuta cinco anchos (360, 390, 430, 768 y 1280). `KX_EVENTS_DEMO_WIDTHS=390` permite una comprobación focal. `--strict` impide considerar el informe apto para publicar cuando persisten pasos bloqueados (código 2); un fallo de UI produce código 1. El informe JSON identifica ámbito, paso, esperado, observado, severidad y tipo de evidencia. No reportar "E2E PASS" a partir de este harness.

## Fixture compartido

`qa/fixtures/federation-events-20211.json` es la fuente de identidad, participantes, evento, licencias, afiliaciones y pesos de demostración. `qa/fixtures/federation-events-20211-browser.mjs` implementa un doble de transporte exclusivamente local para verificar la secuencia de acciones confirmadas. Comprueba el actor/entidad exacto, referencia al evento, etapa anterior/revisión y confirmaciones. Los registros de la interfaz son ficticios.

## Matriz de aceptación (criterio estricto)

| Etapa | Identidad | Evidencia válida | Gravedad de bloqueo |
|---|---|---|---|
| Crear borrador federado | Federación | UI + RPC de modelo con ID común. No autoriza publicar | Alta |
| Aval y participación | Federación / clubes independientes | Invitaciones institucionales con confirmaciones por actor; política de aval según SQL real | Crítica |
| Publicación oficial y acceso público | Federación / visitante | Requisitos autorizados, cartelera con idéntico ID, sin bypass | Crítica |
| Inscripción competidor licenciado | Club + titular | Vinculación/licencia/consentimiento/edad/peso verificados; inscripción persistente | Crítica |
| Llegada QR y pesaje oficial | Organizador | Credencial y consentimiento válidos; peso canónico; control deportivo independiente de ticketing | Alta |
| Fight card | Organizador | Propuesta privada desde controles reales, reglas duras, permiso y confirmación; publicación independiente | Alta |
| Comunicaciones | Club/Federación/Events | Borrador, aprobación, simulación de entrega y lectura con destinatarios sintéticos; sin envío real | Alta |
| Informe consolidado | Federación | Informe a partir de la misma base, enlaces trazables, sin revelar rostros/nombres de terceros | Alta |
| Assist/migración | Federación/club | CSV puramente sintético, validación/diff, confirmación y rollback local | Media |

El harness registra como BLOQUEADO la publicación, inscripción oficial, QR físico y el informe consolidado mientras no disponga de un contrato verificable de extremo a extremo. Para ejercitar UI posterior sin falsear la aceptación, el roster sintético se precarga explícitamente y la evidencia se etiqueta **UI / mock / roster precargado**. Una decisión apta en ese fixture no valida licencias reales ni autoriza un combate.

## SQL

Las migraciones REVIEW y sus suites focales deben ejecutarse en Postgres aislado (o PGlite donde aplique). La base de datos de cada suite contiene solo tablas y autoridades de prueba necesarias; no es una copia completa del esquema productivo. Para la certificación integral, desplegar las migraciones ordenadas exclusivamente en base QA desechable y repetir el recorrido sin dobles de transporte, con las identidades y vinculaciones de fixture del mismo evento. No se debe ejecutar ningún comando sobre producción para convertir un BLOQUEADO del informe en PASS.

### Evidencias adicionales reproducibles

- Vista previa de cartelera: el renderer público real recibe un fixture independiente bajo sesión anónima, muestra el mismo ID en `data-kx-content-id`, está rotulado DEMO y no altera el borrador privado. No es publicación.
- Consentimiento: dos titulares en Mis licencias confirman el uso de una licencia sobre sus inscripciones de fixture preexistentes; se puede retirar por separado si la activación general está apagada. No equivale a crear una inscripción desde un club.
- Modo puerta offline: recuento provisional anónimo, sin persistencia nominal ni sincronización automática; se comprueba recarga explícita al reconectar. No equivale a leer un QR en un dispositivo real.
- Informe: la navegación Mis Eventos → Centro del evento → Informes abre el centro R77 existente para el ID común. Adicionalmente, la función real de renderizado R77 se ejecuta offline con el estado sintético del harness, genera A4 de resumen y participantes, verifica metadatos/ID y texto, y prueba que el peso completo se conserva en una columna localizada sin convertir ausencias en 0 kg. No se toca Storage, no se emite un documento oficial; los PDFs llevan DEMO / NO OFICIAL.

```bash
node scripts/test-events-20211-demo-sql.mjs
KX_EVENTS_DEMO_REPORT=/tmp/kombax-events-20211-demo-report.json \
KX_EVENT_DEMO_PDF_DIR=/tmp/kombax-events-20211-pdfs \
node scripts/test-events-20211-demo-pdf.mjs
```

El SQL conjunto ejecuta los archivos REVIEW de modelo 20211 y coordinación sin reemplazar sus RPC, con adaptadores sintéticos del esquema/servicios canónicos previos. Crea un borrador con el ID común, comprueba replay sin duplicado, invita a Norte y Sur, acepta con cada identidad exacta, rechaza a un tercero y verifica que el trigger real impide publicar con evidencia oficial insuficiente incluso cuando la audiencia seleccionada está correctamente configurada. El resultado confirma el bloqueo de la transición, no una publicación. Las pruebas aisladas de QR/control, matchmaking, licencia y comunicaciones se ejecutan adicionalmente por módulo; no se combinan sus éxitos para declarar oficial una inscripción o un combate.
