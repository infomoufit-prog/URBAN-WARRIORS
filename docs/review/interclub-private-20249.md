# Interclub privado — contrato de revisión 20249

Base `aff7a1516304a9d58362fe8c00b4baec029b99d2`. No lanzamiento. No cambios de producción. Esta fase reutiliza el evento interno existente del club, su fecha y su cartel; no lo publica externamente, no crea entradas comerciales, no asigna combates ni habilita cobros. El prototipo visual completo y el carnet familiar permanente son fases separadas.

## Flujo y garantías
- Dirección, secretaría y coordinación activas del mismo club configuran un evento con una ventana completa, emiten pases, revocan, renuevan antes del acceso, y conceden lectura a personal activo autorizado del mismo club, solo para ese evento.
- Familiar adulto con vínculo exacto vigente, invitado físico anónimo o invitación reclamable por otra cuenta adulta confirmada. La invitación para otro club solo da paso individual; no prueba representación ni habilita los datos o gestión de ese club. No exportar listados de alumnos, menores ni tutores al QR.
- QR opaco aleatorio de 256 bits, `KXIC1:` y token de invitación distinto `KXICLAIM1:`. Solo hash SHA-256 persistido; se muestra una vez. No URL pública ni almacenamiento local del secreto. Recuperación por rotación con revisión confirmada. PDF local tamaño CR80, sin foto personal, sello federativo ni equivalencia a una licencia.
- El titular autenticado ve únicamente sus pases. La familia no recibe lector general. La puerta necesita autorización explícita y cuenta activa, y solo registra el evento exacto. Una transacción bloquea evento y pase, registra una entrada única y devuelve duplicado sin aumentar el contador. No hay confirmación offline; la cámara usa el mismo parser/relector existente, pero la cámara física aún no se ha probado.
- Revocar/deshabilitar retira el acceso, conserva el historial, y no resucita los QR previos al reactivar. La caducidad/relación familiar se comprueba al uso. La eliminación física de eventos con historial queda deliberadamente bloqueada por FK RESTRICT; conservar mediante archivo. Antes de activar en producción, validar el flujo de archivo/borrado y mostrar el motivo de bloqueo claramente.
- Assist: guía gratuita contextual, orienta hacia el panel solo si habilitado. No ejecuta emisiones, permisos, renovaciones o revocaciones ni asegura que una función está activada. Sin consumo de IA para esta guía.

## Orden de revisión
1. Revisar preflight de hashes de helpers de producción, schema, constraints y privileges exactos. SQL de revisión único con gate OFF, tablas privadas RLS, sin GRANT directo, RPC limitados a authenticated. No autorizar DDL real hasta confirmar aislamiento y plan de reversión.
2. Pruebas SQL con fixture sintético PGlite/pgcrypto; navegador con el mismo módulo/RPC y DB sintética. Validar además transacciones simultáneas en PostgreSQL real, topología de sesión, rate limits, cámara PWA/Android, accesibilidad y diseño real de cartel/escudos. No confundir pruebas de laboratorio con aceptación física ni carga real.
3. Solo preview aislado con `KX_ENABLE_INTERCLUB_PRIVATE_20249_PREVIEW=true` y DB no productiva. Artefacto Android de preview sin backend/cámara, producción sin gate de UI. Nunca habilitar el preview contra producción.
4. Abort/reversión fail-closed: gate DB false y capability false. No borrar pases/historial ni revertir las barreras de permisos. Desactivar y estudiar el fallo. Cualquier activación posterior exige autorización y validación separada.

## Límites deliberados
Carnet familiar permanente, acreditaciones nominativas interclub por federación y representación de otros clubes, portadas y escudos múltiples en el pase impreso, delegación a profesionales externos, datos de menores, PWA física, y el módulo de combates permanecen fuera de este incremento. La muestra visual enviada no constituye implementación de esas fases.
