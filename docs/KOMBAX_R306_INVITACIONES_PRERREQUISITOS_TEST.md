# R306 · Prerrequisitos de invitaciones con Supabase de pruebas

**Alcance:** solo proyecto de pruebas `ltsqqpgsjmkyhxtgnsbx`. Este documento no aplica cambios. No reutilizar datos de producción, no restaurar dumps, no ejecutar seed del club real ni enviar correos reales.

## Resultado del diagnóstico

- El checkout no proporciona un bootstrap canónico verificado para un proyecto público vacío. Tiene 498 migraciones SQL y números repetidos `183`, `235`, `236`; no ejecutar `db push` ni una selección arbitraria de los SQL del ZIP.
- En PostgreSQL desechable local con un esqueleto de Auth/Storage, 001–019 pasan y 020 falla en el diagnóstico posterior al `COMMIT` sin usuario miembro. Una ejecución directa puede dejar aplicado el esquema y fallar después al registrar/diagnosticar.
- Con un club y un operador ficticios locales, pasa 020 y falla 023 porque exige un gateway v166 anterior que solo existía en el contexto de recuperación. Para diagnosticar se omitió 023 únicamente tras comprobar que 022 ya contenía el contrato RC10 esperado.
- 057 no conserva el valor predeterminado del parámetro `p_observacion` de `app_guardar_asistencia` y PostgreSQL rechaza el reemplazo (42P13). Mantenerlo en el ensayo local permite continuar por 059 y 060. No se modificaron las migraciones históricas.
- 082 falla si no hay exactamente un perfil para el email configurado como Owner; es un alta de privilegio y no un prerrequisito de correo. No copiar configuraciones o identidades de Owner de producción. El último punto verificado de la secuencia completa fue 081.

## Comprobar un esquema de pruebas ya inicializado

Ejecutar `supabase/verification/preflight_student_invite_schema_r306.sql` únicamente sobre el proyecto de pruebas. Es una consulta de catálogos en transacción de solo lectura y no lee filas de participantes. El endpoint/proyecto de destino se verifica fuera de SQL.

1. `001` aporta core de clubes, perfiles, socios, pertenencias y tutores; las entidades reales de Auth y Storage las gestiona la plataforma, **no** crearlas con DDL simulado en el proyecto alojado.
2. Las versiones 002/015/040/059 y posteriores establecen el historial de invitaciones, el gateway y su auditoría; las funciones reales de `059` incluyen creación, validación y payload de email.
3. `249` añade el vínculo de invitación a socio y el contrato de `app_kombax_alumno_invitar_r58`. `250` añade activación de ficha y campos de preinscripción. Para altas nuevas también es indispensable el flujo de registro real debajo de los wrappers `060` y `133` y las reparaciones personales 2026-10-06. La mera existencia de una función no prueba que la cadena activa sea la correcta.
4. Si el nivel previo falta, **detener** la instalación de `20261217151000_kx_student_invite_sender.sql`. No introducir tablas homónimas incompletas: las migraciones antiguas usan `create table if not exists` y no reparan campos/constraints omitidos. Un ensayo aislado de una función debe vivir en un entorno desechable distinto al futuro staging canónico.
5. Con baseline revisado: instalar solo la migración pendiente, validar grants de operador y de service role y después desplegar `invite-email` en TEST. No enviar correos mientras falten endpoints explícitos de almacenamiento/auth/web de prueba. `KOMBAX_WEB_URL` es importante: si se omite, el handler genera URLs de **kombax.es**, no URLs de staging. No proporcionar claves ni usar credenciales de producción.

## Ensayo repetible

`node qa/rehearse-canonical-invite-bootstrap-r306.mjs 059` muestra el primer bloqueo exacto. Los flags `--synthetic-operator --investigate-fresh-023 --investigate-fresh-057` son diagnósticos estrictamente locales sobre PGlite; no son instrucciones para editar o aplicar archivos en Supabase.

`node qa/test-student-invite-journey-r306.mjs` prueba el recorrido con enlace y buzón SMTP loopback, persistencia de PostgreSQL, envío idempotente, cuenta incorrecta/no verificada, caducidad, activación de ficha existente y registro nuevo pendiente. El Auth y la operación final de alta futura siguen simulados. Aún hay que probar el proveedor de email, la confirmación Auth, la aprobación de la solicitud, y acceso a clase/asistencia en un staging canónico antes de activar la funcionalidad.
