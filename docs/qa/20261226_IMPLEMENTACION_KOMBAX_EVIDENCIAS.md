# KOMBAX — evidencia de revisión acumulativa, 26/12/2026

Base de main comprobada: 80479d312a997c3a233f8cf2c0f8c1ae33077260 (20224). Rama: review/kombax-carnets-federacion-hq-20261226. No merge, despliegue, activación de capacidades, modificación de producción ni uso de IA de Netlify.

## Cambios de esta intervención
- Owner: filtros y accesos del centro de verificaciones; informes con desglose ampliado por identidad, datos desconocidos separados de cero y CSV protegido. Commits fe8c016, 9edcba5.
- Fotografía persistente de carnet de club: SQL REVIEW, bucket privado, consentimiento independiente, control del titular/tutor verificado, reserva/adjunto y revocación, retirada disponible con capacidad desactivada, transporte Edge, interfaz y 8 idiomas. Capacidad false; no aplicar SQL ni publicar Edge sin entorno aislado y pruebas. Commits c9f2390, df1389e, 728ac76, 8add20e, 0bc0044, 6704677, a2e05c4, 19a93b1, fc9cdfc, 3ec24c5, de8a05b.
- Descubrir: disponibilidad general, destino exacto de contacto, gestión de resultados obsoletos. Perfil público: acceso a Sport ID desde perfil propio, identidad media, URL de credencial segura. Commits 455a524, af7d046, 7851ef0.
- Federación: vista previa explícitamente no emitida, sin QR ni exportación oficial, sobre licencia verificada vigente y relectura autorizada; reutiliza la presentación de club. Commits 3dee045, b3c2ba8, d427d21, ca87291, 10a8f02.
- Informes PDF: serie cronológica de hasta 30 días, huecos y duplicados conflictivos como desconocidos; gráficos por informe, no series inventadas para soporte/IA. Commit 6c0a223.
- HQ moderación: datos ausentes diferenciados de cero y CSV escapado. Commit 58e9724. No equivale a editar ni desplegar el sitio privado HQ.
- Regresión reproducible: scripts/test-kombax-cards-owner-review.mjs (dad4886), preparada para Node 22, no ejecutada como archivo completo aquí.

## Evidencias efectivamente ejecutadas
- 7 comprobaciones de informes Owner (6 de lógica + lectura exacta del archivo registrado).
- 7 comprobaciones de series PDF (6 de lógica + lectura exacta).
- 15 comprobaciones aisladas sobre fuente GitHub: vista previa federativa y modelo de ámbito/foto, con validador de imagen simulado.
- 13 comprobaciones aisladas de control de flujo del transporte Edge, con HTTP, auth, RPC, hash y storage simulados: no-cache, origen, actor inyectado, ámbito, revocación entre lecturas, clave cruzada, desactivación, retirada, mantenimiento y consentimiento.
- Sintaxis aislada de módulos modificados concretos. No equivale a compilación integral ni resolución ESM.
- Consulta de metadatos/funciones Supabase de solo lectura y comprobación de ramas: solo main. La migración no está ejecutada.
- La ejecución masiva de sintaxis por conector superó su límite de llamadas. No se registra como PASS.

## Bloqueos y puertas de salida
1. Rama concurrente de Dot/Codex review/kombax-20225-club-digital-photo, commit a006d10e03747f927305e4b17dc6b5bc0835df9e. Diverge desde la misma base y modifica club-card.js, copy y assets generados. Mejora la foto local antes de preparar QR y conserva selección al rotar copia/editar paleta. Reconciliar a tres bandas con retrato persistente; no sobrescribir ni importar sus resultados de QA como propios. No integrar assets generados hasta regenerar el conjunto.
2. Clonación desde entorno local no disponible por red; sin ejecución completa de Node/build/browser/CI. Ejecutar regresiones, compilación del repositorio y demos reales en local con datos ficticios. Inspeccionar PDFs renderizados y flujos responsive.
3. Supabase: aplicar ambos REVIEW solo en sandbox tras revisar estructura, grants/RLS, concurrencia, retiro durante upload/print, caducidad, aislamiento multi-club y multi-hijo, límites y purga; configurar Edge y mantenimiento sin exponer claves. Activar capacidad solo tras pruebas. Si el sandbox no existe, crearlo mediante autorización/recursos apropiados, nunca sustituirlo por producción.
4. Federación: falta emisión real con entidad, branding y autorización, QR verificable, revocación, PDF, retrato y acceso titular/familia. Vista previa no es carnet emitido. Verificar que licencia real vigente cumple el contrato y ampliar fixtures.
5. Completar auditoría de todos los roles/perfiles públicos/sidebars, graduaciones privadas, directorio público anónimo y regresiones. No declarar que se han rediseñado todas las identidades o probado sus permisos.
6. Owner: verificar todas las fuentes métricas y colas reales, gráficos, PDF local y exportaciones; las fuentes sin datos se indican como no disponibles.
7. HQ: conector actual lee/publica/gestiona encargos y avisos, no permite editar sitio privado, autorizar credenciales ni arrancar agentes. La comunicación multimedia y acceso independiente requieren integración/validación adicional; no otorgar acceso compartido ni publicar HQ de forma abierta.
8. Entregar demos locales reproducibles, ZIP acumulativo completo y evidencia. Solicitar autorización expresa del CEO antes de main/producción/Netlify. No considerar cerrada esta revisión hasta superar los gates.
