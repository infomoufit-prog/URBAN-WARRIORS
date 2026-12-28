# KOMBAX 20235 — correcciones Finanzas Premium y Assist (revisión, no publicación)

Base producción verificada 20234: `b2e1b60fdff46ce4e604d7d745f2986155c8b732`.
No se aplicaron migraciones, no se cambió main y no se realizaron cobros reales.

## Regresiones focales

- Bloqueo de botones: reproducido en 20234 mediante un cobro puntual sintético, cierre y reconstrucción real de sesión al recuperar el foco. La pestaña Recibos no cambia (timeout 2500 ms). Se conserva la referencia exclusivamente ante una identidad completa equivalente; si cambia algún dato, se vuelve a validar el contexto y actualizan los controles. Prueba Chromium 360, 390, 430, 768 y 1280: recibo PDF, retorno, Conciliar y Cobros puntuales; exactamente una creación y confirmación; degradación del rol deniega controles.
- Anulación motivada (Dirección/Tesorería): usa RPC R264 auditada; histórico sin borrar, importes originales intactos, saldo anulado/exento cero, tanto en fila como nueva proyección PDF. Rechazar una comunicación de pago no anula la deuda. Anular posteriormente una comunicación manual rechazada y documentada es explícito; cualquier pago pendiente/validado, recibo o intento de proveedor bloquea la anulación. Validación terminal no puede revertir un rechazo. Pruebas SQL con definiciones exactas y navegador 5 anchuras; prueba multiconexión PostgreSQL de carrera real pendiente.
- Conciliación: RPC v2 aditiva con efectivo y transferencia, conservando v1. El efectivo no exige referencia bancaria, transferencia sí; pago confirmado e histórico sin contabilizar dos veces. 83 comprobaciones SQL aisladas, repetición idempotente y navegador sintético 5 anchuras. Tarjeta visible pero deshabilitada sin capacidad autorizada, ruta positiva sólo proveedor simulado. No se afirma integración Stripe real: 0 cuentas listas en la consulta de producción.
- Assist: autorización de créditos una vez por cuenta, identidad y rol en el mismo navegador/origen, revocable desde indicador superior. Saldo del servidor real antes de cada gestión y tras respuesta, no saldo fijo inventado; cuando no hay créditos o permisos, no se llama al proveedor. Guía gratuita conserva acceso y no consume créditos. Confirmación de escritura y consentimiento separado de adjuntos conservados. Recarga, cambio de identidad/rol, revocación y almacenamiento no disponible probados en Chromium, ocho idiomas.
- Cuotas recurrentes: motor SQL existente ejecutado en aislamiento con 35 EUR, fecha de vencimiento y regla mensual. Primera ejecución crea una cuota pendiente, segunda no duplica, pausa impide siguiente ciclo, ningún cobro bancario ni recibo; aislamiento de otro club y denegación de actor no autorizado. En producción, global de seguridad y flags por club desactivados, scheduler ausente antes de esta intervención. Se prepara cron diario 05:10 UTC: cero HTTP hasta que el global y las cinco autorizaciones por club estén activas; usa Vault preexistente, una petición por club activo elegible, sin fecha forzada ni pasarela bancaria. No activar estas protecciones sin proceso real de aprobación y verificación operativa. La prueba sintética no prueba ejecución del servicio Stripe ni cron productivo.

- QR del carnet: 20234 entregaba token solo en memoria y lo perdía tras reabrir. Emisión explícita por gestor, semilla opaca privada con RLS y sin privilegios directos, lectura de copia autorizada, misma revisión/foto/diseño, rotación legacy explícita, sin QR opcional. Si RPC falla, reintento sin rotar. 82 comprobaciones SQL y seis vistas Chromium PASS; acceso directo al lector canónico que abre ficha exacta o muestra estado por rol. Roster no vinculado conserva política firmada sin QR. No cámara física certificada.

- Notificaciones 20234 verificadas en producción (solo lectura): legacy APK activa, 4 dispositivos activos; 204 avisos en 30 días, 63 marcados enviados, 140 sin dispositivo activo y 1 sin intento. Web Push y nuevo motor nativo de mensajes siguen desactivados, clave pública ausente, cero subscripciones; sin entrega física certificada. Cron dispatch y recordatorios sin fallos en últimas dos horas. No se modificaron claves ni flags.

