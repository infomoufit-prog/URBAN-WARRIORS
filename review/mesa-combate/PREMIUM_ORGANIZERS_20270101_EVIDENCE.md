# Events — paridad de organizadores Premium (2027-01-01)

## Instalación controlada en Supabase producción

Se aplicaron y se verificaron las siguientes migraciones, sin habilitar la operación pública:

| Versión Supabase | Migración | Fuente Git |
|---|---|---|
| 20270101203641 | desk_premium_organizers_20270101_gate_off | 6ca3e9ec6585d19ed4f704330e4089a7bfde5e43 |
| 20270101203905 | desk_ring_premium_organizers_20270101_gate_off | f643085a91a44e5d166107a18b324515416fd5b3 |
| 20270101204133 | desk_history_premium_organizers_20270101_gate_off | 6c88804e6bd512dc644f817cd46d1022ae851768 |

Huellas observadas de funciones públicas tras instalar:
- app_kx_fight_desk_review: 8b2fc58887da8d71f08a03ddb559f0fc
- app_kx_fight_desk_assignments_review: 4578897f9925ca0f67301069330866aa
- app_kx_fight_desk_history_review: f1ab48d5aba630d20f608d5dded1882d

Las tres conceden EXECUTE a authenticated y no a anon. 12/12 tablas de los tres esquemas privados con RLS, 0 accesos SELECT y 0 accesos de escritura directos para authenticated/anon. El asesor de seguridad registra avisos esperados de RLS sin política (denegación por defecto de acceso directo) y de RPC SECURITY DEFINER autenticado: se mantienen validación de sesión, cuenta, autorización por evento, plan, ámbito y bloqueo serializado; no se declara la plataforma libre de otros avisos.

## Evidencia QA

PostgreSQL del proyecto piloto, esquemas sintéticos independientes con dependencias simuladas, transacciones revertidas:
- 15 aserciones: mesa, club interno, Events, federación, plan y tipo no elegibles, ámbito ajeno, personal de taquilla, revocación, cierre y no cambio de resultado canónico.
- 12 aserciones: índice de eventos, mesa central federativa, asignación exacta de ring, staff sin asignación, juez solo lectura, rechazo de ring ajeno, inicio/cierre provisional, revocación.
- 9 aserciones: historial con puerta OFF, confirmación privada de federación, denegación de propuestas por falsa equivalencia de UUID federación/club, UI can_prepare=false, staff denegado, propuesta dual de club con permisos, corrección y revocación de resultado privado, resultado canónico intacto.
- Consulta de catálogo piloto posterior: 0 esquemas temporales residuales.

No equivalen a ejecución de todas las suites GitHub, carreras multiconexión de la nueva variante, sesión real de navegador, PWA/APK ni prueba de todo Events. El frontend conserva el contrato de UUID llamado club (organizador canónico en Events, club real en Interclub). No se tocó la ficha deportiva ni el carnet privado. La federación puede confirmar privadamente su evento; no adquiere autoridad sobre fichas de clubes ajenos ni publica un resultado oficial por esta vía.

## Estado y aceptación pendiente

Puerta general mesa false, rings legacy/activated=false, historial false. No activar globalmente por el mero hecho de instalar. No se realizó merge a main, push a producción frontend ni uso de IA Netlify. Verificar de nuevo las huellas, la configuración frontend efectiva, las condiciones comerciales, las dependencias y las pruebas autenticadas de DEMO con club y federación antes de abrir. En el recorrido comprobar evento interno y Events, competidores elegibles, ring asignado y juez, permisos revocados, confirmación privada, aislamiento y móvil. No usar datos de cuentas ajenas ni crear resultados oficiales de prueba.

La fase de pruebas autenticadas requiere un mecanismo de activación acotada o ventana controlada, no una apertura global previa. Para parada de emergencia: cerrar primero la puerta general, después la de historial bajo orden de locks core -> ring -> history; no revertir de assigned/locked a legacy, no eliminar tablas, resultados ni auditorías. La copia de las definiciones originales se conserva para reversión controlada, pero no debe ejecutarse directamente sobre los contratos sucesores sin revisión de dependencias y estado.
