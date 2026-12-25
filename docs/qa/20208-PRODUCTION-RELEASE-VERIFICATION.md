# KOMBAX 20208 — verificación de publicación, 25 de diciembre de 2026

Base: main 20207, eb6a3a3416689a102025c0a83f7296af5d757d9b. Se recuperó el ZIP acumulativo completo y se comprobó su árbol Git original bfe01bbc8249fb575bb27a70b95625599359a1f5. No se han eliminado archivos históricos.

## Backend
- 19/19 migraciones de esta revisión instaladas en Supabase de producción (historial kx_20208_*). Permisos EXECUTE, RLS y ausencia de acceso directo a tablas privadas verificados.
- Control positivo de lectura con contexto SQL de un propietario de federación demo activa: afiliaciones, coordinación, renovaciones, competiciones, finanzas y ámbito exacto. Club demo: listado de cobros, cuentas y totales. No se ha iniciado sesión como ese usuario ni se han creado cobros.
- Edge desplegadas: stripe-webhook v12, stripe-checkout v16, stripe-refund v5, stripe-oneoff v1, notification-dispatch v23 y health v47. Los endpoints de pago rechazaron ausencia de autenticación; webhook rechazó firma inválida; dispatch rechazó llamada no autorizada. Health devolvió HTTP 200, build 20208, db ok.
- El cron de notificaciones está activo cada minuto. El procesador de avisos puntuales conserva la opción de desactivación explícita. No se ha disparado ninguna operación de cobro.
- Los módulos institucionales y los cobros manuales (efectivo/transferencia) se habilitan para identidades autorizadas por las políticas existentes. Tarjeta de cobro puntual y NFC nuevos permanecen desactivados: no hay cuenta conectada de prueba operativa. La factura fiscal SIF y la OCR de escaneos no se certifican.

## Frontend
- Node 22.24.0, flags de producción definidos en netlify.toml. Gate legal y 215 suites: PASS, 0 P2 conocidos, 0 fallos nuevos. Compilación: 880 archivos, 565 JavaScript, 1736 imports Linux y artefacto sin demos.
- Chromium aislado: panel Federación en 360/390/768/1280, Marca en 360/390/430/768/1280 y Finanzas Marca/Federación en esos cinco tamaños cada una: 19 escenarios PASS. Se verificaron permisos, navegación, filtros, moneda, PDF y cambios de contexto. Fixtures de pruebas, no cuentas reales ni operaciones financieras.
- Las pruebas de cuenta Stripe real, PWA Android instalada y Marca activa de producción quedan fuera de esta acreditación. No hay marca activa elegible al comprobar el backend. No se usó IA de Netlify.
- La comprobación de navegación pública detectó una excepción en Descubrir por falta de config.js antes de cargar Assist. Se corrigieron Descubrir, Privacidad, Términos y Seguridad infantil, conservando el acceso público y la configuración no privilegiada. Ocho escenarios Chromium (390/1280) sin excepciones ni desbordamiento, un único lanzador por página; se añadió una aserción de orden de carga a la prueba de publicación.
