# Carnet privado de club — fondo adaptable a su paleta

Cambio solicitado por Bryan al cierre de F8. Base `efa1e46`, sólo render/edición, **sin migración SQL**: se mantienen los dos campos HEX versionados, autoridad de club y revisión esperada; ningún nuevo permiso, vínculo, QR público o cambio en carnet deportivo digital/Sport ID.

Los colores de entidad de la revisión inicial, o los elegidos explícitamente por el gestor para una nueva revisión, alimentan el **fondo real de ambas caras** (degradados con los dos tonos y trama, no rayas sobre fondo negro fijo), paneles internos y acentos. Tres presets cómodos: Petróleo/plata (#127a73/#c4d5df), Azul noche/cian (#193b86/#18c8e5), Borgoña/champán (#8c2447/#d3ad69). Se conservan edición HEX propia y estilos diagonal/clásico/minimalista. Los colores exactos quedan persistidos; la presentación ajusta exclusivamente brillo (mantiene componentes relativos/hue) con luminancia de fondo ≤.072 y bandas ≤.085 para preservar contraste de microtexto. Bordes muestran color de marca sin afectar texto. QR permanece negro/blanco, logo y foto de la revisión autorizada no se modifican. Frente y reverso comparten la paleta e invierten dirección visual.

La selección de preset o modificación de campos **no escribe**: desmarca confirmación, previsualiza cambios y sólo la confirmación de Guardar diseño crea revisión en RPC existente. Persistencia/relectura exacta de ambas HEX validada. Las tarjetas emitidas conservan plantilla versionada; no se regenera una emisión ni rota QR al cambiar borrador. Sin efectos en titular/consentimiento, foto local, revocación, protección de datos, visas Owner.

## Evidencia
- 4685 assertions Node: 17×17 pares HEX (incluyendo blanco/negro, primarios/saturados, casi blanco/negro y presets) comprobados para todos los tonos resultantes contra microtexto #c1cedf, contraste mínimo ≥4.5:1; sanitización, modelo/autoridades, retrato y ocho idiomas.
- Dos ejecuciones de la regresión Chromium completa en 360/390/430/768/1280 PASS. Tres paletas aplicadas al fondo CSS computado de ambas caras; sin escritura no confirmada; confirmación se desmarca al editar; guardado/relectura de las tres y blanco/negro con contraste, reabrir diseño con HEX persistidos; CRM de carnets, permisos, QR, rotación, foto local, revocación, cambio contexto, cero tráfico externo. PDF real conserva fondo y paleta.
- PDF A4 con retrato local fixture: una página, dos caras 54×85,6 mm, color petróleo/plata, logo canónico DEMO, foto generada local y QR privado de prueba decodificado independientemente en captura y raster PDF 300 dpi (jsQR 1.4.0).
- R79 full product strict 0 unresolved. Ningún código remoto, SQL, producción, push ni deploy.

Capturas reales de editor con plantilla guardada y preview sin QR válido: `club-card-palette-captures/DEMO-paleta-petrol.png`, `DEMO-paleta-night.png`, `DEMO-paleta-burgundy.png`. Ejemplo impreso/móvil con retrato: `DEMO-petroleo-plata-retrato-A4.pdf` y `DEMO-petroleo-plata-retrato-390.png`. Todos son fixture DEMO, no credenciales reales.

Pruebas reproducibles: `node scripts/test-club-card-ui.mjs`, `node scripts/test-club-card-browser.cjs` con Chromium y KX_CLUB_CARD_CAPTURES opcional para guardar capturas; librerías de decodificación independientes opcionales en la fixture y auditadas fuera del bundle.
