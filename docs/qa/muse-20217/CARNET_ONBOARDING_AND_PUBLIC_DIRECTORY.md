# KOMBAX 20217 · privacidad en vinculación y carnet deportivo web

Candidato acumulativo a partir de 20216 validada (282 suites, 0 errores), producción 20215 sigue intacta. No desplegar ni migrar sin autorización de Bryan.

## Vinculación personal al club
- Cuando una invitación personal válida vincula una ficha existente, la cuenta autenticada ve el documento vigente de privacidad del club (versión y huella verificadas en servidor) y la información específica de derechos/finalidad del carnet. La aceptación de lectura se registra con club, socio, invitación, actor, versión y digest, sin almacenar códigos ni correos. La autorización del carnet es visible y opcional, desmarcada, no impide la matrícula. Copia imprimible QR separada; no fotografía ni publicación implícita.
- Adulto: el wrapper se apoya en la RPC vinculante existente, registra consentimiento si lo escoge el titular exacto, y la dirección puede emitir posteriormente sin repetir la aprobación. Si falla el paso opcional después de vincular, informa revisión pendiente y no finge autorización.
- Tutor de menor: la intención autenticada se registra como pendiente 30 días, sin habilitar emisión; relaciona una solicitud real de representación. Owner AAL2 valida y solo convierte la autorización original si sigue vigente, guarda evidencia y no hay consentimiento/objeción previa. Retirada de intención independiente incluso con emisión desactivada. No acepta por un menor de 16–17 que usa cuenta propia. Vinculaciones antiguas no reciben autorización automática.
- No se cambia la regla 16 del Sport ID ni se trata el carnet interno como documento público. No se convierte la declaración del gestor en consentimiento del alumno. El documento del club es el vigente en textos_legales; si cambia entre vista y confirmación, el usuario debe revisarlo de nuevo. Los seis clubes activos tienen un documento de privacidad vigente a fecha de revisión.

## Descubrir público
- Proyección v2 aditiva con opt-in separado para información deportiva ampliada, solo adulto verificado y perfil publicado. Disciplina, récord y licencias verificadas vigentes; edad e historial solo si se autorizan. Sin nombres de oponentes privados, IDs internos, referencias de licencia ni datos administrativos. QR a la página pública exacta. La retirada oculta la tarjeta; no se amplían perfiles existentes automáticamente.
- DEMO ALEX NORTE: perfil adulto activo verificado, pero no consta opt-in de directorio web. Se pidió a Muse comprobar publicación de su propio demo. Sin cambio de consentimiento en producción.

## Evidencia local y pendientes
- Backend de vinculación: 42 aserciones aisladas con fuente exacta de invitación, autorización/negativa adulta, tutor pendiente y conversión Owner AAL2, retirada previa, documento cambiado, privacidad, aislamiento y QR. Frontend: 182 comprobaciones modelo/traducciones y renderer formulario 5 anchos (360/390/430/768/1280). Permiso opcional no preseleccionado y retiro disponible sin emisión.
- Directorio v2: SQL aislado de visibilidad/privacidad, QR decodificado con jsQR y Chromium anónimo en cinco anchos. No certifica publicación real del demo hasta consentimiento voluntario del titular.
- 20216: gestión simplificada de carnets, 336 aserciones SQL de carnet privado, cinco anchos navegador y QR fixture decodificado. Mantener todos los cambios acumulados y los tres carnets separados.
- Fuentes migración: core_2027_club_card_flow_status_REVIEW.sql, core_2027_club_card_onboarding_REVIEW.sql, directory_full_card_v2_REVIEW.sql; no aplicar ninguna automáticamente. El orden de despliegue es SQL protegida, frontend, verify live, Edge de guía/health. Pendiente recorrido real autenticado de invitación y PWA, y opt-in demo. Sin nuevos recursos de pago ni IA de Netlify.
