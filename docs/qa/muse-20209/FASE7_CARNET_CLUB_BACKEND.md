# Fase 7 · Backend carnet privado club (POC aislado)

Base `3a51532`; arquitectura de referencia `df10a0e:docs/qa/muse-20209/carnets-architecture.md`. Esta implementación **no** modifica Sport ID oficial, carnet deportivo digital, QR público, perfiles, descubrimiento, federaciones, Auth metadata ni visibilidad pública. No hay migración ni datos escritos fuera de PostgreSQL aislado. La funcionalidad arranca desactivada en `kx_club_card_private.config`, sin un RPC de activación.

## Autoridad y datos

- Directivos mayores de edad, con miembro activo y rol permitido explícito y club activo, emiten exclusivamente para un socio activo de su propio club, con matrícula vigente, consentimiento propio (edad 18+, cuenta vinculada, fecha nacimiento concordante) o tutor adulto cuya tutela ha revisado Owner. La pertenencia familiar, el permiso de recogida y los permisos sociales no son pruebas de representación legal. El circuito de menores no está limitado a 16 años, pero no hay consentimiento por defecto. Los restantes carnets KOMBAX conservan sus reglas.
- Tutela: solicitud por el propio adulto con vínculo actual; solo Owner canónico y activo, distinto del solicitante, puede revisar. La aprobación exige referencia opaca a evidencia y fecha caducidad; no almacena documentos, DNI, contacto, ni crea roles. La referencia es una atestación humana en esta POC, no una verificación documental automática. No activar menores hasta disponer de procedimiento autorizado de comprobación, impugnación y referencia/retención controlada de evidencia. Un tutor distinto no puede sobreescribir un rechazo o retirada posterior a su revisión sin nueva intervención.
- Consentimiento privado, afirmativo, versionado y con texto/hash canónicos. Impresión es permiso separado. Retirada disponible al concedente aun cuando perdió vínculo o el módulo esté apagado (RPC global mínima). Previa revisión del consentimiento, el tutor o el titular puede acceder, sin atribuirse funciones del director.
- No se almacena retrato, URL del alumno, QR crudo o snapshot PII. Retrato está **bloqueado**, no fake/demo portrait; eventual fotografía local e impresión requieren autorización específica (especialmente menores) y mecanismo de revisión, procesamiento y revocación. Ningún bucket ni política Storage se cambió.
- Snapshot calculado al leer: nombre socio, identidad del club, matrícula/disciplinas, fecha, grupo, grado, versión de diseño y marca canónica. Logo raster permitido únicamente en asset local o ruta pública de logo canónico exacta del propio club; otras URLs son descartadas. No se admiten URLs del cliente. Cambio de logo/branding invalida revisión. El fingerprint almacena hash, no el snapshot. Las tablas privadas se segregan por club y socio, FK exacta, un único carnet activo, revisión optimista, registro mínimo de auditoría.
- QR privado: token 256 bits generado en servidor, digest SHA-256 único histórico; se entrega una sola vez y únicamente con consentimiento de copia impresa. Una petición repetida idempotente no reexpone el secreto; confirmar rotación invalida el QR anterior sin ampliar vigencia. Verificación de impresión exacta por titular/tutor/gestor autorizado. Escaneo ordinario requiere sesión y gestor actual del club exacto, responde vigencia/validez/revisión sin nombre ni datos del socio; 60 intentos por actor/club/minuto. No existe página pública ni escaneo a asistencia. Un QR copiado no acredita identidad física: la copia previamente impresa no puede recuperarse/revocarse físicamente, debe verificarse online.
- Cierre por caducidad de consentimiento, tutela, matrícula, temporada, baja, cambio de mayoría de edad y máximo un año. Triggers estrechos invalidan carnet/consentimiento/prueba al perder elegibilidad, vínculo, marca, matrícula o estado real en tablas canónicas; restaurar estado no resucita revisión revocada. Guardas de sesión (JWT session_id y fila auth.sessions vigente), cuenta viva y locks FOR SHARE en fuentes/accesos, serialización por socio, claims sin confiar en metadata. Cambios de fuente concurrentes pueden hacer que PostgreSQL aborte una transacción ante deadlock; comportamiento fail-closed, reintento seguro explícito.
- Las 8 tablas usan RLS sin acceso directo anon/authenticated/service_role; schema sin USAGE y funciones privadas sin EXECUTE. 17 RPC exactos SECURITY DEFINER search_path vacío, solo authenticated, guardas servidor; no grants genéricos.

## Contrato de integración

Prefijos públicos `kx_club_card_` y sufijo `_v1` salvo listado plural. Todos responden JSONB.

