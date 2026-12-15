# Directorio deportivo y Carnet Kombax

Vista aislada: ejecutar `node scripts/serve-public-directory-r280.mjs`, y abrir http://127.0.0.1:5210/directorio-deportivo?demo=1. Solo escucha en loopback, solo datos ficticios y sin tráfico de Supabase o Stripe. El acceso sin `demo=1` no lee datos mientras el interruptor público esté desactivado.

Experiencia: España inicial, país/zona de entrenamiento distinto de disponibilidad para recibir propuestas, búsqueda sin registro, kg/lb, ficha ES/EN, filtros por disciplina y categoría de esa misma disciplina, club y emisor. Historial con nombres ficticios en esta revisión.

## Antes de publicar
- Conectar el consentimiento autenticado y revocable del atleta, validación de mayoría de edad y verificación real de club/federación con permisos del emisor. El esquema privado queda vacío por diseño. No copiar registros preexistentes automáticamente.
- Contacto autenticado con alcance mínimo y sin exponer contacto personal; no está operativo en la prueba. Vinculación selectiva con Social y medios/historial reales pendiente del flujo de consentimiento.
- Validar en Supabase aislado RLS, migración, rendimiento, carga, retirada de fichas y limitación de solicitudes de lectura. Solo la proyección pública puede usar credencial anónima.
- Mantener `noindex` en demo, filtros y en fichas sin permiso aparte. Antes de abrir indexación, servir HTML con estado y metadatos en el servidor, rutas canónicas y sitemap limitado a páginas útiles / fichas explícitamente autorizadas. Retirada observable también en cachés e índices. Revisar Search Console tras despliegue aprobado.
- Verificar las comprobaciones estrictas de la entrega acumulativa antes de un despliegue nuevo. No se ha tocado el ZIP anterior.

La portada usa el componente original Descubrir y sus tokens de fuente. Cada ejemplo tiene retrato ficticio y vista de captura sin acciones dentro de la tarjeta. El borrador y la retirada del consentimiento pasan pruebas con dos cuentas simuladas. El marcador privado de edad requiere revisor distinto e independiente; el flujo de publicación todavía no está habilitado.