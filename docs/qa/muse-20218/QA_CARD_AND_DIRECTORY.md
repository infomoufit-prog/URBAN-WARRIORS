# KOMBAX 20218 · corrección de recorrido de carnet y ficha

Base publicada: 20217, `568eaccb79a6750be5120da7fa901c42254f50fc`. Bryan informó de la primera emisión real y de tres incidencias el 26/12/2026. Consulta agregada de producción de solo lectura: 1 carnet privado, 2 consentimientos, 1 plantilla, 0 autorizaciones de detalle web. No se lee ni copia ningún dato de alumno. No se cambió producción para esta revisión.

## Foto local del carnet privado

El interruptor de retrato local estaba cerrado. El módulo permite selección de foto JPG/PNG/WebP, normalización a JPEG sin EXIF, confirmación visual y revalidación servidor antes de impresión. Solo con autorización específica de impresión/retrato por el titular adulto o tutor verificado; nunca Storage ni datos en QR. El gestor puede sustituir la imagen local con QR vigente sin reemitir. Si la autorización cambia, la revisión anterior queda invalidada y se genera una nueva copia, no un duplicado de titular. Se mantienen 13 paletas, consentimiento, revocación y separación de carnets. El interruptor de producción requiere aprobación expresa antes de activarlo.

Pruebas: 17.474 comprobaciones de modelo/contraste, 152 acciones de acceso, cinco anchos (360, 390, 430, 768, 1280) en Chromium con renderer real y backend fixture; impresión, cambio foto sin escritura, revalidación negativa y retirada. No certifica cámara/PWA física ni un retrato real de un alumno.

## Descubrir

El catálogo autenticado tiene una ficha elegible; el directorio web necesita opt-in explícito del titular y no había publicaciones. Se corrige filtro implícito España y se distingue vacío por filtro de falta de publicaciones. Tras guardar la ficha visible se abre el consentimiento web opcional con casillas inicialmente desmarcadas; se invalida el flujo si cambia espacio o sesión. No publicar el perfil demo de Muse en su nombre.

Pruebas: 26/26 SQL aisladas de catálogo, prueba detalle v2 adulto/privacidad/retiro, QR raster decodificado con jsQR, cinco anchos de directorio anónimo y cinco anchos de editor + publicación consentida, con fixture de red exclusivamente local; filtro todos países, reset, vacío, y rechazo de cambio de contexto. La prueba real de titular sigue pendiente.

## Fichas desde Mi Club

Mi Club → Personas → Alumnos → Gestionar fichas deportivas. Presenta también estados de propuestas previas, permite borrador privado de socio propio activo incluso sin cuenta vinculada, nombre deportivo opcional. El titular adulto vinculado, desde Descubrir → Crear carnet → Propuestas de mis clubes, puede aceptar/rechazar. Debe contar con identidad Competidor propia; la nueva ficha sigue privada y el titular completa disciplina, peso, historial y opciones de publicación. La propuesta no es licencia ni Sport ID. No crea cuentas o identidades ajenas, no altera una ficha existente y rechaza accesos de otro club. SQL aditivo privado, RLS, RPCs autenticadas, sin cambios de producción.

La ficha se confirma con revisión exacta: editar nombre, retirar, reabrir o resolver incrementa revisión; una decisión obsoleta se rechaza. 32/32 SQL aisladas incluidas en gate, 8 idiomas y pruebas de permisos, datos obsoletos y duplicados. Ningún permiso de publicación automática.
Prueba de interfaz final: cinco tamaños (360/390/430/768/1280), nombre deportivo y persistencia de propuesta, alumno sin cuenta, propuestas previas visibles, titular sin identidad Competidor no acepta, después acepta con revisión exacta. Backend local fixture, no certifica sesión real.
