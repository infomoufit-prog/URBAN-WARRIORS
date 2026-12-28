# KOMBAX Events — Sorteos y Patrocinadores Premium
Fecha: 28-12-2026. Candidato de revisión, no activado en producción.

## Producto y navegación
- Events > Mis eventos > Gestionar evento > Complementos Premium > Sorteos Premium / Patrocinadores Premium.
- No se crea un módulo duplicado de identidades. El patrocinador es la entidad aceptada del evento existente (principal, oficial o patrocinador), externa o perfil KOMBAX.
- El organizador crea uno o varios sorteos y asocia opcionalmente una marca. Cada marca dispone de su tarjeta y varias activaciones independientes, con título, descripción, indicaciones/entregables, imagen y fechas.
- Reutilizar álbum y upload existente del evento: foto visible, ID del mismo evento, sin copiar blobs ni autorizar URLs privadas. El cartel/banners se pueden reutilizar desde el álbum. Las imágenes retiradas/expiradas no se pueden volver a asociar.
- Borrador persistente, edición con revisión optimista, archivo; confirmación por readback. Nunca publicar por guardar.
- No alterar el porcentaje del constructor obligatorio ni bloquear la publicación del evento por no adquirir este complemento.

## Alcance implementado en la rama
- UI de ambos estudios, menú bajo capacidad eventPromotions2027, carga dinámica y estilos exclusivos.
- SQL REVIEW con tablas privadas, RLS sin acceso directo y una RPC autenticada con autorización existente de gestor de evento, entitlement explícito por evento y validación de relaciones y multimedia.
- Sin habilitación producción, sin filas entitlement iniciales, sin migración aplicada. Feature flag de preview aislado solamente: KX_ENABLE_EVENT_PROMOTIONS_2027_PREVIEW. No habilitar producción mediante configuración manual.
- No hay inscripción, selección de ganadores, notificaciones ni cobros operativos en esta fase. Los textos nuevos están en español; traducción a los ocho idiomas y pruebas de accesibilidad antes de release.

## P1 — Publicación promocional
1. Definir promotor responsable, bases versionadas, premios y valor, territorialidad, elegibilidad, fechas/zona horaria, política de cancelación, entrega y protección de datos. Validación legal/fiscal por jurisdicción. Propuesta inicial: participación gratuita, sin compra, sin recargo, sin premios monetarios, solo mayores de 18; no apuestas ni rifas de pago.
2. Gate servidor por plan/entitlement, aprobaciones del organizador y aceptación de las marcas. El plan Premium de club no otorga por sí solo derechos de gestión de un evento.
3. Estados borrador -> revisión -> publicado -> abierto -> cerrado -> resultado -> entregado, con cancelación y trazabilidad. Bases y premios bloqueados al abrir. Ninguna edición silenciosa; versionar/cancelar con aviso.
4. Ficha pública dentro del evento con foto, patrocinador, premios, fechas y bases; si el evento no es público no elevar su visibilidad. Compartir enlace y QR al sorteo; navegación de vuelta a Events. Participación tras autenticación y comprobación de elegibilidad, una cuenta por sorteo. Sin obligar a comprar entrada, seguir redes ni entregar datos para marketing. Consentimiento comercial opcional, separado.
5. Resultados: cerrar inscripciones en servidor, congelar participantes elegibles, seleccionar con RNG criptográfico y muestreo sin sesgo sin reemplazo, transacción y bloqueo, idempotencia, registro auditable de método/fecha/acta sin publicar datos personales, suplentes conforme a bases. Sin repetir selección para favorecer a nadie. Entrega y aceptación documentadas.
6. Mis sorteos y avisos opt-in por KOMBAX; no publicar nombre completo sin autorización y no exportar listas a marcas. Retención/borrado y atención a derechos. Las marcas reciben métricas agregadas y no datos de participantes.
7. Si se estudian modalidades de pago o vinculadas a entradas, tratarlas como producto separado bloqueado hasta revisión jurídica/fiscal y aprobación CEO; no reutilizar Stripe Ticketing para vender participaciones.

## P2 — Patrocinadores y activaciones
- Organizador: inventario de espacios (principal, oficial, colaborador, photocall, lona, streaming, cartel, pantallas y redes), propuesta, aprobación y calendario de entregables, archivos y control de visibilidad.
- Marca con perfil KOMBAX: acceso a su propio espacio mediante invitación aceptada y permiso limitado a sus activaciones. Proponer premio/sorteo o creatividad, no gestionar otros sponsors, participantes, finanzas, entradas ni el evento. El organizador aprueba la publicación final. Marca externa gestionada por organizador sin cuenta ficticia.
- Ficha pública marca: logo, descripción, enlace seguro, premio patrocinado, llamada a visitar perfil/Showcase, solo assets aprobados.
- Métricas agregadas: visualizaciones, clics, participación y entregas; medir realmente, deduplicar tráfico, no inventar audiencia. Informes de patrocinio exportables.
- Paquetes de visibilidad y condiciones económicas: propuesta pendiente de decisión CEO, sin precio inventado ni cobro automático. Integración facturación/Stripe solo tras definir contrato, impuestos y permisos.

## P3 — QA y publicación
- Probar propietario, organizador, marca invitada/retirada, usuario ajeno y espectador; acceso cruzado denegado incluso por RPC; roles revocados, cambio de identidad, concurrencia, assets retirados, evento cancelado, cierre en zona local.
- Browser Android físico y Chromium 360/390/430px, teclado, lector, traducciones, subida/reutilización de imagen, offline/errores y readback. Pruebas independientes para publicación, participación, resultado, entrega, sponsor metrics.
- QA con datos ficticios y backend aislado; revisar permisos y advisors; revisión legal, flags y GO explícito. No usar IA Netlify. No hacer merge a main ni deploy durante esta fase.

## Revisión normativa de alcance (28-12-2026)
La Dirección General de Ordenación del Juego distingue las combinaciones promocionales sin sobreprecio del juego regulado, y advierte que pueden existir obligaciones fiscales aunque no se exija licencia estatal. Fuente oficial: https://ordenacionjuego.es/operadores-juego/rifa-juego-ocasional/combinaciones-aleatorias-fines-publicitarios-o-promocionales . No se certifica el cumplimiento de una campaña concreta ni su régimen autonómico/fiscal. Hasta revisión específica con bases, responsable y territorio, el P1 no se habilita en producción. El P0 privado no cobra, no selecciona ganadores ni publica una campaña.
