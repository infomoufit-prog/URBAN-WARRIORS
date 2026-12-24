# KOMBAX — revisión premium de 20206 (candidato 20207)

**Estado: rama de revisión. NO fusionar, migrar ni desplegar a producción sin decisión de Bryan.** Base publicada `ff8936884c5a8b9c830450b5b118da0d328bf067`, build 20206. Las correcciones independientes de Dot se han reconstruido sobre esa base. El patch original de Chus `0001-Fix-20206-regression-blockers-from-Chus-testing.patch`, commit local `6b6c486`, aún no se ha recibido: no afirmar que se haya aplicado ni que haya sido comparado línea por línea.

## Alcance implementado

- Menú contextual común: iconos oficiales de producto, mismo orden y paleta LED que Club; área de gestión plegada por identidad, Mi perfil único, Mis espacios, soporte y navegación independiente de permisos. Estado activo persistente, distinción de Alumno y Espectador, Marca comparte estilo y acceso Business Hub. Cabecera y menú probados en local; las imágenes de `docs/qa/chus-20207/` son **capturas controladas del navegador con fixtures QA**, no pruebas de una cuenta real ni de una PWA instalada.
- Sport ID y carnet digital: validez, titular elegible desde 16 años, comprobación servidor del club y alumno exactos, protección de revocación y niveles superiores Owner. PDF/imprimir digital independiente, retrato permitido, QR solo cuando corresponde, ID, disciplina y datos deportivos realmente disponibles. Peso solo declarado y ligado al perfil exacto; no se inventan guardia, altura ni alcance. No se convierte una demostración en una credencial oficial.
- Social: scope de club filtrado antes de ranking/paginación mediante nueva RPC, no disponible a espectador ni otros perfiles sin vínculo; denegación sin alternativa automática al feed general. Mantiene el catálogo público independiente.
- Events: edición y lista Mis Eventos por organizador exacto, efectivo canal público, historial y cancelación conservados, póster completo, fecha con año, estado publicado distinto de Descubrir. Showcase/Events y Social: controles de traducción agrupados por contenido, no se ofrecen si el idioma coincide; si se desconoce el idioma se detecta antes de prometer traducción. No se amplían políticas públicas.
- Finanzas: PDF descargable de recibos/borradores, revisión previa a la emisión, documentación informativa diferenciada de fiscal, informes privados con tablas, gráficos, presupuesto y trazabilidad, gastos y NIF autorizado, saldo pendiente separado de vencido. Archivo interno: acciones secundarias plegadas, restauración sin salto al inicio y avisos que no interceptan confirmaciones; búsqueda existente con índice de PDF revisado. La emisión fiscal SIF y OCR de documentos de imagen no están habilitados.
- Administración: correos enmascarados en listados, código general revelado mediante acción explícita, acciones de invitación agrupadas y confirmaciones existentes, estado de sesiones pasadas. No se crean datos ni envían correos reales.
- Activación: lista de estados reales de Marca/Federación/Competidor según datos y capacidades de su espacio, sin conceder derechos. Recorrido DEMO exclusivamente local, sello visible, no abre módulos reales ni tiene acceso a red, se elimina del artefacto de producción; no crea perfiles verificados, registros, Stripe ni documentos reales.
- Assist: ayuda local con guías verificables, memoria de temas efímera por cuenta/identidad/rol, preparación de acciones con revisión, consulta generativa con elección explícita y sin texto libre privado, revisión humana de aprendizaje. Flujo de adjuntos con validación de formatos, previsualización CSV local de hasta 200 filas, comprobación opcional de posibles duplicados en el club mediante RPC privada por rol y caso exactos, sin crear alumnos ni guardar propuestas, subida privada explícita y análisis posterior separado con advertencia de anonimización; no se autoejecutan altas ni se transmite el fichero al seleccionar. No se ha certificado OCR ni un agente autónomo con datos reales. El Edge generativo productivo preexistente `kombax-usage-help` v16 y `kombax-assist-r38` difieren de la copia fuente: no sobrescribirlos sin reconciliar su código y permisos. Se corrigió la fuente de r38 para no reenviar registros de migración ni el historial privado al modelo; solo recibe cifras agregadas disponibles. La variante local de alta automática no se persiste ni importa hasta disponer de una arquitectura aislada de propuestas y un bloqueo servidor de IA. Evitar analizar con proveedor archivos con datos personales de alumnos; utilizar revisión privada local o copias anonimizadas.
- Meta: el backend actual ya dispone de `kombax_meta.can_manage` para miembro activo propio (edad mínima 16) y deniega EXECUTE directo a anon/authenticated. Pruebas aisladas preservan los roles; conexión OAuth/Meta real no repetida. Sandbox Commerce/Stripe: la función de modo `stripe-environment` se desplegó con 20206 y exige autenticación; no realizar KYC simulado sobre producción ni activar cobros reales. Se requiere una cuenta de prueba autorizada y proyecto aislado para prueba completa.

