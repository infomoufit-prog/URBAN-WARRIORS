# R337 · Tester y exploración premium (candidato sin desplegar)
Base main 5188867a7513a0f012801f0c88c6306709de67e5. No fusionar, publicar ni ejecutar SQL sin OK de Bryan. Correo excluido explícitamente.
- Carrito: contenedor real detail-modal-body; acciones siempre presentes; cierre local con restauración del modal anterior; scroll y safe areas.
- Finanzas: importe, cobrado validado y saldo pendiente se muestran por separado. Sin cambiar importes, pagos ni recibos.
- Asistencia: próxima sesión ordenada por fecha/hora local del club, opción explícita de consultar histórico; bloqueo de presencia/retraso/check-in futuro. Ausencia justificada se puede anticipar. SQL de defensa adicional en revisión; reconciliar con PR #7.
- Recibos: dt/dd con separación, también impresión. Mensajería: controles Volver sin recorte. Showcase: reset de búsqueda al entrar, limpiar filtros y estado vacío contextual.
- Exploración: tarjetas públicas premium, búsqueda y filtros, imágenes y fichas; seis piezas exactas ya referenciadas por tres eventos publicados, copiadas por SHA a un destino público propio. No se copian otros assets demo.
- Publicación: comprobación por la proyección pública del servidor, sin marcar como público un borrador ni eludir moderación, planes, límites, stock, Stripe o identidad. Los productos demo expresamente admitidos son informativos, no comprables; el contenido Social sin registro sigue siendo editorial aprobado.
- Lectura real antes de intervención: 11 productos (todos demo, 0 comprables/consultables; 11 imágenes); 5 eventos públicos (3 con arte); 0 publicaciones editoriales públicas. Sandbox ltsqqpgsjmkyhxtgnsbx no contiene RPC públicos R316/R330/R335, por tanto no habilitar public explorers de sandbox sin revisar migraciones y proyecciones.
- Pruebas a ejecutar: node scripts/test-tester-r337.mjs; regresiones existentes; npm run release:build; QA móvil de los módulos autenticados y sin registro; prueba SQL de guard en sandbox. No presentar contratos aislados como prueba end-to-end.

## QA aislada ya ejecutada
- Contratos ejecutados mediante código candidato recuperado de GitHub: 22 comprobaciones de selección/asistencia, importes, visibilidad, ficheros y rama; 9 del gestor de carrito simulado, sin tráfico a Supabase/Stripe durante las simulaciones.
- Chromium: fixture aislado con reglas CSS R337, markup del carrito generado por el módulo y fixtures sintéticos para otras pantallas; 126 comprobaciones (21 por resolución 320x568, 360x640, 393x873, 430x932, 768x1024, 1024x768) superadas. Incluye conservación de controles ocultos. No equivale a PWA completa, sesión autenticada, compilación integral ni prueba E2E de catálogo/checkout.
