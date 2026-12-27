# Carnet privado del club y ficha deportiva pública – REVIEW 27/12/2026

Base 0c49538b1de309cf66cb8479680fa0e328004c71. Sin cambios en Supabase ni autorización, no se activa política anterior, no se muestran datos privados. El retrato persistente privado del club aparece primero, el temporal de impresión explícitamente separado y desplegable. Solo un estado de permiso vigente y readiness del servidor permiten subir; se mantiene lógica de retirada. Se elimina duplicado que anulaba la invalidación persistente; con error se relee el retrato autorizado del servidor, sin afirmar guardado, y se conserva la imagen anterior si el servidor aún la confirma. Diseño de 13 paletas/escudos intacto; aviso de cambios pendientes, confirmación antes de abandonar pantalla, bloqueo de rotar/reemitir antes de guardar y comprobación exacta de revisión/color mediante relectura. La navegación por cambio de cuenta/rol siempre invalida la sesión visual, nunca retiene datos ajenos.

Ficha deportiva: nuevas escrituras fijan actor/token/contexto sin retry transparente; publicar sigue siendo explícito, no se cambia eligibility/privacidad SQL. Verificación de ID/nombre/publicación/consentimiento tras guardar; foto pública verifica revisión nueva, presencia y bytes públicos readback. Sustitución fallida vuelve a leer anterior, retirada valida estado ausente. Foto privada de club y Sport ID no se publican. El backend existente preserva foto pública en edición continuamente publicada y purga en revocación/cambio de titular (directory_web_portrait_v1_REVIEW). No se relajan estos checks.

## Pruebas a ejecutar antes de integrar/publicar
- scripts/test-club-card-browser.cjs (5 anchuras; nuevo caso manager permiso y salud, colores pendientes, confirmación cancelada al salir, guardar y reabrir, sustitución errónea recupera antigua, sustitución válida y PDF QR).
- scripts/test-directory-web-portrait-browser.cjs (5 anchuras; conexión previa autorizada, reemplazo rechazado conserva imagen, reemplazo válido y reapertura, PDF/retirada).
- scripts/test-directory-publication-handoff-browser.cjs (5 anchuras: publicación explícita, opcionales desmarcadas, editar nombre, reabrir, retirada/draft, contexto).
- SQL existentes club portrait manager, individual design, directory save publish, directory web portrait. Revisión acumulativa secret-scan/build.

**Estado:** equipo local perdió sesión durante preparación; branch conserva propuesta y pruebas implementadas, no certifica ejecución nueva hasta resultados. No main, Supabase, Netlify, sin PR.
