# Escaneo de secretos del candidato acumulativo KOMBAX 20238 con acceso del titular
Build: 20238
Commit analizado: 45b9e2fef35530f6bebe0ddfa2c856efeb8a8d48
Huella SHA256 de cobertura: 67ff19df49841f40e79cb3b427f2bcfc053eefb5c5eb000ac6610f3e2ac0dc52
Resultado: PASS
Hallazgos confirmados sin resolver: 0
Ámbito: 8085 archivos rastreados, 7092 UTF-8 escaneados, 993 binarios/no UTF-8 inventariados; huella del contenido exacto salvo este informe.
Comando: Secretlint 10.1.1 + preset recomendado 10.1.1 y scripts/qa-secret-scan-20209.py, fuera del repositorio.

## Evidencia
Nuevo escaneo local mediante git archive del árbol acumulativo 20238, incluidas las correcciones 20237, foto privada, sello federativo OFF y acceso de titular OFF; 0 errores. Secretlint detectó un candidato de autenticación básica sintética y la búsqueda suplementaria uno de clave Supabase sintética. Ambos corresponden a fixtures negativos ya verificados en el informe 20209, cuyos blobs son byte-idénticos al main 20236. No se han registrado valores ni datos de producción.

Limitaciones: no acredita ausencia absoluta de secretos en binarios, historial Git completo, servicios externos, Vault o secretos de despliegue. No es una certificación de ausencia de vulnerabilidades de negocio. Cualquier alteración del contenido cubierto exige nuevo escaneo y cálculo de huella. Este informe se excluye de la cobertura para evitar autorreferencia.
