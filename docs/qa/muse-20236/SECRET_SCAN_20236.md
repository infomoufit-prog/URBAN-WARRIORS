# Escaneo de secretos del candidato acumulativo KOMBAX 20236
Build: 20236
Commit analizado: a8604ce6c5b30823819cf617bd2f50184da032f0
Huella SHA256 de cobertura: 7643589b531ed5c2ee7825b17d72f02e8b1706d724416fcd06561dde25bf9fad
Resultado: PASS
Hallazgos confirmados sin resolver: 0
Ámbito: 8000 archivos rastreados, 7007 UTF-8 escaneados, 993 binarios inventariados; huella del árbol sincronizado salvo el informe.
Comando: Secretlint 10.1.1 + preset recommend 10.1.1 y scripts/qa-secret-scan-20209.py.

Escaneo local integral del árbol exacto mediante git archive; 0 errores de ejecución. Los dos candidatos (uno Secretlint y uno patrón adicional) son fixtures de prueba revisados en SECRET_SCAN_20209.md; se verificaron idénticos mediante SHA Git frente a main 20235 exacto 9450f9f2. No se imprimen valores de credenciales. El manifiesto de rutas es regenerado para reflejar las nuevas altas del código. No certifica historial Git, secretos de deploy ni secretos desconocidos en binarios.
