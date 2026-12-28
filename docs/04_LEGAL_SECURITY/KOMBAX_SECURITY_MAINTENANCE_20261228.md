# KOMBAX — Plan permanente de seguridad y defensa
Fecha 28-12-2026. Revisión defensiva autorizada sobre KOMBAX. No publicación ni cambios de Auth/SQL en producción en esta fase.

## Evidencia inicial de producción
- public: 234 tablas con RLS; storage: 10 con RLS; ninguna sin RLS en esas dos áreas.
- Vistas public: 7 de 7 con security_invoker; 0 vistas no invoker con grants de lectura a roles cliente. 129 tablas RLS sin policies en public/storage, revisar intención de denegación.\n- Storage: 30 buckets privados; 2 públicos (club-public-media y kombax-public-media), con límites de tamaño y tipos MIME. Verificar que sus objetos son exclusivamente publicables.
- Advisor: advertencia de protección de contraseñas filtradas; avisos agregados de funciones SECURITY DEFINER ejecutables por anon/authenticated; info de RLS sin policy (puede ser denegación intencional).
- 77 funciones SECURITY DEFINER en public ejecutables por anon y 976 por authenticated; ninguna sin search_path explícito. Estos son inventarios de superficie, no 1.053 vulnerabilidades: hay intersección y RPC legítimas.
- Cliente guarda tokens en localStorage; CSP de producción existente; reautenticación para cambiar contraseña y recuperación por código. No afirmar protección completa contra XSS ni MFA obligatoria sin comprobar configuración real.
- Cambios candidatos: generación de autenticación impide restauración de una sesión antigua por respuesta tardía; validación del destino de subida TUS, aislamiento por usuario, sin redirecciones, no-store y credenciales omitidas en API y transferencias. Pruebas sintéticas, no ataques a producción.

## P0 — Cuentas, credenciales, administración
1. Auth Dashboard: verificar protección de contraseñas filtradas (habilitar si plan lo permite), confirmación email, longitud, cambio seguro y revocación, expiración JWT, rotación refresh y política de sesiones. Fuente: https://supabase.com/docs/guides/auth/password-security . No modificar configuración de producción hasta QA de recuperación, registro, invitaciones, PWA y Android.
2. Propuesta: nuevas contraseñas de mínimo 15 caracteres si único factor; aceptar gestores, pegado y frases; sin rotación periódica arbitraria; bloquear comprometidas/comunes, no aplicar cambios masivos a contraseñas existentes. Alinear UI de los ocho idiomas y validación servidor. NIST SP 800-63B-4 https://pages.nist.gov/800-63-4/sp800-63b.html .
3. MFA TOTP obligatorio para Owner y administración de infraestructura; extender a roles financieros y responsables de clubes mediante enrolamiento, recuperación segura y pruebas. Verificar AAL2 en backend para acciones de alto riesgo; no basta con modal ni flag cliente. Establecer procedimiento de recuperación del último Owner antes de exigir MFA. https://supabase.com/docs/guides/auth/auth-mfa .
4. Rate limits reales servidor, protección contra intentos distribuidos, enumeración y abuso de códigos; CAPTCHA Turnstile/hCaptcha si justificado, primero integrar tokens y probar sign-in/signup/recover. https://supabase.com/docs/guides/auth/rate-limits y /auth/auth-captcha .
5. Revisar duración y revocación de sesiones, recuperación en dispositivo perdido y logout global; validar acceso actual en operaciones de alto riesgo. Migración a arquitectura BFF/cookie HttpOnly Secure SameSite con CSRF si viable en PWA/Android; no reemplazar localStorage improvisadamente ni simular HttpOnly en JS.
6. GitHub, Netlify, Supabase, Stripe y Resend: MFA, cuentas individuales, privilegio mínimo, tokens limitados, secretos exclusivamente servidor, escaneo de historial y rotación si exposición confirmada, reglas de ramas/CI y backups.

## P1 — Acceso a datos, roles, APIs
- Clasificar cada RPC privilegiada: pública por diseño, autenticada con actor y ámbito, servicio interno. Verificar explícitamente auth.uid(), permisos reales y sujeto/tenant/evento; casos cruzados, revocación, tutor e hijos, menores, Owner/support, varias identidades. Revocar EXECUTE solo a funciones cuyo contrato lo permita; no retirar toda la API en bloque.
- Revisar vistas, RLS de select/insert/update/delete, grants, search_path, funciones internas, Edge endpoints, validación de JWT y rol real, límites de carga y recursos. No autorizar por metadata modificable ni confiar en IDs cliente.
- Storage: MIME/decodificación, tamaño, path por propietario, URL firmada breve, revocación, borrado; prevenir contenido activo, malware, fuga de ficheros, URL/redirect no autorizada, acceso cruzado. Auditar datos públicos y consentimiento, especialmente menores.
- Finanzas/Stripe: firma de webhook en cuerpo original, protección replay, idempotencia, cuenta Connect/moneda/importe verificados servidor, estados y conciliación; nunca fiarse del precio de cliente.
- Social/Mensajería/Events/Showcase/Sorteos: texto escapado/sanitización, URLs seguras, límites de abuso, privacidad, acciones de moderación y acceso exacto. No habilitar nuevas features hasta certificar su propio backend.
- Frontend: CSP sin unsafe-inline en script ni unsafe-eval; comprobar cabeceras reales, evitar XSS/CSRF/clickjacking, dependencias fijadas, CSP Report-Only antes de endurecer recursos para no romper flujos. No almacenar credenciales ni datos de menores en telemetría.

## P2 — Vigilancia y recuperación
- Inventario de activos y responsable; alertas de errores 401/403/429 anómalos, accesos críticos, cambios de permisos, volumen anómalo de descargas, webhooks y errores 5xx. Ajustar umbrales a línea base; no guardar contraseñas/tokens/cuerpos privados en logs.
- Confirmar retención, backups y PITR del plan, prueba de restauración aislada (base y Storage), RPO/RTO y plan de respuesta: contener, preservar evidencias, revocar/rotar secretos afectados, restaurar, evaluar obligación de comunicación y documentar. No declarar incidente a partir de un aviso de linter.
- Revisión diaria de alertas, semanal de permisos/dependencias y mensual de restauración/ejercicio de incidentes según criticidad. Cada release: QA de seguridad, comparación advisors, pruebas negativas de rol, escaneo de secretos y dependencias, rollback y smoke test.
- Entregables: matriz de permisos, evidencias por módulo, riesgo/impacto/mitigación, lista de cambios, pruebas y GO/NO GO. Ningún pentest destructivo, carga de fuerza bruta ni ataque contra terceros. IA Netlify = 0.

## Puerta de salida
No hacer merge ni deploy hasta verificar CI completa, compatibilidad del candidato con otras ramas, prueba de cuenta/recuperación y carga multimedia en Android físico, cambios Auth coordinados y aprobación de publicación. Ninguna aplicación puede garantizar riesgo cero.

## Evidencia CI inicial
Run 52384888809: PASS de carreras de sesión, validación de TUS, build 1123 archivos web/dist/Android, regresión de cuenta y seguridad R307, npm audit --omit=dev: 0 vulnerabilidades notificadas. Las pruebas son sintéticas y no certifican ausencia de vulnerabilidades ni cobertura en Android físico. SQL de inventario reutilizable: supabase/audit/security-posture-readonly-20261228.sql.\n