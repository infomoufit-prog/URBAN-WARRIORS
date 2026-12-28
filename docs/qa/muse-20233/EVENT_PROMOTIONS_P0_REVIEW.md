# Events: estudio Premium de sorteos y patrocinadores, P0
Base revisada: 73ace6a118ccaff31491345f540d6e2813ed571b. No producción.

## Evidencia
- Modelo JS + PGlite: frontend/SQL de autorización, entitlement cerrado, borrador premio/activación, relación exacta de patrocinador/foto, revisión optimista, edición, archivo, aislamiento entre gestores, revocación del gestor, cuenta bloqueada y evento cancelado; ejecución directa anon/service_role denegada, sin publicar/seleccionar ganadores.
- Chromium real con transporte y datos sintéticos, 8 idiomas y 360×800, 390×844, 430×900, 540×900, 768×1024, 844×390 y 1280×900. Guardado/edición/archivo de sorteo, asociación de foto y patrocinador, guardado de activación, ausencia de petición externa y desaparición del modal al cambiar de contexto. Sin dinero, sin mensajes.
- Auditoría copy strict: 396/396, cero pendientes en ambos módulos; claves de estudio validadas adicionalmente en ocho traducciones.
- Build local 1073 recursos web/dist/Android sincronizados. Android instalado y lector físico no probados.

## Gate pendiente de activación
La migración REVIEW no se ha aplicado. RLS sin acceso directo y una sola RPC autenticada con comprobación servidor de gestor de evento y entitlement por evento. Tabla privada `kx_event_promotions_private.entitlements`, sin registros iniciales ni mecanismo de concesión Owner en esta fase. El flag `eventPromotions2027` solo se activa en preview aislado con `KX_ENABLE_EVENT_PROMOTIONS_2027_PREVIEW=true`; el artefacto de producción lo fuerza a false, incluso con variable homónima de producción.

Para habilitar P0 a organizadores autorizados cuando Bryan dé su OK: (1) revisar seguridad, migración y pruebas sobre producción sin datos reales, (2) introducir RPC Owner MFA revocable y auditada que registre únicamente un evento validado, habilitado y con contratación del complemento conforme a condiciones; ninguna asignación global o por mera tarifa Premium, (3) cambiar guard de compilación a habilitación explícita del flag P0 con versión backend certificada, sin ligar la ganancia de derechos a dicho flag, (4) probar denegación de organizadores ajenos, cancelación y revocación, (5) revisión y despliegue autorizados. No sembrar entitlements por defecto. No hay publicación, participación pública, sorteos de pago, elección de ganadores ni cobro.

P1/P2 quedan sujetos al plan de producto y revisión jurídica, no implementados en este P0.
