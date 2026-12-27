# Assist: consultas reales autorizadas y memoria de conversación
Base main fb7fb1f9957f3b03aa4e4fa67b8d80a47006ee18. Revisión aislada, sin migración ni llamadas a producción/proveedor.

## Lectura nativa exacta sin IA
`POST kombax-assist-r38 {action:"management_read",tenant_ref,query_kind,year?,month?,user_locale?}`.
El usuario debe resultar autorizado por identity_context_fix16 y audience_r274 (misma cuenta y entidad). No acepta texto, IDs de otras entidades, RPC ni filtros libres. Devuelve únicamente métricas proyectadas `data`, fuentes `sources:[{label,as_of}]`, `unavailable`, periodo y `provider_used:false`; no guarda mensajes, reserva turnos ni contabiliza créditos. Un dato ausente se expresa como null o bloqueado, no como cero. Los datos pueden seguir sujetos a autorización y disponibilidad del RPC real.
Allowlist: club_people, club_team, club_finance, club_receipts, club_reconciliation, club_budget, club_reports, org_finance, brand_activity, federation_kpis, professional_finance, competitor_visibility.

## Gestión con modelo
Flujo explícito de 20231, ticket MANAGEMENT y consentimiento exactos. El Edge usa lecturas fijas con la JWT del usuario, después de reservar. Nunca envía al proveedor filas personales de finanzas, pagos, socios, documentos, equipo, IBAN, CIF o identificadores. Se conservan las cinco propuestas de borrador verificadas y handoffs anteriores, con aprobación humana obligatoria. Añade fuentes verificadas al resultado. Los fallos de lectura no son datos cero. El mecanismo histórico (sin flag de consentimiento de reconocimiento) conserva su contrato de compatibilidad; los nuevos callers usan flags explícitos. Migrations sigue aislado.

## Fuentes
- Club: dashboard_v150 (cargos por periodo contable y vencido a fecha actual); expenses_v1 (caja y gastos); manual_finance_projection (cobros adicionales confirmados reales, no sumar a caja si ya incluidos); explorer_v155 (recibos e informes activos); manual_reconciliation (transferencias abiertas); annual_cash_budget (presupuesto anual, plan ausente = null); club_team_v051 (roles), HEAD RLS exact count de socios/grupos activos. Los cobros puntuales pendientes son lista limitada a 200, no se afirma total si se alcanza.
- Marca/Federación: org_finance_v1, por moneda y libro manual; brand_workspace_v223 (campañas/propuestas); federation_context_v200 con verificación individual de capacidades. Budget anual de Federación usa scope literal federation; Marca no se declara compatible sin una RPC real.
- Profesional: professional_finance_v199, saldo interno histórico (no se interpreta como periodo concreto). Competidor: fighter_discovery_me_v221 muestra visibilidad. No se inventan KPIs no expuestos en estos contratos.
- Periodo: mes/año/día/semana explícitos en español/inglés, día de Madrid. La fecha es adicionalmente visible, el saldo por cuotas no se extrapola a intervalos diarios. Fechas ambiguas o rangos no soportados requieren aclaración. Si no se indica periodo, muestra mes actual por defecto.

## Memoria
La conversación opt-in usa app_kombax_assist_messages_v227, autenticado con JWT cliente y el ticket exacto validado antes de reserva. El backend devuelve mensajes únicamente del actor que lo abrió. Últimos ocho mensajes, roles user/assistant, sin duplicar turno actual. No acepta memoria del cliente ni reutiliza transcript de migración, ni contexto del otro actor/club. Gestión no recupera historia si la consulta falla; no pretende recordar datos ausentes.
La memoria se conserva en las tablas de conversación existentes, no se introduce una tabla nueva ni historial transversal entre cuentas.

## Pruebas y límites
`node scripts/test-assist-authorized-context.mjs`: 46 pruebas focales, incluyendo Edge real con transportes mock: consulta nativa sin reserva/IA, autenticación, aislamiento, rangos, datos verificados, rechazo de fuente no válida o rol ajeno, privacidad, entre turnos y combinado consulta+propuesta; sin mutaciones operativas.
Regresiones mock y estáticas existentes: Assist/Migrations fix16, fix18, R276, uso R272, gestión gate 91, privacidad de Migrations.
No se certifica disponibilidad de RPC en producción, precisión semántica universal en los 8 idiomas ni un historial que dure más que la conversación existente. Las etiquetas de fuente están en ocho idiomas; la interpretación de periodos adicionales debe requerir aclaración. Los datos individuales no se exponen al modelo; se consulta en la pantalla nativa si se necesita detalle. No se realizaron inferencias reales ni se probaron datos personales.
