# KOMBAX R280 — candidato acumulativo HQ (vista previa, no publicado)

Base: build 20178, versión 2.0.0-rc.13-r118-pilot-stabilization-2; commit de referencia `500bff7bff8df34a21d6d7d9af2e1f7d139aa178`. La revisión no incrementa el build comercial ni representa un release aprobado.

## Coordinación interna

En un chat Owner Operations o Pilot Intelligence, escribe `/coordinar ` seguido de una consulta breve. El backend ejecuta dos turnos, devuelve la respuesta del agente receptor y conserva ambos turnos en la auditoría existente. No se transfiere historial ni documentos; no genera informes, no aplica verificaciones ni ejecuta acciones. Una respuesta del proveedor degradada no se considera entrega confirmada. Se admite un único salto, sin recursión de mensajes. La autorización Owner original sigue siendo obligatoria para ambos turnos.

El modo está desactivado por defecto. En un backend de **vista previa aislada**, establecer `KOMBAX_OWNER_COORDINATION_ENABLED=true`; variables existentes (solo nombres): `SUPABASE_URL`, `SUPABASE_ANON_KEY` o `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SERVICE_ROLE_KEY` o `SUPABASE_SECRET_KEYS`, `OPENAI_API_KEY`, opcional `KOMBAX_OWNER_AGENT_MODEL`. No se modifica el proveedor. Las consultas reales pueden consumir dos llamadas al modelo; la prueba automatizada usa exclusivamente respuestas simuladas. No introducir información personal, credenciales ni datos de menores en el comando.

No hay migración nueva para coordinación: reutiliza los RPC de turnos Owner R105, contexto R118 e indicadores R278 que ya existen. La migración histórica 082, en esta entrega saneada, exige configurar de forma explícita `kombax.bootstrap_owner_email` en la sesión de aprovisionamiento de una base nueva; no reaplicarla a producción. Antes de una vista previa, apuntar web/config.js y sus copias generadas a un proyecto Supabase aislado y proporcionar únicamente claves de ese proyecto. No desplegar esta copia con los endpoints públicos de producción heredados.

HQ externo (Dot, Chus y Codex) sigue pendiente: el conector actual permite leer/publicar y asignar tareas, pero no expone al backend una API autenticada ni activa a los agentes; se necesita un transporte formal, identidad por agente, contrato de permisos, manejo de reintentos/idempotencia y pruebas de extremo a extremo. No se han simulado ni añadido endpoints inexistentes. El chatbot público no recibe permisos Owner.

## Validación y despliegue

`npm ci` y `npm run release:build` (Node 22, salida dist, según netlify.toml). Prueba aislada: `node scripts/test-owner-coordination-preview.mjs`. No utilizar pruebas de producción, migraciones remotas, scripts de despliegue, configuración de correo real ni datos reales. Rama propuesta: `preview/hq-owner-coordination-r280`; preparar commit solo sobre copia y enviar únicamente después de que Dot y Bryan validen repo, rama, diff, backend aislado y destino. No modificar main ni cambiar el alias kombax.es.

La prueba local no verifica latencia ni entrega en Supabase real; no se declara listo para producción.
