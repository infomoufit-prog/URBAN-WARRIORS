# Assist: lectura local y formularios personales, review (27-12-2026)

Base exacta e4e0a049594d93d985731ea119eaa2d27a5bb783. Nada en main, producción, Supabase, Netlify ni datos reales.

## Contrato de integración

- `inspectMigrationFiles(files, {localReview:true, signal})` añade metadatos agregados `localReview` (kind/status/reason/counts/pages/sheets/dimensions). Sin opción, validación de firma/tamaño previa a staging como antes. El resultado de inspección no incluye texto extraído ni filas con PII. 
- `readAssistAttachment(file,{signal})` lectura local explícita, devuelve `review` y tablas/texto como contenido **no confiable**, sin instrucciones ni envío a proveedores o memoria. PDF usa worker PDF.js ya distribuido, 20 páginas / 40.000 caracteres / 15s. Las imágenes se comprueban en dispositivo, 16 MP; no se afirma OCR. XLS legacy se conserva como adjunto compatible nativo pero lectura local requiere XLSX/CSV. DOC/DOCX no admitidos en flujo de migración existente: convertir a PDF seleccionable. No se amplía backend/allowlist de staging de forma unilateral.
- XLSX: ZIP limitado 4 MiB por entrada y 24 MiB declarado total, 12 hojas visibles, 2001 filas/200 columnas, descompresión acotada y CRC; externalLinks, binarios, rutas peligrosas, solapamiento, cifrado, entidades XML rechazados; fórmulas excluidas, fechas numéricas sin interpretación automática. CSV UTF-8. `reviewStudentAttachment` requiere tabla única sin fórmulas, <=200 alumnos, nombre/apellidos, email opcional, detecta duplicados internos; conflicto BD sigue RPC nativa con autorización y confirmación aparte. No importa ni crea cuentas. 
- Handoff efímero se limpia al cambiar cuenta o identidad y pagehide. UI integración en rama del agente workspace; extracción abortable al navegar, no raw text en guía/historial. 
- `personalWorkflows` ofrece preparación de acceso a formularios nativos (perfil, carnets, solicitudes, horarios, pagos, competiciones y licencias) según contexto, devuelve claves localizadas y ruta; no llama a repos ni modifica nada. Permiso real lo valida formulario/RLS. En perfil gestionado `identity_profile` requiere navegación nativa, no hash global. 
- Ocho idiomas en copy local. Ninguna clave, coste IA o dependencia nueva de runtime.

## Evidencia local
- Node test-assist-personal-workflows: PASS (scope exacto, rechazo actor/contexto/rol ajenos, campos no permitidos, rutas nativas, 8 idiomas).
- Chromium real 360/390/430/768/1280: 5/5 PASS lectura XLSX deflate/shared strings, duplicado, fórmulas omitidas, PDF texto real generado con pdf-lib, PDF sin texto, PNG, rechazo ZIP sobredimensionado y traversal, metadatos sin PII, sin peticiones fuera del origen.
- test-assist-attachment-preparation: PASS, test-assist-local-csv-preview-isolated: PASS PGlite control de roles y mismo club.
- Integración UI completa y suite acumulativa corresponde a rama raíz; Android PWA físico, OCR, proveedor GPT, cargas remotas y documentos legacy no certificados. No deployment.
