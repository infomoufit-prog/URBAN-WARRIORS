# Revisión de carnets, sobre 20206

**Estado:** candidato local; no se han aplicado SQL, cambios de datos ni despliegues.
El patch de Chus no estaba accesible en el repositorio.

## Qué cambia

- Carnet digital propio: acción «Imprimir / guardar PDF» en el editor, ficha A4
  con nombre deportivo, ID, club/disciplina/nivel declarados; peso competitivo
  solo si consta en Discovery para el mismo perfil; retrato JPEG solo si consta
  en Storage autorizado (sin incluir URL firmada en HTML/PDF). QR de acceso a
  ficha únicamente si la lectura vigente del directorio devuelve el ID exacto;
  copia privada sin QR. No presenta el documento como licencia, título ni Sport
  ID físico. La vigencia es la de las licencias independientes.
- Antes de imprimir y reimprimir, consulta de nuevo la ficha propia, autorización,
  contexto, datos y retirada. No imprime una ficha retirada ni reutiliza un
  contexto cambiado. El directorio comprueba sesión/contexto y respuesta exacta.
- Sport ID físico: dos caras 54×85,6 mm, QR, número y fecha del servidor; foto
  seleccionada localmente, no se guarda ni verifica como documento de identidad.
  El estilo y logo oficiales se cargan desde origen local antes de preparar la
  hoja. Comprueba el token, nivel, rol, número y vigencia; para titular, también
  fotografía local y snapshot servidor actual. Para club, permiso vigente y
  vínculo alumno-cuenta exacto a través de nueva RPC booleana.
- SQL REVIEW aditivo: se comprobaron los MD5 de las diez funciones existentes
  contra la metadata real de producción 20206 y coincidían exactamente.
  Ahora las cuentas sin correo confirmado, anónimas, borradas o bloqueadas no
  pueden emitir, consultar/imprimir, obtener insignias ni verificar físicamente.
  Owner conserva capacidad de revocar históricos y aprobación de nivel 2/3.
  No cambia edad mínima 16, privacidad 16–17 ni condiciones existentes de club.
  La nueva comprobación de impresión exige actor emisor, club autorizado,
  alumno propio activo y ligado, token y carnet activos; no devuelve datos.
  La migración no escribe filas y se detiene ante divergencia de las funciones.
- Ejemplos ficticios siguen explícitamente marcados y no generan QR/token
  oficial. No se crean cuentas demo verificadas en producción ni se rebajan
  condiciones de elegibilidad.

## Límites

Peso de Discovery está guardado por perfil; guardia se guarda en otras
identidades de miembro/social, no hay columna de guardia/altura/alcance en
el carnet deportivo. No se mezclan identidades ni se inventan medidas.
Los permisos de cuenta y pruebas con app instalada Android real se verifican
con cuenta autorizada; las pruebas navegador y SQL aquí son aisladas.
La nueva RPC exige ejecutar la migración revisada antes de publicar frontend.
