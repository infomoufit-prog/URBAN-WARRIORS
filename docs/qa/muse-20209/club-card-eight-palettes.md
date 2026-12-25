# Ampliación: ocho paletas combinadas

Bryan solicitó entre seis y diez. Se implementan exactamente **ocho**, manteniendo la personalización HEX, fondo real en ambas caras, contraste ajustado, QR blanco, logo y retrato autorizados, confirmación y versión de plantilla:

1. Petróleo / plata — #127a73 + #c4d5df.
2. Azul noche / cian — #193b86 + #18c8e5.
3. Borgoña / champán — #8c2447 + #d3ad69.
4. Obsidiana / cobre — #161c28 + #b87333.
5. Violeta / plata — #6d3fa3 + #d8d5e4.
6. Escarlata / grafito — #b01d36 + #495364.
7. Esmeralda / oro — #11814e + #d8b94a.
8. Hielo / turquesa — #a4d9f5 + #006c78.

Dos filas de cuatro en escritorio; cuatro filas de dos en móvil. Cada nombre en los ocho idiomas. No se toca SQL/Storage, QR, roles, edad, Sport ID, otras credenciales ni datos de club. Idénticos dos HEX persistidos; cada cambio vuelve a exigir confirmar y el preset no ejecuta escritura por sí mismo.

## Verificación y capturas reales

- `node scripts/test-club-card-ui.mjs`: **10.445** aserciones; 27×27 pares HEX, contraste de los seis tonos reales ≥4.5:1, presets realmente distintos y ocho locales.
- `scripts/test-club-card-browser.cjs`: cinco anchuras 360/390/430/768/1280 PASS. Cada una de las ocho paletas seleccionada sin escritura previa, confirmada, persistida y releída; fondo CSS computado de ambas caras incluye ambos colores; blanco/negro personalizado contrastado. Se conserva toda la prueba de consentimiento, roles, QR, retrato privado local, retirada, ámbito y PDF A4 de fixture. Sin tráfico externo.
- Auditoría R79 strict: 0 pendientes.
- Capturas DEMO actualizadas de los ocho editores con revisión guardada y preview invalidada, en `club-card-palette-captures/DEMO-paleta-*.png`. Inspección visual: ocho fondos claramente diferenciados. El PDF previo con retrato en petróleo/plata conserva el mismo arte y proporciones; se reprodujo además en esta regresión (no sustituir por archivo generado provisional).

No producción, push, despliegue ni migración remota.
