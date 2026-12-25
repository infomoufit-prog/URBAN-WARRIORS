# KOMBAX 20211 · entrega técnica de revisión DEMO

**Veredicto: candidato local, no apto para activar el circuito federado oficial.** 75 PASS, 20 BLOQUEADO y 0 FALLO en la matriz de navegador (15 pruebas aprobadas y 4 bloqueos por cada uno de 5 tamaños: 360, 390, 430, 768 y 1280). Las interfaces son las reales y el transporte local está simulado; los registros sintéticos no son alumnos reales. No se conectó a bases, proveedor de pago o correo reales. No hubo migración remota, push, PR remoto ni acceso a Netlify.

## Resultado por bloque
| Bloque | Evidencia y alcance |
|---|---|
| Modelo y coordinación institucional | SQL nuevo ejecutado aislado con fixtures canónicos; 62 aserciones PGlite y 62 PostgreSQL 17.12 de coordinación/licencia, más SQL combinado real del modelo + coordinación con evento común, replay, aceptación de ambos clubes, denegación de tercero y de publicación no elegible. No se forzó visibilidad. |
| Events | Creación interna privada sin Ticketing; abierto/federado comienza en borrador. UI 5 tamaños y pruebas modelo. Cartelera preview usa el mismo UUID de gestión sin publicación real. |
| Licencias/consentimiento | Elección titular adulta exacta; autorización por evento, inscripción, licencia y versión; retirada independiente aunque cierre la concesión. 5 tamaños. No alta delegada sin contrato verificado. |
| Control deportivo | SQL focal 10/10 PGlite, 11/11 PostgreSQL real (incluye concurrencia); cinco tamaños; peso oficial separado del declarado, revisión, aptitud condicionada, trazabilidad; QR requiere consentimiento. Offline solo recuento provisional anónimo, no llegada validada. |
| Matchmaking | 43 pruebas SQL PGlite, lógica de mínimo combates estricta, edad/peso/licencia/disciplina/categoría; cinco tamaños. Propuestas privadas y revisión humana; nunca fight card oficial automática. |
| Mensajería por ámbitos | 53 comprobaciones PGlite y 55 PostgreSQL real, cinco tamaños. Borrador, aprobación, simulación y lectura solo destinatarios DEMO; allowlist servidor vacía y flags off por defecto. Sin envío. |
| Migración deportiva y Assist | CSV sintético de demostración en memoria, mapeo, duplicados, diferencias y errores por fila, confirmación/idempotencia/rollback local; cinco tamaños. 113 temas de ayuda conservados; 1532 comprobaciones de fuentes/permisos contextuales de conocimiento. No GPT para datos privados ni escritura de altas. |
| Informes | Renderer R77 real ejecutado localmente sin red/Storage: PDF general y de participantes, mismo UUID, la columna Peso conserva valor oficial completo, sin inventar 0 kg. Centro de informes aparece en UI. No es informe consolidado oficial. |
| Traducciones | R79 5.286 candidatos, 0 sin traducir; runtime 5.059/5.059, 0 sin cobertura. 8 idiomas. |

## Bloqueos expresos y aceptación pendiente
| Identidad / paso | Esperado | Obtenido | Gravedad |
|---|---|---|---|
| Federación / publicación oficial | Aval, licencias, árbitros/oficiales, seguro cuando proceda y política verificable; visibilidad pública exacta | BLOQUEADO: evidencia y política oficial ausentes; publication_ready=false. | Crítica |
| Club / alta de competidor licenciado | Alta desde club exacto, inscripción servidor con titular, afiliación, licencia, disciplina, categoría y consentimiento | BLOQUEADO: no existe camino delegado completo probado; la UI posterior parte de inscripciones preexistentes sintéticas separadas. | Crítica |
| Organizador / QR físico | Dispositivo/cámara real, credencial exacta, consentimiento y llegada válida | BLOQUEADO: pruebas de contrato con QR sintético y UI manual; no certificar PWA instalada ni reconexión de QR offline. | Alta |
| Federación / informe consolidado | Datos reales autorizados de una misma base: inscritos, pesaje, licencia, combates y comunicaciones | BLOQUEADO: PDFs DEMO renderizados y centro visible, sin base completa autorizada de extremo a extremo. | Alta |

Matriz exhaustiva por identidad, esperado/obtenido, gravedad, anchura y tipo de evidencia: DEMO_FLOW_20211.json; instrucciones reproducibles: INTEGRATED_EVENTS_DEMO.md. Capturas reales de UI en captures/integrated; PDF local no oficial en examples. La ejecución con --strict debe salir con código 2 mientras existan bloqueos, no considerar salida normal de QA una certificación de publicación.

## Migraciones REVIEW, orden previsto de ensayo, no ejecutar en producción
Precondición: verificar contratos previos 20210, guardas de actor de Events v253, afiliaciones/transferencia, registro v160/v161, licencias, control oficial v216/v218, Sport ID y carnet club, lifecycle; confirmar esquemas, RLS y grants en una copia autorizada antes de cualquier migración remota. Orden nuevo:
1. supabase/deploy/core_2027_event_model_20211_REVIEW.sql
2. supabase/deploy/core_2027_event_federation_coordination_20211_REVIEW.sql
3. supabase/deploy/core_2027_event_federated_license_20211_REVIEW.sql
4. supabase/deploy/core_2027_event_sport_control_REVIEW.sql
5. supabase/deploy/core_2027_event_matchmaking_REVIEW.sql
6. supabase/deploy/core_2027_event_communications_demo_REVIEW.sql

Principio de cierre: las tablas privadas no están expuestas, RPC autorizan rol, vínculo, actor y ámbito en servidor; los nuevos flags son falsos por defecto; la configuración de producción no habilita estos módulos DEMO. No hay migraciones ejecutadas remotamente. Conservar consentimientos, historial y retirada; no convertir borrador/preview en dato real, no publicar ni enviar automáticamente. La regresión focal no sustituye un ensayo de todo el esquema PostgreSQL real con roles autorizados.

## Rama y continuidad
review/muse-20211-events, restauración exacta del ZIP acumulativo 20210. El repositorio remoto no se modifica, ni se solicita PR remoto porque su configuración contiene un comando activo de deploy-preview. La rama recuperable se entrega mediante bundle Git y ZIP de todo el árbol (sin .git, credenciales o node_modules). Para revisión, importar bundle sobre origin/main conocido y comparar el árbol antes de considerar un PR. No activar los nuevos flags ni desplegar sin aceptación explícita de Bryan y resolución del circuito oficial.
