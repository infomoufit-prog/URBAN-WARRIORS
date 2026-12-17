# Kombax R305: preparar la prueba con un club

## Pruebas que se pueden repetir

1. **Altas.** Prueba invitar a un alumno nuevo y a uno con ficha previa. Con el nuevo se confirma la cuenta y se envía la solicitud al club para aprobarla. Con una ficha previa se activa el acceso cuando el correo verificado coincide. Comprueba también un correo incorrecto y una invitación caducada. Para probar recuperación usa seis dígitos en el entorno de pruebas.
2. **Mi espacio.** Desde una cuenta ficticia cambia de Club a Familia y Marca. Verifica quién puede administrar el club y que Familia solo vea lo que le corresponde.
3. **Clases.** Crea una puntual y una semanal, comprueba los días y entra como miembro. La asistencia con un socio auténtico requiere una verificación posterior en entorno aislado.
4. **Showcase.** Desde Compras revisa cuenta, condiciones, identidad opcional e historial de pagos. Desde el centro de vendedor revisa la activación, crea un borrador de producto con datos ficticios y confirma que no cobra sin los requisitos existentes.
5. **Cobros de club.** Repite efectivo, transferencia pendiente y su validación, cobro parcial e importes duplicados. Para SEPA y Stripe usa solo el sandbox y datos ficticios. El trabajo probado localmente no certifica Stripe/Supabase alojados ni pagos con NFC.
6. **Grupos y avisos.** La simulación local permite recorrer el menú, conversaciones y avisos con identidades ficticias. Falta integrar el chat y sus permisos reales, los adjuntos privados, las actualizaciones en tiempo real y los avisos móviles con la app cerrada.
7. **Carnets deportivos.** Se mantienen las fichas ficticias. Un club autorizado puede proponer un borrador privado para un deportista adulto vinculado, y el titular decide los vínculos que muestra. La federación requiere una relación verificada preexistente. No se emiten licencias oficiales.

## Límites de la entrega

- El trabajo de navegador y base de datos se verificó con ejemplos y componentes aislados. No se certifica el recorrido completo en un Supabase alojado con entrega real de invitaciones, aprobación, clase y asistencia.
- El ZIP contiene código y migraciones, no aplicaciones de migraciones. No activa cobros ni grants de agentes.
- No distribuir datos de alumnos, documentos de identidad ni claves de Stripe entre los clubes. La verificación del comprador es opcional para compras habituales.
- Conserva el ZIP anterior. Abre el nuevo en una carpeta aparte, revisa diferencias en GitHub Desktop y no vacíes el repositorio ni borres su carpeta .git.
- Una Deploy Preview por sí sola puede seguir apuntando al Supabase real. Antes de probar altas, cobros o chat verifica que está conectada al backend de pruebas y que Stripe está en modo prueba; no apliques migraciones en producción como parte de una demo.
