# Sport ID / Mis espacios · build 20200

- Base estable: `29e8195eadeb98d6b0e0c981d4b4ad6884d5edb7`. Rama acumulativa recuperada en `b2c6874ce04495100cf7f1793d18b396b030d103` (15 commits por delante, sin divergencia al inicio).
- Migración incremental: `supabase/deploy/sport_id_v2_eligible_club_REVIEW.sql`. Conserva la migración v1 y el carnet digital. Ejecutar contra el esquema v1 revisado, no contra una base vacía.
- Foto de Sport ID local en navegador, sin upload ni nuevo bucket. Privacidad: 16–17 años, QR devuelve vigencia y nivel, no nombre; las insignias públicas siguen reservadas a adultos con consentimiento.
- La RPC de club exige dirección/coordinación activa, club activo, ficha activa, cuenta propia vinculada, modo alumno, edad coincidente y confirmación de cuenta; bloquea titular existente, superior o revocado y audita emisión. Owner conserva aprobación de nivel superior, revocación y filtro por nivel.
- Mis espacios conserva los nodos y sus manejadores; añade accesos de cuenta, identidad contextual, navegación adaptable y contraste violeta/plata. Los espacios privados no heredan la identidad pública de otro perfil.
- Validación aislada: `node scripts/test-sport-id-v2-isolated.mjs`, `node scripts/test-sport-id-club-ui.mjs`, `node scripts/test-sport-id.mjs`, `node scripts/test-sport-id-owner.mjs`; pruebas de navegador `qa/browser-sport-id.mjs` y `qa/browser-identity-account-shortcuts.mjs` con fixtures, no datos reales. Debe completarse `npm run release:build` antes de publicación.
- El esquema real anterior coincidía con las funciones v1 (MD5 del cuerpo); los campos necesarios y ACL se comprobaron por metadatos. Buckets de documentos, perfiles y carnet permanecen privados; fotos de Sport ID sin persistencia. No se certifica una sesión física de Android ni una emisión para alumnos reales mediante fixtures.

No introducir credenciales, realizar cargos reales ni emplear IA de Netlify.

## Resultados de validación local
- Node 22.24.0: compilación integral de publicación con 146 controles superados, 0 avisos históricos y 0 fallos nuevos; 774 archivos de fuente sincronizados, 474 módulos JS y 1.297 imports validados. Artefacto production generado con los mismos flags de Netlify y sin datos demo locales.
- i18n: 2.077 claves por idioma, 8/8, auditoría R79 con 0 textos sin resolver.
- Navegación: fixture Chromium 390/768/1280 px; Sport ID/Owner 390/1440 px, QR, PDF y controles de emisión con RPC simuladas; pruebas SQL aisladas ejercen funciones reales en PGlite.
- Producción Supabase: metadatos de columnas, ACL y RLS comprobados, sin escrituras. La migración aún no se ha aplicado; no se puede certificar emisión real. El acceso a GitHub para actualizar la rama requiere autorización operativa del conector; la creación del árbol se interrumpió sin confirmación. Main se comprobó sin cambios.

## Comprobación posterior del backend y publicación
- Migración `sport_id_v2_eligible_club_20261222` aplicada correctamente al proyecto productivo. MD5 de las 11 funciones nuevas o sustituidas coincide con el SQL revisado; las 3 tablas privadas tienen RLS, sin SELECT/INSERT/UPDATE por roles cliente directos. RPC de emisión y lista deniegan EXECUTE a anon; helper privado sin EXECUTE de cliente; revisión de servicio permanece restringida. QR de prueba inexistente rechazado. No se emitieron carnets reales.
- SHA-256 de la migración: `9c1b68205d9cfdfa197504b2ccd861bbffb7938b2766a07f1e0d1964fc756bed`.
- GitHub remoto comprobado: `main` sigue 29e8195eadeb, rama de trabajo sigue b2c6874; por tanto la publicación del frontend no se ha realizado. CLI Git no dispone de credenciales de escritura y la operación del conector para crear el árbol fue interrumpida. No reintentar sin resolver esa autorización. El antiguo frontend sigue operativo con las RPC previas compatibles.

## 23 diciembre · comprobación Events antes de publicar
- Producción: siete fichas accesibles desde portada sin cuenta; ocho fichas con sesión real autorizada (incluye evento privado). El detalle autenticado de Chus muestra cartel, combate, participantes y álbum. Permisos EXECUTE de RPC pública para anon/authenticated y cartelera interna solo authenticated confirmados en Supabase.
- Auditoría visual: siete imágenes rotas en la cartelera interna, concentradas en Noche de Impacto, Interclub Jiu-Jitsu y Seminario Muay Thai. Los tres álbumes con fotos almacenadas (Velada Chus 4, Seminario Chus 3, Moufit 2) cargaron 9/9. Las fichas auditadas no tenían vídeos almacenados que reproducir. El evento privado no muestra álbum ni imágenes rotas.
- Corrección: el frontend reutiliza exclusivamente los seis carteles/banners autorizados ya presentes en producción; no publica otros assets de demostración, no añade álbumes ficticios a producción, conserva referencias de Storage y presenta siluetas/iniciales para retratos/logos no disponibles. No se toca Storage ni los ACL de las RPC.
- Pruebas: `test-events-published-media-20200.mjs`, `test-tester-r337.mjs`, `test-events-cartelera-p1.mjs`, navegación Events 12/12 y Sport ID SQL aislado aprobados. Seis WebP decodificados y presentes en publish, carpeta demo excluida. Compilación Node 22.24.0, flags de producción: 146 PASS, 0 P2, 0 fallos nuevos; 474 archivos JS/1298 imports. Pendiente comprobar la corrección una vez desplegada en kombax.es.
