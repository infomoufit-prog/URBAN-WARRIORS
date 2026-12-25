# Verificación de Edge previo a la publicación 20212
25/12/2026. Consulta de metadatos y código desplegado, sin escrituras. La producción web continúa en 20208.

## Funciones que deben sincronizarse durante la publicación autorizada
- finance-report v13, JWT: sí. Adjuntar en el mismo paquete `_shared/finance-report-storage.ts` y dependencias existentes de imagen; no perder la protección de publicación y de carrera.
- kombax-report-r77 v7, JWT: sí. Preservar el generador y el contrato de archivos.
- kombax-usage-help v16, JWT: sí. Recuperado del código desplegado el contrato R281 `app_kombax_help_knowledge_read_r281(text[], text)` (service_role sí, anon/authenticated no); mantener la búsqueda acotada y los catálogos acumulativos del candidato.
- kombax-assist-r38 v40, JWT: sí. El handler ya usa R281; sincronizar guía, catálogo y fuentes compartidas, sin alterar el canal de importe/token ni registrar acciones no realizadas.
- kombax-owner-agents-r105 v16, JWT: sí. Preservada la pauta premium R281 del código alojado, integrada con la coordinación interna local de solo lectura y flag explícito cerrado por defecto. El corpus privado Owner debe permanecer separado del público.
- health v47, JWT: no. Actualizar marcador a 20212 únicamente cuando la publicación web esté verificada para no anticipar un build inexistente.
- sport-id-portrait-v1: no figura como activo desplegado. Mantener la función experimental y su flag deshabilitados hasta la validación del flujo privado y autorización de activación. No convertir bucket privado en público.

## Pruebas
Deno 2.5.6, TypeScript 5.9.2: comprobación de las siete entradas con dependencias npm exactas del código. El acceso al manifiesto JSR de funciones Supabase estaba bloqueado; se utilizó exclusivamente para typecheck el archivo oficial `edge-runtime.d.ts` del paquete instalado `@supabase/functions-js` 2.112.3 mediante import map temporal, sin cambiar imports de producción ni acceder a servicios. PASS. Se añadieron tipos explícitos en la guía compartida sin relajar controles de audiencia y se repitieron 29 pruebas de ayuda gratuita, 39 de Assist y 1560 verificaciones de conocimiento. La generación real de informe Finance con Deno ejecutada sin permiso de red: tres páginas con datos exclusivamente DEMO. La prueba de coordinación Owner confirma denegaciones, no ejecución de acciones, y flag con proveedor/RPC simulados. No se llamó a IA de Netlify ni se hicieron cobros o consultas a proveedores de IA reales.

## Orden de publicación
Guardar copia, verificar las funciones y parámetros JWT actuales; sincronizar las funciones compatibles con las migraciones ya aplicadas y mantener flags nuevos cerrados; publicar el candidato autorizado en GitHub/Netlify; verificar despliegue y posteriormente el marcador health. Validar acceso real autenticado y PWA física, y los flujos que requieren proveedor externo. No activar credenciales experimentales ni atribuir éxito basado únicamente en pruebas simuladas. El cambio SQL de funciones en producción no forma parte de este documento. No se ha ejecutado push a main, despliegue Edge ni publicación de Kombax web.
