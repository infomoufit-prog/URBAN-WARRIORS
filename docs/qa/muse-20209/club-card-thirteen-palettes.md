# Carnet privado del club: 11 combinadas + 2 monocolor

Petición final de Bryan: mantener las ocho combinadas originales y añadir Azul/blanco, Rojo/negro, Blanco/tonalidades y dos mono Negro puro y Blanco puro. Exactamente 13 opciones: 11 combinadas en selector plegado (la selección actual queda visible), fondos monocolor visibles y dos HEX libres para mezclar. Menú compacto móvil y escritorio, ocho idiomas. Cambiar preset/HEX sólo prepara una vista; guardar exige confirmación y genera revisión en backend existente.

El algoritmo de fondos oscuros de las ocho originales queda intacto. Los fondos que incluyen blanco muy claro o dos colores claros adoptan modo claro adaptativo: preservan literalmente sus dos HEX en el fondo de ambas caras, incluidos azul saturado y blanco real; texto oscuro sobre superficies opacas claras de contraste comprobado. Negro puro y blanco puro tienen fondos, degradado, paneles y bandas del propio color exacto, sin textura/rayas. El logo no cambia: en modo claro se coloca sobre placa neutra legible y se ajustó el tamaño en ambas caras para asegurar título de dos líneas completo. QR siempre negro sobre blanco, retrato privado local, consentimiento, token rotativo, ámbitos, Owner MFA y controles previos intactos. Sin cambio Sport ID, otras credenciales, Storage, SQL ni versión de datos.

## Pruebas finales
- 17.290 aserciones Node/modelo, 13 opciones distintas, pares HEX extremos, contraste mínimo 4,5:1 en superficies de texto y ocho idiomas. En paletas claras se comprueba que las dos HEX reales no se oscurecen; mono verifica cada tono exactamente blanco/negro.
- Chromium real 360/390/430/768/1280 PASS completo después de compactar menú y corregir geometría del logo/nombre. Cada uno de 13 presets seleccionado sin escritura automática, persistido y releído; fondo CSS computado de ambas caras, contraste real de superficies/textos, QR blanco, nombre no solapado ni recortado y footer visible. Edición libre blanco/negro. Regresión de consentimientos, retrato local, revocación, roles, ámbito y PDF. Cero tráfico externo.
- PDF real de blanco puro y negro puro con foto generada DEMO: una página A4, dos caras 54×85,6 mm, texto e identidad legibles; ambos QR decodificados independientemente (jsQR) desde raster PDF 300 dpi. PDF no válido fuera de fixture.
- R79 full product strict 0 unresolved.

## Capturas
`club-card-13-palette-captures/DEMO-comparativa-paletas-1.png` y `DEMO-comparativa-paletas-2.png`: láminas legibles de las 13 opciones, ambas caras completas y nombres, retrato DEMO. Render real de la misma función de carnet, sin emitir ni simular una credencial autorizada; sello indeleble DEMO/NO VÁLIDO, QR de preview vacío. Inspección visual real de ambas. También cinco nuevas capturas del editor después de guardar y releer, selector compacto a 390 px, PDFs A4 blanco/negro con retrato.

No push, producción, despliegue, SQL ni credenciales reales. Capturas no subidas a servicios externos.
