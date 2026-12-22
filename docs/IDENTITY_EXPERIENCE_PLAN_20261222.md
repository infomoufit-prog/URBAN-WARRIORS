# Identity & Experience — plan e inventario de conservación (2026-12-22)
Base: 29e8195eadeb98d6b0e0c981d4b4ad6884d5edb7. Rama aislada; no desplegar hasta QA y autorización.
## Mandato
Conservar todas las rutas, acciones, permisos, datos y vinculaciones. No eliminar ni trasladar sin aprobación del CEO. Mi perfil depende de identidad activa; Mis espacios administra la cuenta y selecciona identidades. Mi Showcase y Mis eventos permanecen en sus módulos; los accesos y servicios existentes en Mis espacios se conservan hasta acordar su eventual traslado.
## Inventario verificable
gateway.js / renderDirectProfileHub: settings (contraseña, logout), onboarding, solicitud perfil, Social, Showcase, Events, recursos, Sport ID, planes, privacidad/eliminación, soporte; services (eventos, ticketing, vendedor, suscripciones y facturación); invitaciones federativas; clubs (equipo, miembro, tutor, gestionados, vinculación, perfil público, seguridad, soporte, servicios); organizations (gestión, edición, perfil público, álbum, verificación); profiles (perfil canónico, creación, facetas, miembro); verification (solicitudes y estados); soporte auditado y recuperación de errores.
managed-profile-hub.js: portada personalizable, avatar, perfil público, módulos según capacidades, licencias, privacidad, aislamiento y Sport ID contextual para tipos elegibles. No sustituir su lógica.
brand-hero.js / kombax-brand-heroes.css: sistema compartido, Social rojo base, Events cian, Showcase dorado, Descubrir verde #61ff70. Propuesta pendiente de cotejo de toda la paleta: Mis espacios violeta #B56CFF; Mi perfil plata #E3E9F2. Assets exclusivos, contraste y reducción de movimiento; portada solo en nivel raíz. No tocar assets actuales.
## Hallazgos Sport ID
El generador es openSportId() en web/js/ui/sport-id.js; gateway contiene kx-sport-id y managed-profile-hub kx-managed-sport-id. sport-id.html es verificación pública, no generador. El formulario tiene vista previa y botón imprimir/guardar PDF, utiliza RPC mine/request y bloqueo de impresión para carnet no activo.
sport_id_v1_REVIEW.sql contiene esquema privado, revisión Owner, protección de revisión obsoleta y de autoaprobación. El archivo se declara de revisión: no acredita instalación en producción. Política actual adulta; niveles advanced/pro requieren perfil competidor/profesional activo y verificado, además de aprobación. La emisión por club a alumnos y circuito de tutor/menor no quedan acreditados por el formulario personal; requieren validación de requisitos, autorización y diseño backend separado, sin conceder derechos por selector.
## Fases y puertas
1. Congelar base, inventario de controles y rutas, comparar producción y rama.
2. Ajustes aditivos de descubribilidad del carnet; comprobar i18n (8 idiomas) y conservar handlers.
3. Diseñar perfil contextual y acceso lateral según identidad, con perfil público, edición, foto, álbum y publicaciones existentes. No duplicar registros. Respetar espectador y menores.
4. Rediseño visual de Mis espacios y Mi perfil con componentes oficiales, activos separados, coherencia LED y responsive.
5. Contrastar RPC y permisos Supabase en lectura; resolver nivel 1 automático, niveles 2/3 Owner, titularidad y eventual emisión delegada; no aplicar SQL de revisión sin QA.
6. QA: cuenta vacía, miembro independiente/vinculado, varios clubes, club administrador/equipo, tutor, competidor, profesional, federación, marca, organizador, espectador, Owner y soporte. Probar cambio de espacio, sesión, navegación, datos aislados, perfil público y privacidad, álbum, ambos carnets, impresión y QR, solicitudes y aprobaciones, accesos históricos, contraste y móvil/tablet/escritorio. Regresión de Social, Showcase, Events, cobros y facturación.
7. Compilación y pruebas reales, informe de cambios y bloqueos, ZIP acumulativo si hay entorno de build, SHA-256, revisión del CEO antes de main/Netlify. No IA Netlify.
## Estado
Auditoría estática inicial y rama creadas. No se ha certificado navegación autenticada, migraciones, build ni QA de producción. Ningún traslado aprobado.
