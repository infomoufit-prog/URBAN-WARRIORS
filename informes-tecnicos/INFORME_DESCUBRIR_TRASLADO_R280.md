# Descubrir independiente — candidato local R280

Referencia reconciliada: Netlify deploy `6b217c600adf8cbc3e624785`, `ready`, contexto production, rama main, commit `75a2ffb4fd467b61381efb3193ea3daa60edea7f`; publicado 15/12/2026 17:45:56 UTC. GitHub compare confirma un commit sobre `9fb9a6c`. Todos los archivos web/js, package.json, package-lock.json y netlify.toml del candidato anterior coinciden por SHA256 con el manifiesto de ese commit. Se leyó también el bloque de búsqueda del archivo remoto. No se consultaron datos de usuarios ni se tocó el despliegue.

Trabajo en nueva copia completa `KX_DISCOVERY_R280`, sin .git. Candidato previo y ZIP preservados. Revisión final: cambios locales sin commit, build 20178 conservado; no push, deploy, ZIP ni aplicación de migraciones. `DESCUBRIR_ARCHIVOS.json` enumera archivos de código/recursos con SHA256. `DESCUBRIR_TRASLADO.patch` es el diff de código respecto a KX_MULTI_R280; no copia supresiones de evidencias del ZIP. Documentación y copias generadas se regeneran mediante scripts existentes.

## Cambios realizados

- Menú general e Inicio: etiqueta Descubrir, hash `#discover`, al nivel de Social y Eventos. Sin nueva pestaña inferior. Destino común en gateway y app.
- `kombax-discovery.js` conserva el formulario completo, repos.discovery.search, ranking, facets y acciones del origen. IDs de filtros preservados: tipo competidor/profesional, texto, disciplina, territorio, disponibilidad, nivel, peso exacto y extremos de rango, combates mínimos, afiliación, aviso corto, especialidad, experiencia, modalidad, fechas y verificados. Añade federación por nombre/ID y vigencia. Todos se conservan; no se ha sustituido por el buscador reducido.
- Social conserva feed, perfiles y mensajería. No renderiza pestaña ni buscador Descubrir. Una petición legacy de vista discovery dirige al destino común. `#discovery`, `#sport-directory`, `?sport_id=...`, `?view=discovery` y parámetros de filtros tienen adaptadores; se mantienen parámetros al entrar. No se ha certificado todo enlace histórico posible no documentado.
- `renderSportDirectory` y `openFighterDiscovery` son adaptadores al mismo listado. Se retiran sus consultas/listados de búsqueda propios, manteniendo editores y bandeja de oportunidades. Eventos conserva contexto en memoria y entrada competitor/all; invitaciones reutilizan inviteForm y RPC autorizado, sin inscripción automática. Se cierra el modal anterior al pasar a la página.
- Ficha deportiva única sigue siendo independiente de Social. Acción Ficha deportiva por persona usa RPC de proyección con los mismos guards de visibilidad y edad. Federación abre Descubrir filtrado. Contacto y perfil social conservan permisos del origen.
- Nueva migración candidata `20261215190000_kombax_discovery_federated_r280.sql`: helper de licencia por persona, emisor y estado; dos predicados pre-límite en la función R95 r626; la función canónica R118 conserva agrupación y orden. Así no se filtra una página de 60 resultados ya truncada. Helper sin execute directo para clientes; RPC autenticado y sin concesión anónima. Requiere tablas deportivas de las dos migraciones candidatas anteriores. No se ha aplicado en Supabase.
- Ver fichas de ejemplo carga bajo acción explícita tres fichas locales mediante sportCard, el mismo componente de ficha final: Nora 10/6/3/1; Álex 18/12/5/1 y dos licencias; Samira sin historial publicado y sin Social. Retratos adultos ilustrados SVG creados localmente, sin fotos de terceros; marca/estilos reales. Etiqueta Ejemplo · Datos ficticios, club y federación de demostración, licencia ficticia sin distintivo de verificación real. Sin botones de contacto/invitación ni incorporación a consultas reales. data-nosnippet y cabeceras noindex de recursos de ejemplo.

## Evidencia ejecutada y límites

| Comprobación | Resultado | Alcance real |
|---|---|---|
| test-discover-transfer-r280.mjs | 17/17 | VM Node, componente real y paridad de IDs de filtros; sin DOM de navegador |
| test-discover-federation-isolated-r280.mjs | 27/27 | PostgreSQL PGlite ficticio; deporte, privacidad, estados, nombre/emisor y ocultación. La función completa R626 se crea, pero su consulta contra toda la arquitectura histórica NO se ejecuta en esta fixture. |
| Fase1 / Fase2 / Fase4 / R36 | 26/26, 32/32, 120/120, 49/49 | suites Node existentes; aserciones de R36 adaptadas al traslado de buscador y editor común, no ignoradas |
| build.mjs + verify-build-compatibility | PASS | 673 archivos, 401 JS, 988 imports; web=dist=Android; Node 24.24.0 |
| release-legal-gate | PASS | Sin llamadas de envío ni backend |
| git apply --check --ignore-space-change | PASS | Diff comprobado sobre candidato anterior, sin cambiarlo; requiere ignorar diferencias CRLF/LF. Sin esa opción falla por formato de línea |
| Móvil / escritorio y capturas | BLOQUEADO | IAB abrió http://127.0.0.1:5190/pruebas pero devolvió ERR_CONNECTION_TIMED_OUT. El entorno de ejecución había devuelto EACCES para conexiones localhost en pruebas anteriores. No se fabrican capturas ni se cuentan como pruebas pasadas. |
| Paridad de resultados reales y Eventos autenticado | NO EJECUTADO | Necesita Supabase aislado vacío y arquitectura histórica completa con cuentas sintéticas; no se consulta producción |
| npm ci + Node22 / gate Netlify completo | NO EJECUTADO en esta corrección | Runtime actual Node24 sin npm; build directo no equivale al gate completo. Textos nuevos y conocimiento deben pasar gate integral antes de congelar. |

## Vista local preparada

`ABRIR_DESCUBRIR_LOCAL.cmd` inicia `scripts/serve-isolated-preview-r280.mjs` desde PowerShell con Node existente, ventana oculta, y abre http://127.0.0.1:5190/pruebas. Es un harness QA etiquetado, cuenta y resultados sintéticos, sin backend. Los resultados QA son dos registros genéricos distintos de Nora/Álex/Samira. Solo simula selección de tipo y texto; no certifica el resto de filtros ni RLS. Su CSP limita conexiones a self y la ruta normal de app reescribe config para impedir producción. No cambia web/config.js ni el ZIP. No se pudo comprobar visualmente desde este entorno; no se entrega el enlace como operativo acreditado.

## Pendiente antes de una entrega certificada

1. Acceso de menor privilegio: Supabase local o sandbox sin datos reales con Auth/JWT sintéticos y DDL histórico reconciliado, sin secretos productivos; comprobar firma real de r626/R118 antes de aplicar solo en esa base. Validar todas las combinaciones de filtros y orden de ambos tipos y federativos, duplicados, ocultos y menores.
2. Navegador con acceso al servidor local fuera del sandbox: 390x844 y 1280x900. Capturar menú, Social sin Descubrir, filtros de ambos tipos, ejemplos con recursos locales y sin acciones, legacy con parámetros, Evento y ficha oculta directa. Verificar controles Volver, cambio de tipo y persistencia de contexto.
3. Node22+npm ci, gate completo y traducción de textos nuevos. No declarar solo pendiente ZIP ni producción lista.

No se ha publicado ni empaquetado. El cambio está implementado como candidato y requiere la QA integral indicada.
