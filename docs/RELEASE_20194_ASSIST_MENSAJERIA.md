# Kombax 20194: restauración de Assist y tarjetas de chat

Base acumulativa: eefe842 (20192 en producción). La propuesta 20193 no fue publicada.

- Portada única con los assets de Kombax. Se restaura «¿Necesitas ayuda?» tanto en la portada como en el botón flotante, que abre el mismo chat que «Hablar con Assist».
- Identidad aplicada al hilo abierto: contacto en Social, proveedor y producto en Showcase, sala de coordinación en Events y grupo/avisos del club.
- Foto donde el contrato entrega un avatar reconocido; alternativa con iniciales, emblema o icono neutro. No se resuelven identidades en las salas anónimas de Events.
- Sin cambios SQL, permisos, Stripe ni cobros. Prueba real de portada local móvil: la ventana única abrió desde el acceso público y respondió a una consulta sin cuenta.