- Assist ampliado: anulación de cuota impagada nativa en chat con ficha exacta, cargo, motivo y confirmación; reutiliza la RPC auditada y exige readback. Cinco vistas Chromium PASS; cuota, puntual efectivo/transferencia pendiente, recurrencia pausada y PDF; archivo privado compatible probado seis tamaños/SQL. No afirma cobro real, reembolso, factura fiscal formal ni publicación automática.

- Equipo operativo de Events (flags eventStaff20235 y eventOps20235 por defecto off): cuenta KOMBAX confirmada incluso Espectador, código ligado a destinatario un solo uso 24 h, compartir/copy por usuario, roles combinables, edición/revocación auditada. Control QR y contadores canónicos, revalidación post-lock. Taquilla solo recuentos: no existe TPV seguro para cobrar en nombre del comprador; no se amplían ventas/finanzas. Promociones sujetas a habilitación, borradores privados de sorteos/patrocinio (patrocinador aceptado cuando corresponda), sin ejecutar sorteo ni publicar. Coordinación prepara notas, registro de combates propone parejas de inscripciones adultas públicas verificadas sin resultado oficial, multimedia sube imágenes o MP4/WebM hasta 10 MB a bucket privado, revisión del organizador; RLS y reservas vacías cancelables. PGlite y Chromium 4/6 tamaños; falta probar Storage real y cámara física. Legacy de organizador se conserva; nuevo equipo requiere invitación aceptada.

- Eventos internos: edición y vuelta al mismo evento, accesos destacados a Inscritos, Peso y preparación y Combates; registro manual, inscripción propia del alumno, estado y no duplicación; backend existente, sin nueva migración para la inscripción. Chromium seis dimensiones y transporte de club/actor exacto, sesión caducada denegada.
- Cartel interno privado: carga y sustitución con versión anterior preservada ante fallo, miembros activos del club solo lectura de eventos visibles, gestor modifica; vínculo aprobado y elección expresa de cartel público compatible. PGlite 38 comprobaciones y Chromium seis dimensiones; falta Storage real. Bucket privado con tope por evento y por día, cleanup de reservas antiguas. Flag clubEventCover20235 off por defecto.

## Migraciones de revisión
1. `core_2027_finance_void_history_20235_REVIEW.sql` — proyección histórica del saldo.
2. `core_2027_finance_void_rejected_20235_REVIEW.sql` — anulación tras rechazo manual y cierre de la transición de pago. Guarda hashes exactos y ACL.
3. `core_2027_manual_cash_reconciliation_REVIEW.sql` — lectura v2, compatibilidad preservada.

4. `core_2027_finance_recurring_scheduler_REVIEW.sql` — programación condicionada, sin activar flags; no peticiones ni nuevas cuotas hasta la habilitación aprobada.

5. `core_2027_club_card_qr_persist_20235_REVIEW.sql` — QR privado persistente y emisión por gestor, sin sustituir el carnet ni la foto.

6. `core_2027_event_staff_invites_20235_REVIEW.sql` — invitaciones, roles auditados y acceso QR, conserva legacy.
7. `core_2027_event_ops_20235_REVIEW.sql` — staging privado limitado y permisos por rol; requiere migración 6.

8. `core_2027_club_event_cover_20235_REVIEW.sql` — carteles internos privados y opción del cartel público explícitamente vinculado.

Los flags de Events deben activarse solo después de comprobar estas migraciones, RLS y contratos: KX_ENABLE_EVENT_STAFF_20235_PRODUCTION (junto con EVENT_WORKSPACE) y KX_ENABLE_EVENT_OPS_20235_PRODUCTION (depende del anterior); ambos siguen off en esta rama. La activación privada futura de legacy_requires_invite queda desactivada. No se crea bucket en producción por ahora. Las dos Edge de conocimiento Assist deben sincronizar sus JSON revisados antes del frontend nuevo; health solo después de verificar frontend publicado.

Aplicación y despliegue condicionados a autorización de Bryan, comprobaciones de migración, compilación y regresión acumulativa. No Netlify AI, no gasto ni datos reales. Validación física en Android instalado y Stripe sandbox conectado siguen pendientes.
