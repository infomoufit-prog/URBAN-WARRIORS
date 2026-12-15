# Auditoría de navegación multiacceso

## Hallazgos
- La cuenta personal, la identidad de publicación de Social y el rol activo de un club son contextos distintos. El selector debe cambiar el espacio, no conceder permisos ni elegir automáticamente con quién se publica.
- La tarjeta Familiar / Tutor y la tarjeta Participante entraban al club sin pedir su rol. Podían recuperar un rol previo distinto al que prometía el botón. El acceso a Mi Showcase también descartaba el rol elegido.
- El selector general no agrupaba marca, gestión de club y familia, ni señalaba el espacio activo.

## Ajuste de esta copia
- Cambiar de espacio abre Mis espacios, con grupos Perfiles de Kombax, Gestión de clubes y Familia y participantes. Indica el contexto actual y conserva la selección abierta si se rechaza el acceso.
- Las entradas familiares solicitan explícitamente familia o alumno. El cambio comprueba las membresías vigentes antes de guardar el rol, mantiene el contexto anterior si falla y no crea otra cuenta.
- Para un perfil de marca se conserva la navegación de su propia identidad; el actor público de Social sigue eligiéndose por separado. Sin nuevos permisos ni cambios de datos.

## Verificación y límites
- Revisado código de entrada, cachés, roles y Social. Probado con contextos ficticios y suites aisladas, no con cuentas reales.
- Antes de publicar: verificar en un entorno aislado con una cuenta ficticia que tenga marca, gestión de club y familia en el mismo club. Probar inicio de sesión, recarga, navegador atrás, una membresía revocada y un cambio de actor en Social sin ampliar los permisos del club.

## Contratos de cuenta, perfil y compra
- La cuenta Auth no crea un perfil público automáticamente. Puede recorrer el catálogo en modo espectador. Activar el perfil Espectador añade interacciones según la política, no publicación propia.
- R118 permite combinar gestión de Club, Marca y Federación bajo una cuenta. El alta no duplica el mismo tipo mientras ya exista un perfil o solicitud abierta; la vinculación familiar es una relación con un club, no una identidad excluyente. Las facultades comerciales y organizativas se comprueban por entidad, estado y servicio habilitado.
- Showcase separa comprador de vendedor. El comprador inicia sesión y debe cumplir los requisitos de edad y términos. El producto y la cuenta de cobro del vendedor deben estar habilitados. El código de compra no exige un perfil público de Marca, Competidor o Espectador. Una ficha de servicios profesionales no equivale a un producto con carrito.
- Comprobación de solo lectura del catálogo de funciones del backend: existen las puertas de edad y compra de Showcase, y los controles de identidad. No se consultaron cuentas ni se probaron pagos. La función de edad referenciada por Checkout existe en el backend revisado pero no aparece definida dentro del historial de migraciones de este ZIP; antes de una instalación nueva debe verificarse que ese contrato forme parte de la base autorizada.
- Regresión revisada con datos ficticios: compatibilidad de facetas, bloqueo de duplicados, cambios de rol, comprobaciones de compra, aceptación previa y ausencia de cobro automático. Pendiente E2E en Supabase aislado y Stripe de prueba.
