# Fase 5 — Identidades y navegación (PoC aislada, 20209)

Base local: 3a51532 (Fase 3). Rama `review/muse-20209-identity-poc`. Esta intervención prepara, no integra ni cierra la fase. No ha escrito en Supabase ni publicado/pusheado. Los datos QA son fixtures sintéticos exclusivamente locales. No se crean cuentas, clubes, alumnos ni perfiles reales.

## Hallazgos y cambios
- Selector legacy de Mi red (`#kx-relation-profile`): llamaba `storageKey()` inexistente dentro de catch silencioso. Selector actual `[data-kx-network-profile]` mostraba actor B pero no persistía la elección. Reproducción Chromium en la base a 390px: ambos selectores dejaban actor-a en el almacenamiento canónico tras elegir actor-b. Ambos usan ahora `setActiveIdentity`, comprobación del catálogo autorizado y contexto vigente. El legacy revalida el catálogo fresco.
- Mi red ya no elige arbitrariamente `networkProfiles[0]` si desaparece la identidad explícita: muestra estado sin actor y no consulta otro. Las respuestas tardías no se pintan si el contenedor o ámbito ya cambió. En espacio directo el Social queda limitado al ID Social exacto otorgado por ese perfil; no se mezcla otra faceta de la misma cuenta. Las exigencias de autorización siguen en servidor; no hay nuevas concesiones/RLS.
- `installWorkspaceHistory` usa una sola cola de restauración para popstate/hashchange, generación que invalida A→B→A, y guarda URL activa. La apertura gestionada consulta de nuevo las identidades y estados de archivo; si una obtención tarda mientras cambia la URL, no vuelve a escribir la ubicación anterior. Si se revoca un club, pasa a contexto de cuenta, no redibuja el club anterior; si el cambio a global falla, intenta cerrar sesión. Una sugerencia de URL nunca concede permisos. El selector rápido no reincorpora roles meramente almacenados en sesión si el catálogo fresco no los devuelve.
- El contexto de navegación directa incluye socialId además de profileId; al entrar a Mis espacios o a una cuenta sin espacio se vuelve a exploración neutra antes de actuar. El header contextual conserva el título de la identidad; el breakpoint 801–820px antes ocultaba sidebar sin mostrar su botón móvil, corregido con targets 44px y títulos adaptables sin columnas de acciones.
- Alumno: se mantuvo el perfil privado de su club, distinto de su perfil público; menú sin gestión de alumnos/usuarios. Espectador conserva accesos públicos sin añadir facultad de publicar. No se cambian permisos de Marca/Federación.

## Evidencia local y reproducción
Node 22.24.0, Chromium headless, ancho real de viewport. Las llamadas de backend son fixtures y todas las solicitudes externas son interceptadas; no se llama a producción. Usar Chromium/Playwright locales:
```sh
export KOMBAX_PLAYWRIGHT_PATH=/tmp/kx-tools/node_modules/playwright
export KOMBAX_CHROMIUM_PATH=/tmp/chromium
node scripts/test-identity-phase5.mjs
node scripts/test-identity-phase5-browser.cjs
node scripts/test-identity-phase5-social-browser.cjs
node scripts/test-kombax-core-premium-browser.cjs
```
| Prueba | Verificación |
|---|---|
| test-identity-phase5.mjs | Dedupe de popstate/hashchange; se omite ubicación anterior en cola; fallback de URL inválida; listener desmontable; guard de generación A→B→A |
| test-identity-phase5-browser.cjs | 360/390/430/768/810/1280: 6 identidades exactas, recarga, atrás/adelante, apertura tardía, perfil contextual con nombre exacto, sidebar único y sin overflow, club alumno sin herramientas de gestión ni dato ajeno, revocación y cuenta cruzada. |
| test-identity-phase5-social-browser.cjs | 360/390/430/768/810/1280: botón real selecciona y persiste actor, select legacy, valor ajeno rechazado, revocación sin consulta de actor alternativo, facetas con ID canónico compartido no exponen red de identidad distinta. |
| test-kombax-core-premium-browser.cjs | Se actualiza el flujo viejo: espera selector visible, comprueba header legado oculto (intencional), exactamente una agrupación abierta con identidad actual y accede Gestionar cuenta antes de los paneles. No se eliminan comprobaciones de paneles, menús, identidad, acordeones, callbacks, geometría o ausencia de errores. 18 combinaciones de 3 anchos × 6 identidades pasaron. |
| test-kombax-recovery-workspace-location.cjs | Corrida antes de los últimos guardas: 360/390/430/540/768/1280 PASS. Repetir tras integración. |
| test-kombax-core-account-context.mjs | 21/21 |
| test-kombax-core-personal-entry.mjs | 25/25 |
| test-kombax-phase1-multi-space.mjs | 26/26 |
| test-kombax-fase4-premium-navigation.mjs | 141/141 |
| test-kombax-core-identity-services.mjs | PASS |
| test-federation-home-20209.mjs | 40 PASS |

Capturas incluidas: 390px Competidor y Espectador, 1280px Competidor. Todas representan datos QA de la prueba, no sesión real.

## Fallos heredados reproducidos en checkout limpio 3a51532
- `node scripts/test-kombax-20101-managed-profile-hubs-r29.mjs`: 8/9, `FAIL · Spectator remains non publisher`: busca las dos frases históricas «no publicadora por defecto» y «Espectador puede consumir y guardar contenido». La copia actual explica «Espectador puede tener foto, banner e información pública y consumir/guardar contenido. No dispone de álbum ni publica en el feed Social». No equivale por sí solo a una certificación de autorización ni se altera la aserción histórica.
- `node scripts/test-kombax-20101-federation-licenses-r33.mjs`: ENOENT PLAN_IMPLEMENTACION_R33.md; el plan se encuentra en docs/06_HISTORY/PLANS y conciliación en docs/99_ARCHIVE_ROOT. Una copia temporal con rutas ajustadas (sin modificar aserciones) pasa 16 y falla en «frontend usa federation_invitation_id compatible con Edge Function v3», regex histórico de la firma. Requiere comprobar contrato vigente de invitaciones, no restaurar sintaxis antigua solo para pasar test.
- `node scripts/test-kombax-20101-r33-1-federation-ux.mjs`: ENOENT PLAN_IMPLEMENTACION_R33_1.md; copia temporal con ruta actual pasa 5 y falla por regex de «sidebar/área federativa mantiene agrupación coherente de licencias». No se cambió la aserción.
- `node scripts/test-kombax-20083-context-isolation.mjs`: «stale identity cleanup missing», exige el texto `localStorage.removeItem(storageKey())` desaparecido en base; hoy el almacenamiento canónico reside en identity-context.js. Su último test esperaba la antigua implementación push; no se lo ha modificado. La nueva prueba de navegador sí ejecuta el selector real y legacy.
- Browser global histórico antes de esta modificación: timeout 30000 ms esperando visible .kx-hub-header; en base existe pero organizaAccountSections lo oculta explícitamente. El nuevo fixture sigue flujo real de cuenta y verifica que únicamente el selector es visible.

## Límites / integración
No hay E2E autenticada real ni extracción de PII. No se certifica Android PWA instalada, seguridad efectiva de backend en producción, invitaciones/correos, Stripe, ni subrutas completas de cada identidad. La rama debe combinarse con el trabajo Social/mensajería server-side de la otra fase (se solapan imports, socialScope y renderKombaxSocial); conservar ambos guardas. Integración debe repetir build/gate y los browsers con estado final. No modificar pruebas para forzar verde.
