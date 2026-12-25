# Fase 3 — propuesta aislada: Mi Federación, inicio premium
Base `0a724d8e` 20208, más documentación plan `7c90ccf`. Prueba de concepto en rama independiente. **No se considera fase cerrada mientras Finanzas esté en ejecución. Sin push, producción, cambios de datos, Netlify, cobros o cuentas reales.**

## Reproducción y corrección
- Códigos base HOME_ROUTES + HOME_COMMON daban hasta catorce tarjetas iniciales y duplicaban rutas comerciales/sociales con banners y menú. Ahora hay cinco accesos directos fijos (Administración federativa, Mis federados, Licencias, Clubes afiliados, Finanzas de mi organización); Más contiene grupos institución, Social/Descubrir y Showcase con acciones diferenciadas. Conservados banners de Assist, Migración, equipo, cuenta, personalización, cobros, activación y soporte; las tarjetas situadas en Más ceden a la herramienta contextual equivalente cuando existe.
- El hero original (portada 16:9 + título 4.5rem) desplazaba acciones fuera del área inicial: nueva portada de altura acotada, hero compacto, tarjetas 3+2 escritorio / 2+2+1 tablet / 1 columna móvil. Se retiran únicamente los duplicados de cerrar (el botón automático hacía lo mismo que Volver) y se mueve Gestión de identidad/equipo a Más. Sidebar común conserva accesos.
- Antes el frontend sólo anunciaba capacidad genérica; si se perdía un rol federativo, Licencias/Federados/Clubes podían caer en Resumen. Nuevo modelo lee capacidades del servidor y acceso R120 en ámbito exacto; destino revalida. Sin permiso, la ruta específica no aterriza en otra pantalla ni muestra datos. Finanzas de mi organización conserva su RPC existente, no concede a un rol de tarifas permisos de tesorería no contemplados en R120. No se toca el backend.
- Los KPIs sostienen cero real, número entero no negativo, o «Sin datos aún»; faltas de permiso diferenciadas. No se infiere membresía del estado público. Un perfil devuelto por backend que no corresponde al solicitado no provoca otras consultas. Respuestas antiguas no rellenan el nuevo contexto.
- La ruta Archivo documental de Federación abre una vista concreta, reconsulta autorización de titular antes de abrir, conserva el archivo existente y el regreso al panel. Clubes afiliados y Licencias apuntan a su pestaña real y ofrecen Afiliaciones formales/Trámites/Renovaciones según servidores y flags.

## Evidencia local
Capturas de navegador reales Chromium, con datos ficticios rotulados DEMO en harness aislado: `DEMO-federacion-inicio-390.png`, `DEMO-federacion-inicio-1280.png`, `DEMO-federacion-mas-390.png`. Sin datos ni nombres reales, sin llamadas a Internet en fixture. Los fixtures del test no forman parte del artefacto web y no se insertan en BBDD. La Federación demo en producción queda **no creada/no certificada**.

