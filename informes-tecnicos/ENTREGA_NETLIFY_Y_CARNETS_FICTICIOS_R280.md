# Kombax R280, build 20178: entrega acumulativa de piloto

## Verificado en entorno aislado
- Control local de Netlify: **136 comprobaciones automáticas correctas**, 3 auditorías con incidencias de traducción ya documentadas, sin incidencias nuevas. Node v24.24.0.
- Compilación y comprobación de equivalencia de archivos web/dist/Android. No es una prueba de la APK instalada.
- Cuenta y accesos: navegación por perfiles simulada. Recuperación con seis dígitos probada contra Supabase Auth local y buzón SMTP de pruebas.
- Invitaciones: correos y vinculación no automática. Registro nuevo, confirmación, nuevo inicio de sesión y continuidad comprobados en Supabase Auth local. La ficha solo se activa con confirmación y validación del servidor. Envío, tutor y estados validados con datos ficticios.
- Descubrir y directorio: filtros, enlaces y carnets de referencia. Los tres carnets ficticios están en Descubrir > Directorio deportivo > Ver tres carnets de ejemplo; no se publican como deportistas reales.
- Finanzas: navegación, permisos, filtros e informes en pruebas aisladas. Sin cambios en cobros o saldos.
- Kombax HQ: coordinación manual y comprobaciones de permisos, autorización y revocación.

## Todavía no verificado en servicios alojados
- Esta entrega no se publicó. El deploy web no instala migraciones, funciones de Supabase ni la plantilla de recuperación.
- Adjunto en código: migraciones y función de correo. Prueba pendiente: correo de invitación y recuperación con destinatario autorizado en un Supabase aislado equivalente al alojado.
- Directorio público real apagado: primero verificar adulto, consentimiento, retirada, seguridad, y decidir indexación.
- Falta pago de ensayo y conciliación con webhook en Stripe Sandbox. No usar tarjetas reales para la prueba.
- Owner HQ no despierta a Dot, Chus o Codex automáticamente sin conectores autorizados y prueba por agente. No compartir credenciales personales.
- No se hicieron escrituras en producción ni se enviaron correos reales.

## Orden de validación
1. Conservar este ZIP y el anterior. Extraer la copia en carpeta nueva.
2. En la copia local, confirmar que se conservan el botón rojo, cambio de perfil, filtros, tres ejemplos y la navegación de Finanzas.
3. Probar Preview de Netlify enlazada solo a servicios de ensayo y usar cuentas ficticias.
4. Si el circuito completo requiere funciones nuevas de backend, validar primero migraciones, seguridad, plantilla y SMTP de ensayo.
5. No activar directorio público, cobros reales o ejecución automática antes de sus pruebas y autorizaciones respectivas.
