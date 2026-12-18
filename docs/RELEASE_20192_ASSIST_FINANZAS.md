# Kombax 20192: Assist y Finanzas

Base: 20191 (c17e62e8344516ca6e6a483d706eb2bdd3740e08). Versión acumulativa; mantiene los flujos existentes.

- Assist abre un único panel desde la portada, el acceso de ayuda y Mensajería. Su avatar indica espera y respuesta, respeta movimiento reducido y el panel admite ambos lados.
- Finanzas distingue Nuevo cargo pendiente de Registrar cobro. El segundo anota un pago recibido en el circuito autorizado; ninguno inicia un cargo bancario por sí solo.
- Cambios sin migraciones nuevas, cambios de Stripe ni activación de cobros/programadores. Las migraciones históricas que acompañan el código no se ejecutan como un lote.
- Verificación de publicación: comprobar commit remoto, despliegue de Netlify y marcador 20192 en kombax.es. Punto de recuperación: build 20191.
