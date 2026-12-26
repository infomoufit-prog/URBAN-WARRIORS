# KOMBAX 20224 · Sport ID verde oficial
Base acumulativa 20223 `3970b1155737662a67c353a3256161ca3e6b554b` (carnets individuales + HQ privado y sin contraseña adicional). Bryan especifica 26/12 16:01 Madrid que Sport ID siempre conserva su verde original.

- Sport ID físico personal y emisión delegada: eliminar selector de temas, paletas, colores HEX y persistencia de diseños personalizados. Todas las caras, previsualizaciones y copias PDF conservan el acento verde oficial `#a8e943` y fondo original oscuro, incluidos niveles 2 y 3. El nivel se identifica con su etiqueta auténtica y el QR permanece independiente. Ningún ajuste de emisión, rol, edad, revocación, verificación, privacidad o aprobación de niveles.
- Mantener acceso a elegir y sustituir fotografía para la copia imprimible donde proceda, el carnet deportivo digital público independiente y la edición individual de 13 paletas + dos HEX del carnet privado del club. Los cambios de diseño de Sport ID descritos en el informe histórico de 20222 quedan explícitamente sustituidos; no cambian los del carnet de club.
- No requiere migración adicional; las dos migraciones acumulativas 20222/20223 y HQ v6 se mantienen pendientes de publicación autorizada.

## Pruebas
`node scripts/test-sport-id-design.mjs` (verde fijo y ausencia de selector, preservación de QR/foto/paletas privadas); navegador `test-sport-digital-print-browser.cjs` y `test-sport-id-v4-personal-roles-browser.cjs` en 360/390/430/768/1280, los tres niveles verdes, impresión PDF, QR, roles/privacidad, foto y revocación. `test-club-card-ui.mjs` conserva 17578 comprobaciones de paletas y contraste y 152 de acceso/retirada. `npm run release:build` gate acumulativo. Sin escrituras en datos reales ni cambios de Storage.
