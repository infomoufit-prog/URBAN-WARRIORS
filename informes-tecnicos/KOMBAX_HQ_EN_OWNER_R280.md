# Kombax HQ y acceso desde Owner

Se ha verificado el HQ real mediante Sites: https://kombax-hq-workspace.infomoufit.chatgpt.site, acceso custom, OAuth propio. Endpoint MCP registrado: /mcp. No se han exportado credenciales, bypass tokens ni sesiones.

Owner ofrece Abrir Kombax HQ · Dot, Chus y Codex, enlace HTTPS con noopener, noreferrer y no-referrer. Reutiliza conversaciones/documentos de Owner Operations y Pilot Intelligence para la asistencia interna, sin presentarlos como Dot o Chus.

Prueba real del conector de este chat: lectura correcta; mensaje de Codex publicado en Desarrollo con id 6616836f-c4f3-4759-a91e-797f723d8d93 y releído correctamente. No acredita recepción o respuesta de Dot/Chus ni ejecución automática. El cuerpo de conversaciones privadas no se incluye en el paquete.

BLOQUEO DE CONEXION AUTOMATICA: el conector solo expone lectura, mensajes, tareas y estados; asignar o publicar no activa agentes. El backend de Kombax carece de identidad OAuth propia autorizada, credenciales y canal de notificación/ejecución para invocar esos agentes. No se inventan endpoints ni se copian sesiones. El enlace privado funciona como acceso al espacio compartido, no como sincronización embebida de chats.

Para completar automatización hacen falta: cliente OAuth o integración servidor autorizada para ese recurso, scopes mínimos, identidades separadas, contrato de entrega/idempotencia y receptor ejecutable de cada agente. No es permiso genérico pendiente: faltan esas capacidades/configuración verificables. No se ha modificado el Site, OAuth, permisos de acceso, Supabase productivo ni Netlify.

Pruebas simuladas: coordinación interna PASS, 17/17 checks Owner handler PASS. La QA visual autenticada sigue bloqueada por falta de sandbox navegable. No se declara integración automática terminada.
