# Escaneo de secretos del candidato KOMBAX 20251 — corrección de dos pruebas de fechas civiles
Build: 20251
Commit analizado: 422fe3451d719c6ebc228d5a13c2b47dc009a623
Árbol analizado: f6e415c2cbebc1e54c7a3ec6217fe8873f14a54d
Commit local equivalente: c92bffc9b108bb6408089245fc55366abed2f9a9
Huella SHA256 de cobertura: 8bac7cf4a2454485e46bb92ce200eea5d9efe62788e802569d7439383cb6bf95
Huella auxiliar Git árbol pre-informe (git ls-tree -r -z): 06916364d675f0993b6d765985b510014d6507fcfcdd883bdc0f12785287b4ee
Resultado: PASS
Hallazgos confirmados sin resolver: 0
Ámbito: 8546 archivos rastreados, 7550 texto y 996 binarios/no UTF-8. Excluido únicamente este informe nuevo para evitar autorreferencia.
Comando: Secretlint 10.1.1 + preset 10.1.1, scripts/qa-secret-scan-20209.py.
Dos candidatos sintéticos ya conocidos, byte-idénticos a base exacta 20247 aff7a1516304a9d58362fe8c00b4baec029b99d2 verificados mediante hashes; cero errores de escaneo en ejecución completa final. No se incluyen valores ni datos de producción. Árbol remoto pre-informe verificado igual al árbol analizado local mediante SHA Git.
Sucesor de 4211e871: dos correcciones de pruebas exclusivamente, año de financiación basado en fecha civil Madrid de la base aislada (85 PASS) y edad de registro relativa al validador real (15 PASS, menores/adolescentes/tutor adulto/futuro inválido). Ambos fallos reproducidos en Node 22.24.0 durante el cambio anual, 21 comandos focalizados PASS tras medianoche. Ninguna fuente operativa cambia. Pendiente build completo producción equivalente y CI exacto del sucesor. El candidato anterior se encuentra en main; la publicación Netlify falló en el fixture y no se presume activa. No se han ejecutado despliegues, migraciones o activaciones desde esta revisión. La prueba no certifica binarios, historial, secretos externos, navegador físico ni servicios de terceros.
