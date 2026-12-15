# Auditoría de accesos e invitaciones (R280)
Alcance: último candidato local de Kombax, sin cambios de producción. Cuentas, correos, invitaciones y códigos de verificación de prueba son ficticios.

## Contraseña y recuperación
- Las credenciales incorrectas no se confunden con una sesión caducada. El formulario distingue también un correo aún sin confirmar.
- La recuperación usa una sesión temporal en memoria. Una solicitud fallida no cierra otra sesión abierta; se cierra únicamente la sesión temporal usada para cambiar la contraseña.
- Un código no válido, una contraseña rechazada y un cambio no confirmado tienen mensajes distintos. La solicitud conserva una respuesta neutra para no revelar si existe una cuenta.
- Después del cambio, el formulario global reutiliza el correo y el destino anterior, pero no conserva la contraseña.
- Comprobado con el cliente real contra API simulada (22 comprobaciones). En el navegador local: correo pendiente, código inválido, contraseña rechazada, cambio confirmado y retorno al login sin volver a escribir el correo.

## Invitaciones de club
- Revisar con ficha preexistente y sin ficha, con cuenta nueva o existente, con sesión iniciada y con un correo distinto. La invitación no sustituye la verificación de identidad, las restricciones de edad o los permisos del club.
- No se envían notificaciones ni se prueban cuentas de personas reales durante el control local.

## Antes de publicar
- Validar qué plantilla y longitud de código tiene configuradas Supabase Auth y probar entrega SMTP, vencimiento/reenvío y continuidad con cuentas QA aisladas. Los tests del repositorio solo confirman la plantilla local, no la que recibe hoy el usuario.
- Probar con dos cuentas de QA, una invitación personal para ficha existente y otra para futuro miembro: aceptar, reabrir, recuperación, destinatario distinto, dos clubes, código vencido y confirmación de correo en un navegador distinto. Confirmar que no se duplica la ficha y que el rol solo se concede si el servidor lo autoriza.
- Conservar el ZIP previo. No aplicar migraciones ni desplegar automáticamente.

## Resultado en la copia
- Invitaciones ALU: procesar el enlace con o sin sesion, confirmar el correo verificado, ofrecer cuenta existente o nueva, volver tras recuperar la contrasena, y activar ficha existente sin forzar otro login.
- Solicitud para futuro miembro: se reutiliza el contrato autenticado que comprueba la invitacion en servidor y confirma la operacion. El club conserva la aprobacion. No se modifican invitaciones de equipo ni codigos generales.
- Invitaciones: 4 pruebas unitarias, 14 pruebas SQL aisladas, 16 casos de correo simulado y regresion del flujo fuente. Los correos reales, sus plantillas activas y una prueba de club a miembro con Supabase/SMTP de pruebas siguen pendientes. No se publica este candidato.
- Auth fixture: ejecutar node scripts/serve-auth-recovery-flow-r280.mjs y abrir http://127.0.0.1:5214/inicio-prueba. Solo la maquina local; utiliza qa@example.invalid, sin datos ni servidor real.

## Envío desde el club y recuperación de seis dígitos
- Alumnos distingue ficha existente y futuro miembro. Para un menor, exige introducir y confirmar el correo del tutor sin prerrellenar el correo del alumno. La preinscripción prepara la invitación y el envío se decide desde Alumnos.
- El historial muestra últimas 100 invitaciones para el personal autorizado, sin códigos; permite enviar o reenviar el mismo enlace vigente, no reenviar caducadas ni con envío incierto, y renovar de forma explícita. Si hay una invitación vigente vinculada a otra ficha con el mismo correo, no se revoca automáticamente.
- Correo aceptado por proveedor no equivale a entregado ni a invitación aceptada. El servidor frena duplicados de envío y conserva el aviso de conciliación si el registro no se confirma. Team/federación no cambian.
- Recuperación exige exactamente seis dígitos en navegador y servidor de la app; el input no recorta un pegado de siete para convertirlo en válido. Supabase local fija 6 y usa plantilla con código. La longitud y plantilla del proyecto alojado deben validarse aparte.
- Pruebas SQL y correo en simulación, pruebas de regresión, y navegación real en navegador contra simulación: tutor sin correo prerrellenado, confirmación obligatoria, envío simulado y estados; siete dígitos se rechazan y seis completan el cambio simulado.
- Prueba local opcional: node scripts/serve-club-invite-sender-r280.mjs -> http://127.0.0.1:5215/invitaciones-prueba. No introducir datos reales.
- Release pendiente: en Supabase de pruebas aplicar la migración del remitente, desplegar la función de correo, revisar credenciales solo servidor y plantilla OTP activa, validar entrega completa y después actualizar el frontend. No se aplicó a producción.