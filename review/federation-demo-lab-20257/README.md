# KOMBAX — Federación DEMO: laboratorio privado de pruebas

**Alcance:** preparación reversible para Chus/Muse. No modifica producción, no crea una federación real, no concede un sello oficial, no conecta Stripe, no envía invitaciones/correos ni utiliza datos reales. El acceso a este laboratorio no concede permisos en KOMBAX real.

## Acceso disponible ahora (sin nuevo alojamiento)

Desde un entorno de trabajo autorizado que pueda leer el repositorio, con Node.js 22.x, ejecutar en la raíz:

```sh
# Usar una revisión exacta del repositorio, nunca main para desarrollo.
git checkout review/federation-demo-lab-20270101
# Instalación fijada de PostgreSQL 17 de pruebas, en carpeta temporal propia.
LAB_TOOLS="$(mktemp -d)"
cp review/qa-pg-20249/package.json review/qa-pg-20249/package-lock.json "$LAB_TOOLS/"
npm ci --prefix "$LAB_TOOLS" --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
KX_EMBEDDED_PG_MODULE="$LAB_TOOLS/node_modules/embedded-postgres/dist/index.js" \
  node review/federation-demo-lab-20257/serve.mjs
```

Abrir **http://127.0.0.1:5219/** en el navegador de **ese mismo entorno**, no como una web pública externa. El servidor liga exclusivamente a loopback, rechaza otros Host y cualquier escritura HTTP, restringe la red con CSP y sustituye las claves/configuraciones del frontend por un destino local deshabilitado. No usar túneles, proxies públicos, exportar credenciales ni cambiar el bind. Alternativamente, se puede ejecutar la prueba `smoke.cjs` en la misma revisión con rutas a Playwright y Chromium autorizados. No se necesita una suscripción de alojamiento adicional.

Al arrancar, el laboratorio realiza las 14 verificaciones SQL nativas sobre una instancia PostgreSQL 17 desechable y carga solo el informe agregado sintético; si falla, no abre. Después, la interfaz real usa un transporte de pruebas en memoria y es claramente identificada como **DEMO LOCAL SIN VALIDEZ**. No conecta la interfaz a la base nativa ni a una cuenta real. El reinicio elimina el estado de interfaz de pruebas. Los cambios de identidad representan actores ficticios, no sesiones reales ni una delegación Owner. Cierra el formulario/detalle abierto antes de cambiar de identidad en el menú superior. En el menú:

1. Mi Federación (consulta sintética), Mis Eventos → evento federado → guardar borrador privado.
2. Coordinar e invitar Club Norte y Club Sur → cada club acepta independientemente → club ajeno rechazado.
3. Preparar publicación simulada; revisión sintética del Owner y aceptación de árbitro. El botón para continuar exige requisitos del fixture y la prueba SQL independiente.
4. Club propone inscripción → titulares ficticios confirman → organizador acepta por separado → licencias y consentimiento QR simulado → control deportivo/emparejamiento privado → comunicaciones sin envío → informe agregado.
5. Vista pública ficticia en la interfaz local; nunca publicación externa. Las acciones no contempladas en el fixture quedan bloqueadas y no deben declararse probadas. La administración federativa actual incorpora consulta; los flujos completos de licencia, afiliación, competiciones y otras funciones necesitan sus baterías específicas o un entorno autenticado real de pruebas.

**Si Muse solo tiene navegador externo**, la URL 127.0.0.1 no será accesible desde su ordenador/agente. Quien tenga el entorno local puede ejecutar esta batería y compartir evidencias; no afirmar que Chus tiene acceso a una instancia remota real. El siguiente paso requiere una sesión de staging protegida, no una invitación a producción.

## Diagnóstico real — 1 enero 2027

- Perfil federativo DEMO de producción exacto: una fila, estado activo=false, verificación=false, workflow apto=false, moderación normal=true. No se han leído datos personales ni cambiado la fila.
- La interfaz y APIs activas verifican identidad propia/rol, estado activo y verificación real. `app_kombax_eventos_sujeto_puede_organizar_v160`, rama `perfil_directo`, exige propietario autenticado, tipo elegible, activo, verificado y workflow verified/limited; el plan Starter/Enterprise por sí solo no resuelve esto. `app_kombax_federation_team_has_capability_v200` exige activo y verificado antes de permisos, y `renderFederationAdmin` los comprueba igualmente. El atajo de QA Enterprise 20248 es exclusivo de un club concreto y exige Owner AAL2, no de una federación.
- Proyecto existente KOMBAX-PILOTO-SANDBOX: activo, perfiles y tabla de eventos públicos presentes, pero faltan equipo federativo v200, afiliaciones v200, entitlements, contexto federativo v200, organizer v160, modelo de eventos v1 y sesión viva. Su historial tiene 36 migraciones, últimas del flujo financiero el 25/12. No se ha aplicado ninguna migración allí.
- Netlify urban01: accesos SSO de equipo en despliegues no productivos; cinco despliegues READY recientes son producción/main. No se ha identificado un preview aislado vigente listo para Muse. El listado de otros proyectos no contiene otro KOMBAX protegido. No se han habilitado nuevos sitios, permisos, env vars ni despliegues.

## Plan mínimo para un staging autenticado real (pendiente de autorización y revisión)

