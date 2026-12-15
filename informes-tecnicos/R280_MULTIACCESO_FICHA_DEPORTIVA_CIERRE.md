# R280 — Cierre técnico candidato de multiacceso y ficha deportiva
Fecha: 15/12/2026. Bryan / Dot. **Candidato aislado, no apto todavía para congelación ni publicación.**

## Procedencia y preservación
- Fuente local independiente: KX_MULTI_R280, rama work/multiacceso-federativa-r280; HEAD 9fb9a6ccc9664730bba6b61111ebbc2c4b675268 (build 20178); cambios sin commit.
- GitHub main y último deploy revisados: 500bff7bff8df34a21d6d7d9af2e1f7d139aa178. Diferencia con HEAD local: ocho ficheros generados de i18n. Se conserva la revisión local y se reincorpora el parche HQ de coordinación anterior. No se ha dado por implementada la UI HQ de otra propuesta.
- ZIP estable y checkout original no modificados. Sin remoto en esta copia; no push, deploy, servicios de pago ni migraciones reales.
- Auditoría de partida: ../KOMBAX_AUDITORIA_MULTIACCESO_FICHA_FEDERATIVA_R280_20261215.md.

## Cambios
- P0: backend, app, club-workspaces, workspace-access, gateway, components, repositories: selección única por club y rol, cabecera, revalidación de membresías vigentes, limpieza al cambiar y cerrar, sin accesos por preferencia local; alta diferida mediante intención mínima en metadata de Auth y RPC idempotente al retorno/login, sin membresía automática. Vinculación familiar exige tutor adulto y destino explícito, no coincidencia por apellido/correo. Separación de aceptación existente y tutela.
- SQL: supabase/migrations/20261215170000_kombax_multiaccess_r280.sql. Sustituye resolutor y petición de vínculo; incorpora recibo de alta con RLS cerrado. No modifica prealtas existentes. Dos solicitudes de tipos distintos pendientes en el mismo club no se sobrescriben: la segunda se rechaza de forma explícita (todavía no son hilos simultáneos).
- P1: web/js/modules/sport-directory.js; ruta y menú propio, acceso Home móvil, no añade pestaña inferior. Perfil gestionado Competidor edita; Federación filtra y registra expedientes propios; Social solo ofrece enlace opcional. Filtros nombre, federación, disciplina, zona, vigencia. Etiqueta configurable; no fija el nombre provisional.
- SQL: supabase/migrations/20261215171000_kombax_sport_directory_r280.sql. Una ficha por cuenta, varias licencias independientes por emisor y referencia, estados, auditoría, importación idempotente, cola privada para coincidencias ambiguas. Solo emisor propietario autorizado en candidato. Consulta autenticada, adultos y opt-in; mismo guard para UUID directo; sin DNI/contacto/número de licencia. Coach no acredita competición.
- Estadísticas añadidas por petición de Bryan: total, ganados, perdidos, empates opcionales; no negativos, máximo 99999, resultados no superiores al total; cuando no se informa se representa sin dato, no cero. Historial declarado, no equiparado a certificación de licencia. No se inventan estadísticas.
- Documentación de conocimiento R278 sincronizada; nueva guía de directorio incluida. Lockfile y Netlify existentes preservados.

## Evidencia ejecutada
| Prueba | Resultado | Entorno |
|---|---|---|
| test-r280-multiaccess-isolated.mjs | 16/16 | Node 24 + PGlite local: 3 contextos, revocación snapshot, email confirmado, solicitud única y club exacto, no autoaprobación, tutor explícito, menor no tutor y menor de 16 sin membresía autónoma |
| test-r280-sport-directory-isolated.mjs | 23/23 | Node 24 + PGlite: una ficha y tres licencias, homónimos, reimportación, ajeno denegado, estados, coach, estadísticas, privacidad, detalle y anonimato |
| test-kombax-phase1-multi-space.mjs | 26/26 (repetición final) | Node 24 |
| test-kombax-phase2-inscripciones-licenses.mjs | 32/32 (repetición final) | Node 24 |
| test-kombax-fase4-premium-navigation.mjs | 120/120 (repetición final) | Node 24 |
| test-kombax-20101-r36-event-links-fighter-discovery.mjs | 49/49 (repetición final) | Node 24; una aserción histórica adaptada al directorio independiente de Social |
| test-master-knowledge-r278.mjs | 1306 PASS (ejecución previa) | Node 24 |
| release legal gate | PASS | Node 24 |
Las migraciones candidatas se ejecutan sobre esquemas ficticios en memoria, no sobre Supabase completo. No se cuentan como E2E real.

