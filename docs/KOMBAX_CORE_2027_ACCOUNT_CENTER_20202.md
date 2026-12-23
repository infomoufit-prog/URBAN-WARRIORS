# KOMBAX Core 2027 — corrección del centro de cuenta (20202)
**Estado: candidato local, no publicado.** Base publicada: commit `6139c6af9745416d86819b1f4313d3873739dbce` (20201). No cambios en Supabase ni Netlify. No push mientras haya errores conocidos o pruebas críticas reales pendientes.

Fuente de diseño: prompt maestro, conversación [Resolver navegación de identidades](https://chatgpt.com/c/6b2c1754-efd8-83eb-9f9e-a204d4a9c92b), secciones 3, 4, 5, 6, 11 y 12; captura real remitida por Bryan del menú Club Moufit Demo.

| Requisito | Desajuste 20201 | Reorganización 20202 |
|---|---|---|
| Cuenta única, selector rápido desde avatar | Avatar abría la gestión completa; dos botones antiguos de selector y gestión | Avatar y única entrada lateral Mis espacios abren el mismo selector rápido; acciones de cuenta diferenciadas dentro de él. |
| Espacio activo y perfil contextual | Dirección veía Perfil del club y Mi espacio, este último realmente su perfil personal | Un solo Mi perfil contextual. El perfil personal anterior se conserva en Mis datos personales dentro del selector (y su ruta anterior sigue válida). |
| Universo KOMBAX separado del contexto | Inicio estaba dentro de Mi Club y Mi espacio se usaba para el panel privado | Inicio universal; Mi Club contiene Panel del club y herramientas autorizadas. Events y Showcase conservan sus áreas privadas. |
| Múltiples identidades/vinculaciones | Selector y gestión completa repetían listados y accesos; demasiados elementos abiertos | Grupos desplegables de actividad personal, miembro, familia, gestión de clubes y organizaciones. Selección de espectador sin crear perfil. La gestión completa muestra cinco áreas inicialmente plegadas. |
| Gestión de cuenta | Todos los bloques administrativos estaban desplegados y había múltiples accesos largos | Identidades/vinculaciones, solicitudes/verificaciones, planes/facturación, cuenta/seguridad/privacidad, actividad/ayuda. Los nodos, handlers y operaciones existentes se conservan; no forman parte del menú permanente. |
| Permisos y aislamiento | Accesos dispersos y riesgo de confundir identidades | Roles de membresías validadas y facetas actuales, selección por ID y rol, revalidación servidor; Owner se presenta solo con indicador de autorización y exige su acceso independiente. No se conceden roles ni se crean identidades. |
| Estética | En el móvil el texto de Social recibía un segundo recuadro LED | Una única iluminación de icono, misma estética por área, selector violeta, perfil contextual, paneles responsive, iconos adecuados. |
| Traducciones | Textos de selectores antiguos duplicados | Etiquetas cortas en ocho idiomas; no se alteran textos contractuales ni precios. |

## QA local
- Navegador real local sobre fixture aislado, 390/768/1280: menú de ocho roles de club (24 combinaciones) y accesos Owner (3), acceso ordinario denegado; una sola entrada Mis espacios, un perfil contextual, Inicio y Panel del club separados, perfil personal anterior accesible.
- Seis tipos de identidad directa en tres anchuras (18 combinaciones), una entrada Mis espacios, perfil contextual y mensajería, navegación responsive sin desbordamiento.
- Centro de cuenta progresivo en 3 anchuras: cinco paneles plegados al inicio, solo uno abierto tras seleccionar, nodos y listeners previos preservados, sin desbordamiento.
- Pruebas estáticas de navegación y compatibilidad: ver logs de compilación y pruebas de la versión.
- Las capturas son de QA local, no de una cuenta real ni de un alumno creado en producción.

## Puerta de publicación
La autorización de publicación anterior aplicaba a 20201, no a esta corrección. La comparación con el prompt no certifica el resto de los 70 casos reales: falta iniciar sesión con una cuenta autorizada en el candidato, probar cambio de identidad y pertenencia real, vistas de familia/miembro, accesos a servicios, invitaciones/correos y PWA Android instalada. Las pruebas comerciales reales requieren entorno y cuentas autorizados; no realizar transacciones monetarias para una prueba. La matriz anterior mantiene 32 casos pendientes/no certificados y siete aserciones históricas preexistentes pendientes de revisión. No afirmar que están corregidas sin prueba. No ejecutar push origin hasta superar los controles críticos y recibir el visto bueno final.

Compilación final del candidato: Node 22.24.0, gate 154 PASS, 0 P2 conocidos, 0 nuevos fallos; 480 módulos JS, 1331 imports comprobados; fuentes sincronizadas web/dist/Android; artefacto publicable sin demo assets. 45 pruebas de navegador de club/Owner/identidades + 3 de gestión progresiva superadas. No se modificaron migraciones, funciones de cobro ni políticas de Storage. GitHub main sigue en 6139c6a.
