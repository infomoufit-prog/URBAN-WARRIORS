# Escaneo de secretos del candidato combinado KOMBAX 20250 (sucesor de revisión)
Build: 20250
Commit analizado: b496a43f3cb491724550da60aae989a86f49005d
Árbol analizado: cc9bb218b144e086b00ce97fae4cbabb974cb66f
Commit local equivalente: cea999f0e98e499d07595c3b2f808af9772e86cf
Huella SHA256 de cobertura: f5b2006ccd547c7e626e095f86693d0ce04341ce459dd66c27300b70e50bd46d
Huella auxiliar Git árbol pre-informe (git ls-tree -r -z): 2bd03a27e1aef7e7bf61ab94b6ef98d0bbc1336a721c2b6d0b9fa23d0c5616ea
Resultado: PASS
Hallazgos confirmados sin resolver: 0
Ámbito: 8520 archivos rastreados, 7524 texto y 996 binarios/no UTF-8. Excluido únicamente este informe para evitar autorreferencia.
Comando: Secretlint 10.1.1 + preset 10.1.1, scripts/qa-secret-scan-20209.py.
Dos candidatos sintéticos ya conocidos, byte-idénticos a base exacta 20247 aff7a1516304a9d58362fe8c00b4baec029b99d2 verificados mediante hashes; cero errores de escaneo en ejecución completa final. No se incluyen valores ni datos de producción. Árbol remoto pre-informe verificado igual al árbol analizado local mediante SHA Git.
El único cambio de test desde el primer candidato es la comprobación de accesos aprobados en nutrición, con cinco accesos exactos y Descubrir disponible en el menú lateral. Sin cambios runtime/SQL/Edge desde 2bc35833aaa9e71dbd17193272122873803c4779.
No se han aplicado migraciones, desplegado funciones, activado puertas ni publicado main. La prueba no certifica binarios, historial, secretos externos, navegador físico ni servicios de terceros.
