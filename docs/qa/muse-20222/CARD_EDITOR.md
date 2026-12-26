# KOMBAX 20222 · Editor y foto del carnet

Base: 20221 publicada, commit 7f40d14ad40fdd215fa71d82689c632b2682bd0c. Corrección aislada. Migración aditiva de diseño individual, sin alterar los permisos de emisión, el consentimiento, los QR ni los datos existentes.

- Sport ID físico personal y emisión delegada: dos acciones visibles junto a la vista previa, editor de 13 paletas y dos colores HEX combinables, restaurar diseño oficial. Ambas caras conservan la jerarquía oficial, QR y nivel real. Preferencias personales locales y por identidad; no se sincronizan con el servidor. Copias de otros titulares no persisten en el dispositivo.
- Carnet privado del club: acceso directo desde ficha del alumno a la plantilla del club y retorno a la ficha; 13 paletas expandidas, plantilla persistente existente; edición individual por carnet para Dirección/Coordinación, colores elegidos antes de emitir y editables después, guardados en Supabase con revisión optimista. El alumno no puede editar. La emisión es atómica, y nueva copia conserva colores, la edición no gira QR; acción de foto local junto a vista previa únicamente con permiso de retrato y copia válida. Si falta copia, guía a preparar nueva copia, sin saltarse requisitos. La foto local no modifica la foto de perfil ni se guarda en Storage.
- La foto pública del carnet deportivo digital de Descubrir continúa siendo independiente. No se publican datos ni fotos por editar el diseño del carnet físico.

## Validación reproducible
- `node scripts/test-sport-id-design.mjs` (modelo, colores y alcance local).
- `node scripts/test-club-card-documentary-isolated.mjs` (PostgreSQL aislado: design save, emisión/reemisión, replay, RGPD, QR, roles, aislamiento y grants).
- `node scripts/test-club-card-ui.mjs` (modelo, contraste y acceso).
- `node scripts/test-sport-digital-print-browser.cjs`, `node scripts/test-sport-id-v4-personal-roles-browser.cjs`, `node scripts/test-club-card-browser.cjs` (Chromium, cinco anchos, transporte aislado, impresión PDF real).
- `npm run release:build` (gate acumulativo Node22, configuración de producción).
- Verificación real posterior con cuenta autorizada: usuario elige colores, carga foto local, imprime y comprueba el QR, PWA Android instalada por separado. Sin dinero real ni publicación de terceros.
