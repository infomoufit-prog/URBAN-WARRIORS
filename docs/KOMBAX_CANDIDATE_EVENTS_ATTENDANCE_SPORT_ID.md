# KOMBAX — candidato acumulativo Events / Asistencias / Sport ID

## Contenido
- Corrección de la cartelera para respetar la publicación efectiva del servidor, sin exigir promoción de pago.
- Asistencias: tarjetas responsivas, bloqueo futuro, guardado en el sitio y acceso integrado de Assist.
- Sport ID: carnet físico verde/plata/dorado, impresión A4, QR, roles, privacidad voluntaria y panel Owner de revisión.
- SQL aditivo en `supabase/deploy/sport_id_v1_REVIEW.sql`; no activar migraciones históricas.
- El paquete contiene fuentes, lockfile, configuración Netlify, SQL, QA y los outputs generados dist/publish/Android.

- Directorio: alta explícita por el competidor adulto verificado, con datos opcionales y retirada. No se copian perfiles existentes ni se activan indexación o matching.
- SQL aditivo `supabase/deploy/directory_self_consent_v1_REVIEW.sql` incluido; se valida en transacciones revertidas antes de aplicarlo.

- Events: admisiones gratuitas separadas de Stripe, reserva de una plaza por cuenta adulta, aforo atómico, QR, anulación y control de acceso. No se combinan con inventario de pago; se conserva el control de cumplimiento del evento. SQL `supabase/deploy/event_free_admissions_v1_REVIEW.sql` incluido.

## Alcance público de la compilación
Los cuatro flags de lectura pública de Netlify se reproducen en CI. No se modifica la visibilidad de contenido privado ni se concede acceso a compras, chats, entradas o datos sensibles por esta operación.

## Barreras de publicación
La compilación no es un despliegue. Antes de activar Sport ID, verificar el circuito de aprobación con una sesión Owner real y aplicar el SQL revisado. Verificar de nuevo el QR y la revocación en producción. No habilitar menores sin el consentimiento requerido. No convertir la ausencia de consentimientos del directorio ni la falta de contenido editorial aprobado de Social en publicación automática.

## Descarga
GitHub Actions conserva el ZIP acumulativo, SHA256SUMS.txt y CANDIDATE.json durante 30 días. No usar la descarga si el workflow no termina correctamente. No se ejecutan agentes de Netlify.
