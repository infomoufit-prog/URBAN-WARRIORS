# QA adicional sobre la base 20200
23 dic. 2026. Ejecución Node 22.24.0, local, sin datos ni operaciones alojadas. Además de las suites del gate de release, se ejecutaron scripts históricos que no forman parte del gate actual. Resultado 9 PASS, 7 FAIL idénticos al commit estable `ff5a6ee` (comparación con `git archive` de esa versión en otra carpeta). No se ocultan, ni se afirma que el flujo real pase por haber reproducido la misma aserción. No son regresiones nuevas demostradas. Revisar equivalencia de contratos actuales y casos funcionales antes de retirar cualquier test antiguo.

| Script | Candidato | Base (si fallo) | Evidencia |
|---|---|---|---|
| test-r280-neutral-account-showcase | PASS | — | Compra cuenta base: preparación y confirmación; sin Stripe ni pago |
| test-kombax-20097-events-workspace-isolation | PASS | — | Aislamiento Events (estático) |
| test-kombax-20063-social-messaging-final | PASS | — | Contratos y UI Social/Mensajería |
| test-kombax-20051-security-ui-transversal | PASS | — | Reglas de UI y seguridad estáticas |
| test-kombax-20082-finance-regression-matrix | PASS | — | 17 invariantes financieras |
| test-kx-club-enrollment-integrity-r333 | PASS | — | SQL aislado: vinculación exacta, hermanos, capacidad, replay, acceso | 
| test-events-published-media-20200 | PASS | — | Seis recursos empaquetados; no demuestra subida nueva |
| test-r280-workspace-entry-routing | PASS | — | Marca/club/familia, selección/recarga/revocación fixture |
| test-kombax-quick-access-r281 | PASS | — | Accesos de cargo y alias de directorio |
| test-kombax-20108-r58-identity-memberships-media | FAIL | FAIL | Aserción histórica `existing imported student can activate without duplicate`; R333 prueba el contrato más reciente en SQL aislado |
| test-kombax-20101-r53-pilot-network-profile-events | FAIL | FAIL | Falta PLAN_IMPLEMENTACION_R53.md en ambas revisiones |
| test-kombax-20101-profile-matrix-r32 | FAIL | FAIL | Aserción histórica literal de Espectador no publica/verifica; los nuevos tests de entrada personal y comentarios cubren la decisión actual |
| test-kombax-20110-r62-5-showcase-events-ticketing | FAIL | FAIL | Referencia literal histórica `app_kombax_event_ticket_sales_r625` |
| test-kombax-20110-r62-4-stripe-connect-hardening | FAIL | FAIL | Referencia literal `connectStatus('federation',profile.id)` |
| test-kombax-20110-r60-pilot-final-profile-chat-polish | FAIL | FAIL | 22/24 en ambos: controles de identidad Mi Red cambiaron en releases sucesivas |
| test-kombax-20084-security-go-live | FAIL | FAIL | Literal de cache busting de `context-isolation-20083.js?v=${build}` de release anterior |
