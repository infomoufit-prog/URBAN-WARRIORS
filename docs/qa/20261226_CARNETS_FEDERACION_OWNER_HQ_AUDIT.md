# Auditoría técnica — Carnets, Federación, Owner y HQ
Fecha: 2026-12-26. Base: 80479d312a997c3a233f8cf2c0f8c1ae33077260.
Estado: revisión parcial de fuente, NO apta para desplegar sin QA. No contiene datos de usuarios ni secretos.

## Cambios de esta rama
- Portal familiar: acceso individual al carnet por cada miembro autorizado; cambio de hijo y validación de contexto antes de abrir el carnet.
- Competidor: acceso a bandeja de propuestas de organizaciones.
- Federación: acceso al flujo existente de propuestas, con verificación de capacidades y contexto de organización. No equivale a emitir una licencia nueva ni crear una ficha pública desde cero.
- Propuestas: revalidación de sesión/contexto y control de respuestas tardías.
- Owner: acceso directo a los siete informes analíticos existentes, separado de las denuncias de moderación.
- Localización: etiqueta de solicitudes de clubes y federaciones.

## P0 — Retrato privado persistente
El carnet privado de club utiliza un retrato temporal para imprimir; su permiso portrait_local no autoriza almacenamiento permanente. Sport ID usa un mecanismo privado diferente. No copiar su autorización ni usar el avatar de cuenta como retrato de otro titular.
Diseñar migración aditiva y contrato específico de consentimiento de almacenamiento, vinculado al club y alumno exactos; Edge autenticada, bucket privado, RLS de lectura/escritura por alcance; validación y reencodificación de imagen, límites de tamaño y eliminación de EXIF; carga, reemplazo, lectura y eliminación independientes, con auditoría y política de caducidad/borrado. Ninguna URL pública. Revalidar representación del menor, membresía, permiso y vigencia en cada operación; revocación y baja deben cortar acceso y gestionar borrado. No exponer rostros privados en el QR, no rotar carnet por cambiar retrato salvo requisito de seguridad documentado. Mantener el modo local previo.

## P1 — Federación y directorio deportivo
Reutilizar motor visual del carnet de club, no sus permisos. Carnet federativo propio: emisor, logo validado, titular, licencia y vigencia, estado de revocación, QR verificable y PDF. La autoridad de emisión debe comprobarse con capacidades federativas y licencia vigente.
El RPC legacy kx_sport_card_propose_r287 utiliza kx_sport_licenses_r280 y un atleta previamente existente; el sistema federativo actual usa kombax_federation_licenses_v200. No son equivalentes automáticamente. Además el RPC legacy aplica 18 años. Revisar la regla común de edad y representación antes de ampliar; no publicar menores sin política y autorización explícita.
Crear una correspondencia validada entre identidad deportiva, titular federativo y licencias; no duplicar por entidad. Propuestas de alta de club y federación, consentimiento/delegación del titular, trazabilidad y publicación independiente; cada entidad modifica solo campos autorizados. No aceptar relación cruzada ni documentos privados en el directorio. Unificar invitaciones, conciliación de estado, bajas y discrepancias. Priorizar competidor y federación; después auditar profesional/entrenador y marca (perfil público, credenciales, servicios, publicaciones, permisos).

## P2 — Owner y HQ
Owner ya tiene siete informes: ejecutivo, piloto, altas, marketing, soporte, IA y operaciones. Mantener fuente agregada, periodos, filtros, exportaciones PDF/CSV y estado de dato ausente distinto de cero. Diseñar portada premium con KPI, tendencias, embudo, cohortes, mapa de actividad y gráficos interactivos accesibles; efecto holográfico como tratamiento visual, nunca datos inventados. Verificar CSS y vista real móvil/escritorio.
HQ usa sesión KOMBAX existente u OTP para cuentas existentes; no convertir la ruta en acceso público. Para agentes automatizados, provisionar identidades de servicio individuales, credenciales rotables, tokens breves y permisos de mínimo privilegio, revocables; nunca compartir Owner ni incluir secretos en chat. Separar lectura, preparación de revisión, moderación y aprobación. Verificaciones sensibles y cambios de permisos requieren autorización explícita de Owner. Auditoría de actor, objeto, decisión y correlación.
Chat HQ: adjuntos privados con tipos y tamaños permitidos, validación de archivos, vista previa autorizada, URL temporal, caducidad y registro de acceso. Comprobar capacidad real de las integraciones de Dot y Muse; no asumir que el conector de texto transporta multimedia. La UI independiente de HQ y su backend requieren revisión adicional.

## Gate de publicación
1. Construir web/dist y activos Android desde fuente, sin editar generados manualmente; ejecutar pruebas y revisar diff.
2. Probar familia con dos hijos, tutor no autorizado, cambio rápido de hijo/rol/cuenta, sesión vencida y respuestas tardías; QR, impresión y PDF correctos por alumno.
3. Probar retrato autorizado, sin autorización, sustitución, revocación, archivos manipulados y acceso cruzado; pruebas de aislamiento RLS y borrado.
4. Probar licencias federativas actuales y legacy, afiliación múltiple, primera ficha, solicitudes duplicadas, aceptación/rechazo, revocación y edad; comprobar que expediente privado no aparece públicamente.
5. Owner: siete informes y rangos 30/90/180/365, carga vacía, errores, accesibilidad, exportación y datos reales; usuario sin permisos no accede.
6. HQ: agente autorizado, revocado, token expirado, adjunto no permitido, verificación sin capacidad y aprobación humana. No conceder acceso global.
7. Validar en sandbox antes de migrar producción; preservar datos y rollback. No merge ni deploy hasta pasar la puerta de QA.