| RPC | Argumentos | Datos/alcance |
|---|---|---|
| cards_list (kx_club_cards_list_v1) | p_club, p_limit=50, p_offset=0 | club_id,items,total; gestor |
| consent | p_club,p_socio | club_id,socio_id,can_consent,can_manage,state,version,expires_on,print_copy,policy_version,policy_text,portrait_persistent=false,enrollments |
| consent_decide | p_club,p_socio,p_expected_version,p_policy_version,p_approved,p_print_copy | mismo modelo, adulto/tutor revisado; nueva revisión |
| consent_withdraw | p_club,p_socio,p_expected_version | misma revisión revocada, concedente |
| my_withdrawals | p_limit=50,p_offset=0 | items,total; solo club_id,socio_id,version,state,expires_on propios |
| guardian_request | p_club,p_socio,p_request_id | request_id,state,revision |
| guardian_status | p_club,p_socio | club_id,socio_id,request_id,state,revision; propio tutor, expired explícito |
| guardian_queue | p_limit=50,p_offset=0 | items,total (request_id,club_id,socio_id,state,revision,requested_at); Owner |
| guardian_review | p_request_id,p_expected_revision,p_decision,p_evidence_ref,p_expires_on,p_confirm | request_id,state,revision; Owner |
| template | p_club | club_id,revision,style,primary_color,secondary_color,rules |
| template_save | p_club,p_expected_revision,p_style,p_primary_color,p_secondary_color,p_rules | nueva revisión; gestor |
| issue | p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_request_id,p_confirm_rotation | club_id,socio_id,card,token,replayed |
| print_rotate | p_club,p_socio,p_expected_revision,p_request_id,p_confirm_rotation | idem issue pero sin ampliar caducidad; persona autorizada para imprimir |
| mine | p_club,p_socio | club_id,socio_id,revision,state,card; ningún token |
| revoke | p_club,p_socio,p_expected_revision,p_confirm | club_id,socio_id,state,revision |
| verify | p_club,p_token | válido (club_id,revision,expires_on) o unavailable genérico; gestor |
| print_check | p_club,p_socio,p_card,p_revision,p_token | valid; positivo scope/revisión exacta |

`card`: card_id,revision,state,name,club_name,branding_version,logo_url,discipline,group,grade,expires_on,print_copy,portrait_persistent=false,template (club_id,revision,style,primary_color,secondary_color,rules). Rotación explícita, sin persistir token en navegación, local/session storage ni logs. Scope/revisión validado antes de imprimir. Política de texto: `club-card-private-20209-v1`; reglas plantilla <=160 caracteres sin HTML, tipo/color en allowlist.

## Pruebas y preflight

`node scripts/test-club-card-private-isolated.mjs`: PostgreSQL WASM PGlite con schema fixture y roles aislados. PostgreSQL real 17.12 loopback vía `KX_EMBEDDED_PG_MODULE=/tmp/kx-finance-pg/node_modules/embedded-postgres/dist/index.js` (dos conexiones); no datos reales, ni red/proveedores. Matriz: adulto/menor, titular y gestor, rol familia no autoridad legal, Owner y soporte, aprobación con referencia de evidencia, cross-tenant, matrícula, estados, edad/caducidad, consentimientos y revocación, retirada tras pérdida vínculo, idempotencia, conflicto petición/revisión, concurrencia dos sesiones, alcance QR, digest/no secreto histórico, logo cross-tenant y remoto, triggers de pérdida/recuperación acceso, RLS/grants, feature disabled, sesión JWT revocada y límite de intentos.

`core_2027_club_card_private_PREFLIGHT_READONLY.sql` es consulta de metadatos de columnas, roles, función Owner, claves, grants y permisos de trigger. No se ha ejecutado remotamente. Antes de activar: revisar equivalencia schema real, rol/propietario SECURITY DEFINER y lock/trigger permisos (especialmente auth.users y auth.sessions), volumen/impacto de triggers, index/retención/depuración audit y rate limits, revocación y reclamación legal, UI y traducciones 8 idiomas, sesión/flujo auténtico y Android PWA. No se declara producción ni una cuenta legalmente verificada a partir de fixture. No push ni despliegue sin gate completo.

## Integración acumultiva y preflight de producción (solo lectura)
- Metadatos Supabase 25/12: cero columnas requeridas ausentes; auth.uid/jwt, Owner guard, generador UUID y SHA256 presentes. Doce tablas con SELECT/TRIGGER, permisos UPDATE para bloqueo de Auth users/sessions presentes al rol postgres; auth tablas propiedad de supabase_auth_admin, por lo que verificar DDL hospedada en entorno aislado antes de publicar. PK socio y UNIQUE (club_id,id) presentes. No existía esquema ni RPC de club-card. Sin consultar datos personales ni ejecutar SQL de escritura.
- SQL base y overlay retrato local ejecutados en PGlite 287 PASS + 48 DTO frontend validados, y PostgreSQL 17.12 loopback 294 PASS + 49 DTO frontend, con concurrencia real. Frontend 877 aserciones; cinco tamaños Chromium de gestión, portal, familia, Owner, QR privado, revocación y foto local. Feature cerrada por defecto; activar sólo al existir retirada independiente y procedimiento de revisión de tutela humano autorizado.

- Control adversarial adicional reprodujo una revocación después de perder el rol mientras esperaba el bloqueo de la matrícula. Overlay tercera REVIEW revalida permiso después de adquirir bloqueos e invalida lectura/scan al perder permiso, protege cambio de Auth y kill-switch, mantiene foto sólo local. 310 PGlite / 326 PostgreSQL real + 56/57 DTO SQL→UI; ver FASE7_CARNET_CLUB_ADVERSARIAL.md. Se comprobó rol fixture no propietario de tabla Auth con permisos TRIGGER/UPDATE/SELECT. Producción sin cambios.
- Privacidad global usa token congelado para las tres RPC de soporte y retirada Sport ID; descarta respuestas y botones al cambiar de contexto, incluso A→B→A, sin cerrar diálogos ajenos. El centro conserva ambas retiradas (Sport ID y club) al regresar desde el modal. Ver FASE7_SUPPORT_PRIVACY.md.
