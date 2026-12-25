# Fase 4 · Mi Marca (candidato local, no cerrado)

Base del trabajo: 7c90ccf. La auditoría está aislada respecto a Finanzas y Federación; no se ha aplicado SQL remoto ni realizado push/deploy, cobros, comunicaciones ni alta real.

## Hallazgos y cambio
- La home de Marca utilizaba el modelo compartido con numerosos accesos. Ahora cinco accesos directos, sin renombrar rutas: Business Hub, Pedidos, Catálogo, Campañas y patrocinios, Finanzas de la marca. Más conserva las acciones secundarias autorizadas; no duplica el catálogo, pedidos ni CRM. Campañas/patrocinios bajo Business Hub. Tesorería abre la herramienta financiera de Showcase exclusivamente seleccionada.
- La función histórica v048 puede aprovisionar otros proveedores y no devuelve perfil_directo_id. No sirve para resolver una navegación estricta. Nueva RPC read-only app_kx_brand_showcase_provider_v1 devuelve exactamente el proveedor autorizado de la Marca; deniega identidad ajena, usuario inválido o suspendido, duplicados y falta de permiso. No crea proveedores por abrir la home. SQL en REVIEW, no aplicado. El frontend falla cerrado si aún no existe esta RPC; no hace fallback al primer proveedor.
- Nueva campaña: título obligatorio tras trim, límites, enums y fechas validados; error localizado, cuenta/identidad ancladas, respuesta explícita de escritura y lectura posterior antes de mostrar éxito. Si la escritura no puede verificarse, no se reintenta automáticamente. Se corrigió el tiempo de refresco tras cierre del formulario y se repitió la regresión.
- Se preserva catálogo y sus controles Commerce, Pedidos y tesorería con permisos existentes, sin activar ni iniciar Commerce. No se exponen datos de otra marca al cambiar identidad.

## Evidencia local
- Node test-brand-workspace.mjs: PASS (592 textos y 5 rutas, validaciones de campaña y permisos).
- PGlite test-brand-showcase-provider-isolated.mjs: 23 PASS (esquema fixture, SQL real de este cambio; sin BD remota).
- Chromium test-brand-home-browser.cjs: PASS 360/390/430/768/1280, clics reales en home, Más, Business Hub, catálogo, pedidos, finanzas; identidad incorrecta y respuesta tardía denegadas, sin overflow. Capturas DEMO en brand-captures.
- Chromium test-brand-workspace-browser.cjs: PASS 360/390/430/768/1280, CRM, propuestas, PDF, permisos revocados, identidad obsoleta; nueva campaña con título en blanco, fechas inválidas, borrador persistido con ACK y vuelta a consultar; en 390 recarga con fixture localStorage. Backend simulado únicamente; no representa confirmación de producción.
- Primera ampliación browser detectó timeout tras un guardado/aserción de refresco; se ajustó el orden de prueba y retraso del refresco y repitió la suite completa con PASS.
- No se certifica cuenta autenticada real, Stripe, Android PWA instalada, producción ni migración remota. Pendiente integración y gate global después del cierre de Finanzas; no publicar basándose únicamente en pruebas de esta fase.

## Revisión adversarial adicional
- Se contradijo el supuesto inicial de límite: v071 devuelve 0 si no existe plan/recurso vigente; v048 R101 lee `kombax_commercial.provider_showcase_capacity_r72` (R72; fix21 preserva cuota legacy y Enterprise). La RPC exacta usa esa misma fuente, conserva cero, nulo solo con unlimited explícito y jamás asigna 30 por omisión. El fallback visible del catálogo estricto tampoco inventa capacidad Enterprise si la lectura no lo confirma.
- La identidad debe estar activa, verificada, workflow verified/limited y moderación normal; proveedor exacto publicado/verificado. Borradores y activación quedan en el centro vendedor explícito que ya existía. No se crea nada al abrir la home.
- Relación real de owner/admin/editor o grant activo del proveedor con rol responsable/editor, además del guard v045. No se confiere autorización ordinaria por modo soporte/moderador. Pedidos/finanzas requieren owner/admin o grant exacto y el guard económico `kombax_payments.can_manage_provider` que usan ambas RPC históricas. Un editor sin este permiso puede acceder al catálogo pero no iniciar lectura de pedidos ni tesorería desde este itinerario.
- Capability `brandShowcaseProvider` separada, desactivada por defecto. Si desactivada: mensaje localizado en 8 idiomas, regresar/reintentar y cero RPC de proveedor ni lectura global. Integración de configuración a cargo de la rama de release.
- Pruebas SQL ampliadas: 47 PASS (0, nulo, ausencia, ilimitado, 100; borrador, cerrado, pendiente, moderación, proveedor suspendido/cerrado/borrador/no verificado, rol inválido y editor sin permiso económico). Navegador fixture: 5 tamaños PASS, añade rechazo de borrador, rol económico revocado, cero cuota y capability apagada con cero llamadas exactas.

## Integración y segunda revisión visual
- Integración sobre F3 y verificación real de metadatos de Supabase producción en modo solo lectura el 25/12: cuatro dependencias SQL presentes, las cinco tablas/columnas necesarias existen, cero proveedores duplicados por Marca; la nueva RPC todavía no existe. No se aplicó SQL.
- La misma suite de 47 comprobaciones de permisos y cuota pasó en PostgreSQL 17.12 real, loopback aislado, además de PGlite. No contiene datos reales.
- La primera captura de Marca mostraba una pantalla demasiado larga, hero alto y herramientas auxiliares repetidas. Reorganización adicional: cabecera compacta y cinco accesos antes de indicadores; Más contiene la lista, checklist, recursos, equipo, privacidad y accesos Assist/Migrations sin duplicar; conserva sus handlers. Revisión de KPI para evitar recortes a 360/390px. Capturas nuevas en brand-captures-compact son DEMO, no publicación.
- Browser de cinco anchos verifica accesos, orden de secciones, ausencia de recorte en indicadores, checklist y equipo accesibles con Más, sin controles repetidos, y regresión de Federación. Todavía no prueba Android PWA instalada ni comercio real.
