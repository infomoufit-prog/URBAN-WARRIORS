# Candidato 20215 · regresión Owner, Federación, invitaciones y control deportivo

Base publicada: 20214, commit 1336d7d0cc99277f4b9475f950cb9f29f162759c,
Netlify Ready 6b2ed967532129e0ff855c9c. No se publica automáticamente esta revisión.
Sport ID personal y las 13 paletas de carnet privado están en la web 20214.
La activación de emisión privada queda condicionada al checkpoint autenticado
de retirada; no se usa el carnet público como sustituto. Retrato local opcional
no se activa sin consentimiento específico. Finanzas Premium se conserva.

## Correcciones verificadas

- Owner: el módulo Analytics no había desaparecido. Su serie estaba congelada
  el 5/11/2026 por un fallo de la tarea de retención (actor nulo en auditoría).
  Se reconstruyeron 49 días faltantes más hoy con el colector existente; 90
  fechas consecutivas y seis clubes en el día actual. Se registró una tarea
  diaria independiente con pg_cron existente, solo agregación y sin purga.
  Los datos históricos reconstruidos no recuperan snapshots exactos de
  almacenamiento ni estados que no tengan historial; no deben presentarse
  como medición contemporánea. SQL aplicado:
  core_2027_owner_metrics_isolated_daily_REVIEW.sql.
- Owner frontend: acceso directo Informes y analíticas desde la cabecera,
  conserva Inteligencia/Analytics, filtros, pestañas, CSV y PDF ejecutivo /
  detallado. Última captura visible, aviso de antigüedad, reconsulta,
  valores desconocidos no se convierten en ceros, línea con cortes reales.
- Federación: error 23505/409 confirmado en logs de dos envíos de licencia
  por clave de notificación duplicada. SQL mínimo con hashes de origen,
  claves por licencia y solicitud, reintento sin duplicados y transición de
  estado validada. Ya aplicado en Supabase:
  core_2027_federation_license_notification_scope_REVIEW.sql. ACL wrapper
  preservada, hash nuevo interno 1e0b1743509f5d99ddb33656d2f51a56. Retest
  autenticado demo solicitado a Muse, aún no equivale a certificar aceptación.
  Separados vínculo administrativo, afiliación bilateral y plazos de
  respuesta/duración; el dashboard de coordinación no cuenta solicitudes
  de otros módulos. No se habilita una federación no verificada.
- Invitaciones: nueva RPC/lista de revocación de invitación personal pendiente,
  alcance Dirección/Secretaría real del club, locks contra aceptación,
  historial y auditoría, no desvincula cuenta/matrícula/tutor. El correo
  confirmado debe coincidir; no se acepta cuenta de correo distinto.
  UI distingue identidad propia y permisos del equipo. SQL r281 preparado
  y NO aplicado hasta autorización del siguiente despliegue. Ningún correo
  real ni revocación real ejecutados.
- Asistencias: dos rechazos live por fecha de sesión pasada, no fallo de
  código. Check-in solo el día UTC de la sesión, asistencia histórica
  independiente. Control deportivo desde el Centro de Events no exige
  Ticketing; si flag cerrada, Participantes y pesaje legado autorizado.
  No se activa cámara, ticketing ni las flags deportivas en esta revisión.
- Retención: reparación de auditoría sistémica preparada, NO aplicada.
  Reanudar el cron podría archivar 264 avisos y una sesión y eliminar
  10 invitaciones históricas y nueve sesiones administrativas caducadas.
  Requiere autorización específica; no se deshabilita la auditoría ni se
  inventa perfil. El colector de analíticas independiente sigue funcionando.

## Evidencia y límites
- Owner: test real de PDF A4 resumen y detalle, cinco tamaños de navegador,
  ocho idiomas, acceso directo, frescura, huecos, error/recarga.
- Federación: 30 aserciones exactas SQL del wrapper v200; 47 integración,
  49 afiliaciones, 75 coordinación, 42 workspace, 508 estadísticas;
  navegadores de afiliación y coordinación en cuatro tamaños.
- Invitación r281: SQL aislado, aceptación segura, scope, concurrencia,
  revocación, histórico; recorrido renderMembers cinco tamaños con
  transporte aislado, ninguna entrega real.
- Asistencia: dos tamaños navegador, control deportivo cinco; acceso exacto
  Mis Eventos → Centro dos tamaños, manual/pesaje y flag cerrada/abierta
  en transporte fixture.
- Retención: 53 comprobaciones aisladas con purga stub inocua.
- R79 y runtime 0 textos sin cubrir, 1560 comprobaciones conocimiento.
- Pendiente sesión/PWA Android física, recepción de correo y aceptación con
  cuenta autorizada del mismo correo, QR/cámara real, revocación real demo
  y revisión de menores/tutores. No confundir pruebas de fixture con operación
  real. No se ha movido dinero ni aprobado identidad real.
