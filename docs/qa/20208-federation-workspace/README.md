# Mi Federación · 20208 (25/12/2026)

## Recuperación posterior al reinicio
El entorno local se reinició; se reconstruyó el panel a partir del código conservado en la conversación, sobre el snapshot 4f286dfa del ZIP privado anterior. La nueva revisión no se ha publicado.

## Cambios recuperados
- Panel institucional con la estética de Mi Club: hero, métricas interactivas, accesos rápidos, vistas separadas Resumen/Licencias/Federados/Clubes/Equipo. Búsqueda sin distinción de acentos, filtros por estado, vencimiento, temporada, disciplina y club, ordenación, paginación de 30, CSV del filtro completo autorizado y ficha individual. Los vencimientos por fecha se presentan sin cambiar automáticamente un estado legal de licencia.
- Se consulta la capacidad efectiva de cada actor mediante la RPC existente `app_kombax_federation_team_has_capability_v200`, no por las capacidades generales del plan. Indicadores sin permiso ocultos (— en el panel de identidad), no ceros ficticios. El perfil devuelto debe ser exactamente el seleccionado. Coordinación puede revisar/pedir documentación pero no aprobar, rechazar, suspender, vencer o cancelar sin `federation.licenses.approve`. Antes de abrir documentos, exportar o ejecutar una operación sensible, se revalida el permiso; cambios de contexto durante una carga no muestran datos de otra identidad. Correo de invitación enmascarado.
- Conserva directorio deportivo/expedientes según rol, documentación compartida, invitación, revocación y revisión existentes. No amplía permisos de servidor ni cambia datos reales.
- 39 cadenas nuevas en ocho idiomas y compatibilidad con localización existente.
- Entradas al canal institucional por relación activa y nueva bandeja de coordinación, cerradas hasta activar el gate específico y verificar sus migraciones.

## Evidencia local
- 42 comprobaciones del modelo (filtros, fechas, paginación, acceso/denegación, correo, ocho idiomas).
- Chromium 360/390/768/1280: navegación, bandeja, filtros, ficha, CSV, permisos, revocación previa a la confirmación, contexto distinto y ausencia de desbordamiento.
- Las capturas son de repositorios aislados en el navegador (DEMO); no son personas ni registros de producción. No se han leído expedientes ni emails reales y no se ha aplicado migración remota.
- No se ha hecho push ni se certifica Android instalado o circuito de pagos completo.