## Aceptación restante y bloqueos
- P0: no se ha verificado Auth real aislada (móvil alta, confirmación en otro navegador, regreso por login común, recuperación, invitación expirada/revocada, sesión revocada con RLS real); la intención y RPC sí se probaron sintéticamente, no el transporte de correo. Tampoco toda la matriz de permisos crudos RLS de las tablas históricas. Requiere Supabase local o sandbox vacío, Auth y buzón capturador local, cuentas sintéticas.
- P0: nodo exacto 22 + npm ci desde cero no disponible; Node local 24.24.0 sin npm, dependencias reutilizadas solo de copia previa. No se sustituye esta prueba por una certificación.
- P1: pendiente verificar DDL real de licencias v200/R33 (migraciones locales históricas 205–208 son marcadores), mapear registros existentes sin duplicar, confirmar scopes delegados de Federación; no se presume coexistencia equivalente ni se migran licencias reales. La cola de revisión registra ambigüedades, interfaz de resolución manual pendiente. Selector de federaciones deriva de la primera página visible, pendiente catálogo/paginación completo. Falta QA visual en 2 tamaños y navegación real.
- P1: estado de deporte declarado, no licencia oficial. No hay acceso anónimo ni consulta pública externa. No se prometen censos.
- P1: prueba end-to-end de enlace Social y URL directa en navegador pendiente; RPC de visibilidad ya probado.
- P2: revisión i18n global heredada y textos nuevos, compatibilidad Android y accesibilidad requieren revisión.

## Reproducción y checklist de empaquetado (NO ejecutado)
En copia separada, con Node 22 y npm:
    node --version
    npm ci
    node scripts/test-r280-multiaccess-isolated.mjs
    node scripts/test-r280-sport-directory-isolated.mjs
    node scripts/test-kombax-phase1-multi-space.mjs
    node scripts/test-kombax-phase2-inscripciones-licenses.mjs
    node scripts/test-kombax-fase4-premium-navigation.mjs
    node scripts/test-kombax-20101-r36-event-links-fighter-discovery.mjs
    npm run release:build
Netlify: npm run release:build, publish dist, NODE_VERSION=22. Usar configuración previa de entorno aislado sin importar .env real ni token; sustituir URL/anon key y política CSP únicamente en configuración de la copia de pruebas, nunca apuntar a producción. Separar servicio de correo capturado (no envío real) y pagos deshabilitados. Aplicar secuencia de migraciones reconciliadas únicamente a entorno vacío autorizado; probar RLS bajo JWT sintéticos. Revisar términos y recuperación. Confirmar build, 4 suites, 2 suites nuevas, QA navegador, privacidad y seguridad. Después, aprobar alcance, revisión final, generar manifest de SHA, excluir .git, node_modules, caches, .env, credenciales, logs sensibles y datos reales, conservar lockfile, Netlify, migraciones y fuentes. No generar ZIP hasta instrucción. No publicar.

### Verificación final adicional
- R88 Home 44/44 tras preservar el orden original y agregar Directorio después de Mi espacio.
- verify-build-compatibility: PASS; 400 JavaScript, 981 imports locales; web/dist/Android iguales.
- Fixture navegador scripts/test-r280-sport-directory-browser-fixture.mjs: intento Chrome y Edge headless sin DOM devuelto; IAB contra loopback ERR_CONNECTION_TIMED_OUT. No acreditado ni móvil ni escritorio; no hubo conexión a producción.
- Categoría registrada por licencia; filtro específico de categoría pendiente según primer plan.

- Build 04: fallo i18n estricto (308 sin resolver, 34 nuevos). Se implementó traducción de interfaz al inglés como fallback para las lenguas no españolas según precedente R270; no se cambió la baseline ni se etiquetaron como heredados los textos nuevos. Auditoría posterior: 274 sin resolver, todos exactamente heredados (inheritedI18nOnly actual true). Traducciones nativas FR/PT/IT/DE/TH/FIL de los textos nuevos pendientes. No se realiza certificación ALL8.
- P0 específico: el contrato histórico de permisos del backend se consulta por cuenta+club, no recibe un rol de espacio; los controles frontend sí se restringen por active_club_role, y la base valida los roles asignados, pero la no agregación estricta en RPC/RLS por rol activo requiere diseño de contexto servidor y prueba integral. No se certifica aislamiento entre capacidades del mismo usuario en el mismo club.
### Resultado final del build de candidato
- 05: release legal gate PASS, sync 669 archivos, release-netlify-r104-3.mjs EXIT 0. Netlify pilot gate: 136 PASS, 3 P2 i18n conocidos, 0 fallos nuevos. Verificación compatibilidad: 400 JS, 981 imports, web=dist=Android. La suite estricta completa permanece sin cerrar por esos P2 heredados. No es prueba Node 22 + npm ci: se ejecutaron los pasos reales con Node 24 y dependencias reutilizadas. Log: R280_MULTIACCESS_BUILD_QA_05.log.
- Estado de cierre: candidato compilado y funcionalmente probado de manera sintética, todavía NO congelable. Pendientes críticos: Auth aislado, RLS completa y contexto estricto de servidor, navegador móvil y escritorio, migraciones R33/v200, Node22 + npm ci. No se ha generado ZIP.
### SHA-256 de archivos principales
- web/js/modules/sport-directory.js : D832E7D9B801F3B3919FC1405FE57AE6AF9A950771628AA29BD120127CC83FFD
- supabase/migrations/20261215170000_kombax_multiaccess_r280.sql : 3EE7954680A51140065DCE50293AC06A00984CF4226A477E97669C8B8481F04F
- supabase/migrations/20261215171000_kombax_sport_directory_r280.sql : D340BB931A227549A729645CBEB0D3BEB88F7ABF1A1439BA63F57FBC91C1BDD3
- package-lock.json : 3C9CB2B1B5981DB53884EF15F199E3BD7944E3F3783FD0197101CB4C12CBDB30
- netlify.toml : 3B34AE7F5E4A0AD04BB8090816C149120FE36EA96D4D2D865664F716BBDB23E0