| Caso | Esperado | Obtenido/estado |
|---|---|---|
| Home 360, 390, 430, 768, 1280 | Cinco rutas y Más plegado, sin overflow | PASS los cinco, Chromium con input/click y estado de DOM |
| Directos | Admin abre seis zonas institucionales; federados, licencias y clubes abren panel propio; Finanzas abre ledger de la identidad; regreso funcional | PASS en cinco tamaños. Finance fixture read-only; 0 escrituras |
| Más | Social/Descubrir y Showcase con destinos distintos; archivo propio | PASS; callbacks verificados, Archivo devuelve documento sólo de f1 y su ruta de vuelta |
| Permisos | Revocación previa a apertura exacta, denegación sin caída a resumen; gates siguientes; documentos revalidados | PASS, no expone registros. Finanzas denegada con acceso falso. Retorno de un workspace ID incorrecto no consulta más datos |
| Contexto | Cambio f1→f2 mientras carga f1; no mezclar | PASS: permanece f2. Cero mutaciones |
| KPIs | 0 distinto de null, rechazo a tipos no válidos | PASS 40 aserciones modelo y traducciones en ocho idiomas |
| Regresión focal | Navegación, roles, filtros, caducidad, privacidad, afiliaciones/renovaciones/competiciones/tarifas | PASS 42 workspace, 141 navegación, 47 integración fases en PostgreSQL embebido PGlite, 444 renovaciones UI, 23 finanzas UI/PDF, 508 estadísticas, checklist activación PASS |
| Regresión UI federación | Listados, CSV, máscara correo, cambio contexto, coordinación y permisos de club | PASS 360/390/768/1280 fixture navegador |
| Archivo entidad | Marca y Federación separadas, archivar/restaurar simulado, borrador bloqueado | PASS 390/540/768/1280 en Puppeteer Chromium (archivo de Federación ahora desde Más) |
| Históricos r33 y r33-1 | Ejecutar sus checks | BLOQUEADO en base y PoC: buscan documento en raíz trasladado a docs/06_HISTORY/PLANS. No se maquilló |
| Histórico r29 | 9/9 | FALLO 8/9 en base y PoC: aserción textual Spectator remains non publisher. El check busca dos frases antiguas ausentes; la base contiene texto «Espectador no dispone de álbum ni publica en el feed Social». No demuestra publicación real de Espectador, tampoco valida el control de servidor. No se atribuye al cambio ni se declara corregido |
| Browser global premium antiguo | Entrada a todas identidades | BLOQUEADO, idéntico en checkout base exacto y PoC: selector kx-hub-header existe oculto, timeout antes de entrar al módulo. El organizador de cuenta de la base (`gateway.js:1301–1305`) oculta deliberadamente ese encabezado antiguo con `header.style.display='none'` porque existe el hero nuevo. Es un selector obsoleto del fixture, no evidencia de imposibilidad funcional. La prueba focal nueva entra al hub real directamente y no sustituye circuito global. |
| Real sesión, PWA instalada, proveedor pagos, entidades demo en producción | Validación efectiva | PENDIENTE: rama aislada, prohibida intervención en producción; no certificar |

## Archivos y ejecución
`web/js/ui/federation-home.js`, `web/js/i18n/federation-home-copy.js`, `web/css/kombax-federation-affiliations.css`, `web/js/core/federation-workspace.js`, `web/js/modules/federation-licenses.js`, `web/js/modules/managed-profile-hub.js`, `web/js/modules/profile-administration.js`. Tests `scripts/test-federation-home-20209.mjs`, `scripts/test-federation-home-20209-browser.cjs` y ajuste de selector real en `scripts/test-profile-documents-browser.cjs`. Node 22.24.0, Playwright Chromium 143.0.4. No migraciones requeridas para este alcance. Dependencias de test en /tmp, no se modificó package/lock.

La integración debe añadir la nueva suite estática al gate y repetir las pruebas focales con los cambios acumulados. Los archivos comunes managed-profile-hub/profile-administration requieren merge consciente con Marca/Finanzas e Identidad. No marcar lista ni iniciar despliegue.

### Comandos de fallos heredados, reproducidos en checkout limpio del plan 7c90ccf
- `node scripts/test-kombax-20101-federation-licenses-r33.mjs`: ENOENT PLAN_IMPLEMENTACION_R33.md; el objeto base está en docs/06_HISTORY/PLANS/PLAN_IMPLEMENTACION_R33.md.
- `node scripts/test-kombax-20101-r33-1-federation-ux.mjs`: ENOENT PLAN_IMPLEMENTACION_R33_1.md; el objeto base está en docs/06_HISTORY/PLANS/PLAN_IMPLEMENTACION_R33_1.md.
- `node scripts/test-kombax-20101-managed-profile-hubs-r29.mjs`: R29 8/9, FAIL Spectator remains non publisher; script línea 10, frases antiguas.
- `KOMBAX_PLAYWRIGHT_PATH=/tmp/kx-tools/node_modules/playwright KOMBAX_CHROMIUM_PATH=/tmp/chromium node scripts/test-kombax-core-premium-browser.cjs`: Timeout 30000 ms, locator '.kx-hub-header' hidden, línea 24. Mismo mensaje exacto en base y PoC. No cambié la aserción. Fase 5 debe probar el circuito global con el componente vigente, mantener cobertura original y verificar autorización real.
