# Escaneo de secretos del candidato KOMBAX 20209
Build: 20209
Commit analizado: 12e20b0c90ece62cb6142d0e3b9c992f98d775b9
Resultado: PASS
Hallazgos confirmados sin resolver: 0
Ámbito: árbol Git exacto, 6.684 archivos rastreados; 5.741 archivos UTF-8 escaneados, 943 binarios/no UTF-8 inventariados; no se leyó .git ni datos externos.
Comando: instalar Secretlint 10.1.1 y @secretlint/secretlint-rule-preset-recommend 10.1.1 fuera del repositorio; configurar SECRET_LINT_CLI y SECRET_LINT_CONFIG; python3 scripts/qa-secret-scan-20209.py . 12e20b0c90ece62cb6142d0e3b9c992f98d775b9 /tmp/secret-scan-20209.json

## Evidencia
25/12/2026, escaneo local íntegro del commit extraído con git archive, sin enviar contenidos a un servicio externo. Secretlint 10.1.1 con preset recomendado y detecciones adicionales para claves Stripe live, OpenAI, GitHub PAT, Supabase secret, Resend, claves privadas PEM y JWT con role=service_role. Los resultados guardan ubicación/regla, nunca el valor de una credencial. 0 errores de ejecución.

| Comprobación | Resultado |
|---|---|
| Secretlint | 1 candidato, revisado como fixture de prueba; 0 confirmados. |
| Patrones adicionales | 1 candidato, revisado como fixture de prueba; 0 confirmados. |
| Dependencias npm audit del lockfile 20209 | 0 vulnerabilidades informadas en todas las severidades. |
| Archivos sensibles por extensión | No hay .env, .key, .p12, .pfx, .jks, .keystore, APK, AAB ni base de datos local rastreados. |
| Config cliente | La clave publishable de Supabase es configuración pública de cliente por diseño, no service_role. |
| Artefactos DEMO | Evidencias locales claramente rotuladas; el pack de producción generado elimina los assets DEMO. |

Revisión manual de los dos candidatos (sin revelar valores):
- `scripts/test-meta-instagram-fix20.mjs`: URL con autenticación básica sintética dentro de la lista de URLs que la prueba exige rechazar; idéntica al commit 20208 de base.
- `qa/test-event-media-modern-keys-r328.mjs`: cadena sintética de clave moderna usada por un fixture de transporte mock (junto con JWT legacy fixture); idéntica al commit de base, sin uso para autenticar un servicio real.

Alcance limitado a archivos rastreados UTF-8 y revisión de extensiones de binarios. No prueba ausencia absoluta de secretos desconocidos en binarios, ni revisa cuentas externas, historial Git completo, Vault, secretos de deploy o vulnerabilidades de negocio; esas comprobaciones se tratan mediante permisos, tests y controles de release. No se reconstruye el informe histórico ausente de 20084. Este documento es el único archivo actualizado después del commit analizado; cualquier cambio posterior al código obliga a nuevo escaneo.
