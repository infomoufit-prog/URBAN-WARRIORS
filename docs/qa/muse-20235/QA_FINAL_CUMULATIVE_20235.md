# KOMBAX 20235 · ampliación final · revisión
Base candidata a34bd4c91293ff5bb9874bec468a0e4c44e6f727. Las diez migraciones de la candidata anterior ya constaban en producción; no reejecutarlas.

## Cambios añadidos
- Mis federaciones (Dirección/Secretaría): Subir archivos en vez de migración, reconocimiento local de PDF seleccionable, análisis de escaneo condicionado por consentimiento/créditos, asociación exacta revisada al miembro, archivo privado y vista/descarga en Personas. No modifica ni verifica la licencia. Ver QA de módulo.
- Ficha deportiva de club: corrige transición de borrador de alumno sin cuenta a la ficha vinculada, conserva ID y revisión. Mensajes y rutas accionables según requisitos de publicación; ver QA del caso Urban San Pedro. Sin publicar personas reales.
- Hoja de inscripción: opcional desde Nuevo alumno y desde la ficha existente, incluyendo altas por Assist. Título, logo, datos, cuota, términos, protección de datos, autorización opcional de imagen separada. Firma simple manuscrita por titular/tutor con enlace opaco efímero, registro privado sellado con huella, copia PDF y archivo; no equivale a firma cualificada. Adicionalmente, capacidad de firma queda invalidada cuando la cuenta que preparó la hoja ya no es activa o la ficha cambia sus datos identificativos. No envío de correos ni PII de test real.

## Evidencia integrada antes de publicación
- Documentos federativos: 35 SQL, 18 modelo y 6 viewports Chromium PASS. CI focal de rama 52356472351 SUCCESS. OCR simulado (sin créditos reales).
- Ficha deportiva: 113 SQL club + 86 federación PASS, 6 viewports nuevos y 10 regresiones anteriores PASS.
- Hoja: 76 SQL PASS, 6 viewports Chromium PASS tras integración, incluida firma y lectura de copia PDF, sin duplicados. Firma/dispositivo real no certificado.
- R79 estricto 5339 candidatos, 0 sin resolver; guía maestra 2931 checks PASS, 166 temas (163 conservados y tres nuevos). Espejos sincronizados en web/dist/APK (1123 recursos al construir).
- Preflight producción de solo lectura: funciones archivo privado 95264fbf5008c7222e06f5a1b657ca1c, bf46fa165b374b6d46a4854082afc8b7, 5c365cd2b76c65a47fbda6fcf12e79a6; funciones anteriores ficha 9feb98fd6e875c0eebcd4890a330ebba, 601cff676226636d118cc126aeae6443, 585bc93cfe299a07d00d000ecce791d4; sesión viva 20e7abb175b469b4b7fd999435b86cc4, owner MFA 8552bcb5439565a8ff217f92764986cd y cuenta activa 732a695181dfcaadc5b007986890eae3. Bucket privado compatible y FK compuesta presentes. Nueva tabla de documentos y esquema de matrícula aún ausentes al preflight.
- Migraciones nuevas preparadas: core_2027_club_federation_document_upload_20235_REVIEW.sql; core_2027_club_fighter_draft_link_REVIEW.sql; core_2027_member_enrollment_sheet_20235_REVIEW.sql. No aplicar si hay drift o CI final no verde.
- Sin cambios en dinero real, pagos, Netlify IA ni datos personales de producción.
