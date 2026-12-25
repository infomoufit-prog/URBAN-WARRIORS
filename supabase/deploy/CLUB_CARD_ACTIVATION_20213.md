# Carnet privado de club — activación coordinada y rollback (20213+)

Esta revisión es independiente de los dos carnets deportivos. No habilita el
perfil público de menores ni hace público el QR. No requiere buckets, licencias,
Stripe ni IA Netlify. No ejecutar las SQL de activación en un proceso automático.

## Antes de autorizar
- Confirmar el commit y las cuatro migraciones existentes: private, portrait-local,
  adversarial, owner-aal2. Ejecutar preflight de solo lectura y los tests UI/SQL/
  navegador incluidos en el repositorio. Validar también retención/representación
  del tutor en operación real; no sustituir consentimiento por una declaración
  genérica del club.
- Usar únicamente cuenta/socio demo autorizado y sin datos o dinero reales.
  Confirmar un gestor adulto, una familia con tutor verificado (Owner AAL2)
  y un alumno titular adulto; comprobar otro club y un rol no administrador.
- Revisar la interfaz de retirada accesible a la cuenta: Gestionar cuenta →
  Soporte/Privacidad → Retirar consentimiento. Esta vía no debe desaparecer
  cuando el módulo de emisión esté desactivado.

## Activación
1. Autorizar el despliegue y comprobar por lectura que el interruptor de emisión
   de Supabase sigue desactivado (`enabled=false`). Publicar las dos flags
   juntas en el mismo artefacto autorizado, con emisión **cerrada en servidor**:
   Usar exactamente
   `KX_ENABLE_PRIVATE_CLUB_CARDS_PRODUCTION=true` y
   `KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PRODUCTION=true`.
   Confirmar en una sesión autorizada que la vía independiente de retirada
   aparece y que el servidor deniega nuevas emisiones mientras está cerrado.
   Así basta un único despliegue, sin anticipar la activación de la base.
2. En la revisión de producción, ejecutar manualmente
   `core_2027_club_card_activation_REVIEW.sql` únicamente si el paso anterior
   se verificó. El SQL bloquea la activación cuando faltan funciones,
   RLS, permisos restrictivos, AAL2, sesión o config.
3. Mantener el retrato local opcional desactivado inicialmente. Solo se
   habilita mediante la flag propia tras revisar consentimiento separado.
   No se usa un bucket de retrato como alternativa.
4. Verificar inmediatamente las rutas Mi Club → Personas → Alumnos,
   Mi perfil de alumno/tutor, Owner: revisiones de representación; consentimiento,
   aceptación/rechazo, emisión, impresión, QR privado, revocación y retirada.
   Comprobar QR de otro club, anónimo, rol no gestor y tutor no verificado
   (denegados), y persistencia de las 13 paletas. No certificar la PWA instalada
   con una prueba de navegador simulado. Si hay errores, rollback.

Durante el corto intervalo entre backend y frontend, un usuario que llame
directamente las RPC debe seguir pasando todas las comprobaciones del servidor,
y la retirada ya está desplegada. Las flags de cliente no son autorización.

## Rollback
1. Ejecutar `core_2027_club_card_deactivation_REVIEW.sql`: deshabilita nuevas
   emisiones y verificación; conserva el historial, los consentimientos y las
   retiradas. La config se serializa con las escrituras relevantes.
2. Mantener `KX_ENABLE_PRIVATE_CLUB_CARD_WITHDRAWALS_PRODUCTION=true`;
   desactivar `KX_ENABLE_PRIVATE_CLUB_CARDS_PRODUCTION` y retrato.
3. No borrar tablas/filas ni reemitir de oficio. La desactivación es temporal:
   al reactivar, los carnets válidos no retirados pueden volver a ser verificables.
   Si se necesita revocación permanente, usar su flujo de revocación autorizado.