## Migraciones REVIEW, sin aplicar

| Archivo | Alcance |
|---|---|
| `core_2027_social_club_feed_REVIEW.sql` | Feed exacto club/actor, permisos y filtros |
| `core_2027_event_exact_actor_REVIEW.sql` | Edición y listado exactos, catálogo público efectivo |
| `sport_id_v3_account_eligibility_REVIEW.sql` | Elegibilidad real y comprobación club antes de imprimir |
| `core_2027_finance_report_supplier_tax_REVIEW.sql` | NIF proveedor en informe autorizado |
| `core_2027_assist_local_csv_duplicate_preview_REVIEW.sql` | Comprobación de posibles duplicados CSV sin IA ni escrituras |

Revisar definiciones vivas y hashes, validar roles con pruebas aisladas y aplicar únicamente después de autorización explícita. Si estos RPC no están aplicados, las nuevas rutas fallan de forma segura: no publicar el frontend por separado.

## Pruebas, evidencia y límites

Las pruebas focales SQL y controles de interfaz han utilizado datos sintéticos aislados y navegador local; no son certificación de la PWA instalada ni de operaciones en cuentas reales. Revisar la sección final de gate acumulativo. Pendientes: recibir patch original de Chus, retest de Muse desde el icono instalado Android, cuentas reales autorizadas, Meta OAuth y Sandbox Stripe real separados de producción, OCR/SIF y lectura avanzada / automatización de altas con consentimiento. Sin cobros ni correo real ni IA de Netlify.

### Resultado final del gate local — 24-12-2026 20:34 Madrid

Node 22.24.0, flags equivalentes a producción, sin despliegue: **181 suites PASS, 0 P2 conocidos en el gate y 0 fallos nuevos**. 831 archivos sincronizados, 521 módulos JavaScript, 1.520 imports locales comprobados; gate legal y R307 PASS, artefacto 20207 sin QA/demo publicable. Ocho idiomas estrictos (2.101 claves), R79 0 no resueltos, runtime 0 no resueltos. Guía maestra 1.361 comprobaciones, 113 temas y roles de audiencia. Chromium local: navegación 360/390/430/540/768/1280, Social 390/768/1280, eventos y carnet 390/540/768/1280, Assist adjuntos/CSV 360/390/430/768/1280, PDF/finanzas/archivo 390/540/768/1280, traducción agrupada 360/390/430/1280. PDF real extraído con pdftotext, portada separada, gráficos y página múltiple de trazabilidad. No acceso a cuenta real ni PWA instalada, no solicitudes externas reales. Capturas comparativas y del panel Assist en docs/qa/chus-20207.

SHA-256 de las cinco migraciones REVIEW:
62d4847bcc6b72fef97b4f40329b6b0cf7b882fda4c4739805187aa7bc61ea87  supabase/deploy/core_2027_social_club_feed_REVIEW.sql
901545bb22a1e2d9679832cc492f5800a61c56ae512ce88724088e2d07378779  supabase/deploy/core_2027_event_exact_actor_REVIEW.sql
f1f0068899986a2e393a01aff0b3dff2ab729e911f4d8f0944452234cd70fcaf  supabase/deploy/sport_id_v3_account_eligibility_REVIEW.sql
55a9f91346d6ac583c243eb176a1d5d92bcd9954c9eac59968b4d1344006ee58  supabase/deploy/core_2027_finance_report_supplier_tax_REVIEW.sql
c898be62c3bfd11595ff4ba7607cfab54c7c59b37e382d4dd2ca43acbadb0ce6  supabase/deploy/core_2027_assist_local_csv_duplicate_preview_REVIEW.sql
