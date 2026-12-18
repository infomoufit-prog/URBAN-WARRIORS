# R312 · Prueba aislada de acceso de inscritos a Events

No es un chat, no se ha conectado en la aplicación, no se ha desplegado. Incluye una comprobación booleana estrictamente aditiva, ningún evento habilitado por defecto y ninguna modificación de Club, Social o Events existentes.

Contrato auditable:
- 159_kombax_events_foundation_20090.sql: evento público de Kombax, separado de Mi Club → Eventos.
- 161_kombax_events_fighters_fight_cards_20092.sql: inscripción exacta (evento_id, competidor_social_profile_id), origen kombax y estado aceptada; excluye filas externas/manuales. creado_por y presentado_por_social_profile_id no acreditan al inscrito.
- 20261014221616_social_identity_resolution_r271.sql: titular de una faceta personal directa mediante perfiles_kombax_directos.perfil_id; esta prueba es deliberadamente más estrecha, solo d.tipo='competidor', ambos perfiles activos, sin delegación.
- 308_kombax_registration_birth_date_contract_r117.sql: fecha canónica de la cuenta. Ausente/desconocida/menor se deniega; fecha declarada no constituye verificación independiente.
- La visibilidad pública de la ficha no otorga acceso ni se activa por acceder; no se necesita publicar la ficha existente. Ser organizador, comprador, seguidor o representante no da acceso. Una cuenta que además tenga una inscripción propia aceptada se comprueba por esa inscripción, no su cargo. Retirada, suspensión o cancelación se releen en cada llamada.

Límite antes de ampliar: para inscritos sin identidad de competidor, crear un vínculo privado en el flujo real de inscripción: (event_id, registration_id, authenticated_user_id), registrado solo por servidor y sujeto a acreditación de pertenencia/aceptación y estado de cuenta actual. Clave exacta y única; no migración por correo o nombre ni link según compra. Mantener el estado canónico y cortar acceso al revocar; añadir consentimiento propio de participación en avisos y prueba de edad apta antes de habilitar en un grupo. Mantener separación del equipo de organización y no conceder envío de mensajes con esta comprobación booleana.

Prueba Node22/PGlite con DDL mínimo sintético derivado de los contratos: identidad propia, fechas y baja, evento cruzado, perfil profesional homónimo, externo, organizador, inscripción pendiente, anónimo y sin edad. No equivale a verificar una copia completa ni Supabase hospedado.