**No ejecutar estas fases directamente en producción ni convertir la federación ficticia en una federación oficial.** Es un plan de dependencias, no una migración lista para aplicar. El archivo `qa/fixtures/federation-events-20212-schema.sql` es un esquema de prueba: contiene adaptadores, permisos y sesión simulada; nunca debe aplicarse a un proyecto Supabase. `r323_test_event_registration_schema_ONLY.sql` también es de pruebas. No se deben copiar usuarios, credenciales, fotos, documentos, participantes ni filas reales.

| Fase | Dependencias / aceptación previa |
|---|---|
| 0. Aislamiento | Verificar inequívocamente proyecto staging distinto del ref prod, inventario de datos y migraciones, preservar fixtures existentes sin borrar nada, backup/rollback y comparación de metadata. No cargar claves productivas/secretos de Stripe, correo/envío real o buckets prod. Presupuesto nuevo 0 hasta aprobación. |
| 1. Contratos base | Preparar migraciones de esquema **solo**, desde versiones canónicas, para identidad/solicitud, perfiles/organizaciones, roles, equipo y capabilities v200, licencias, afiliaciones, planes/entitlements y contexto federativo. Verificar cuerpos/ACL/RLS y los helpers de actor/organizer v160, actividad y sesiones; reconstrucción exacta faltante debe revisarse por separado. Sin desactivar comprobaciones de identidad. |
| 2. Eventos y visibilidad | Contratos base de Events, relaciones, participantes, estados, publicación, scope de club/federación, revocación y sesiones. Orden de dependencia testado localmente: afiliaciones → coordinación → transferencias → modelo 20211 → coordinación federada → licencia federada → control deportivo → emparejamiento → comunicaciones DEMO; después publicación federada 20212 → consentimiento/sesión → registro de club → política apt → guardias de matchmaking → informe agregado. Son los módulos REVIEW de `supabase/deploy/`, no un conjunto certificado para aplicación remota. Validar separadamente las rutas de mesa, licencias/renovaciones/finanzas/medallero autorizadas. |
| 3. Identidades sintéticas | Crear cuentas exclusivas de staging mediante flujo de Auth de staging (sin copiar JWT, sin fake AAL). Federación QA titular (Chus), 2 clubes afiliados de prueba y sus gestores, 2 titulares adultos ficticios, árbitro, cuenta ajena y Owner de staging separado. Marcar los perfiles como DEMO sin validez; los estados de verificación simulados/válidos **solo dentro de staging** no generan verificación oficial en prod. No compartir contraseña del Owner; revisión con AAL2 propio como siempre. Entitlement de cortesía solo si la matriz real lo necesita, caducable y revocable; no suscripción ni cobro. |
| 4. Fences | Denegar ventas/checkout/Stripe/ticketing real, correo y notificaciones externas, acceso a recursos ajenos, enlaces de publicación a prod, difusión social y datos/personas reales. Solo material/proyecciones ficticias. Los endpoints anon de staging pueden ser alcanzables sin SSO si se distribuye clave pública: nunca depositar información real allí; si se exige ausencia total de vista pública externa, mantener ese gate cerrado y validar la proyección en el laboratorio local. Roles y RLS reales y revocación temporal. |
| 5. Preview privada | Usar la protección SSO de previews ya existente de urban01, únicamente con autorización/identidad propia de Muse como revisora del equipo y previas garantías de acceso/coste. `scripts/production-artifact.mjs` exige `KX_TEST_SUPABASE_URL`, `KX_TEST_SUPABASE_KEY` pública y `KX_TEST_WEB_URL` con ref/origen distintos de producción; los flags específicos de preview no deben activar producción. Comprobar config y CSP (connect-src solamente staging), cero backend prod, no difundir una URL sin revisar el acceso. Deploy/consumo de créditos requiere autorización aparte. |
| 6. E2E real | Navegar desde la sesión real de Chus de staging y probar Federación, roles, afiliaciones, carnets/licencias privados, creación de evento, inscripciones, control deportivo, Arena/mesa, medallero e informes, revocación, expiración y negación de actores externos. Solo declarar como PASS lo completado con evidencia. Cámara, impresión, lector QR y PWA Android física son aceptación separada. |

**Coste:** el laboratorio local no necesita servicios nuevos ni crédito Netlify IA. El proyecto sandbox y el sitio Netlify existentes no demuestran un preview válido todavía. Coste incremental de una preparación o despliegue privado autenticado no verificado; no autorizar gastos ni crear hosting en esta revisión.

## Evidencia / limitaciones

El escenario SQL real aislado ha comprobado 14 pasos (afiliación bilateral, borrador idempotente, invitaciones, revisión y publicación de fixture con consentimientos, visibilidad, concurrencia, control de peso/aptitud, emparejamiento, informe, expiración y retirada). Cámara/PWA física: bloqueado hasta prueba física. El test de navegador del servidor superó las comprobaciones HTTP/CSP (solo loopback, Host inválido rechazado, escritura HTTP rechazada, service worker/archivos privados no servidos y configuración sin endpoint de producción), además de 2/2 tamaños (390×844 y 1280×900): consulta federativa, borrador privado, publicación prematura rechazada, aceptación bilateral por identidades sintéticas y actor ajeno rechazado, sin tráfico externo ni mutaciones reales. No es una certificación completa de todos los módulos ni un E2E real de staging.
