# Escaneo de secretos del candidato KOMBAX 20212
Build: 20212
Commit analizado: 9711f01ec20c8f586d41df4243901bb2234eef03
Huella SHA256 de cobertura: 39641d75809cb2ed79bdeee920912668133ddd5f8366d581b0257dd57d742517
Resultado: PASS
Hallazgos confirmados sin resolver: 0
Ámbito: árbol exacto de Git; 6978 archivos rastreados, 5988 UTF-8 escaneados, 990 binarios/no UTF-8 inventariados; no se leyó .git ni datos externos.
Comando: Secretlint 10.1.1 + preset recommend 10.1.1 local; SECRET_LINT_CLI y SECRET_LINT_CONFIG, python3 scripts/qa-secret-scan-20209.py . 9711f01ec20c8f586d41df4243901bb2234eef03 secret-scan-portable.json

## Evidencia
25/12/2026, revisión adicional Owner, acceso independiente HQ y PDF privados y traducción en ocho idiomas y compatibilidad acumulativa Edge R281. Cero errores de ejecución y cero hallazgos confirmados. Secretlint detectó un candidato de autorización básica sintética en scripts/test-meta-instagram-fix20.mjs; un patrón suplementario detectó un candidato supabase_secret de transporte sintético en qa/test-event-media-modern-keys-r328.mjs. Ambos fixtures de prueba son idénticos al candidato anterior 4dba03d y respaldo 20211 y no corresponden a credenciales de servicios reales. No se muestran valores.

npm audit --json (lockfile 20212) terminó código 0: 0 vulnerabilidades de todas las severidades. El grafo del lockfile es idéntico al de 20211 salvo la versión propia. El vendor jsQR 1.4.0 está fijado por hash de archivo y licencia Apache-2.0, ver prueba focal de procedencia. Config cliente publicable no es service_role. Sin archivos rastreados .env, .key, .p12, .pfx, .jks, .keystore, APK, AAB ni base de datos local (control de extensiones de manifiesto).

El análisis cubre texto rastreado y revisión por extensión de binarios. No garantiza ausencia absoluta de secretos desconocidos en binarios, historia remota o Vault. Este informe es el único archivo añadido después del compromiso analizado; cambios posteriores requieren nuevo escaneo. Sin acceso a datos de clientes durante el escaneo ni despliegue de producción.

## Verificación portable de publicación
El despliegue Netlify rechazó el identificador de un commit histórico local no disponible en el servidor (fatal: bad object). El gate conserva la verificación estricta de cobertura mediante un manifiesto de rutas rastreadas y una huella SHA256 que incorpora nombre y hash de bytes de cada ruta, excluyendo solo este informe. La lista se contrasta con git ls-files cuando existe el repositorio y las copias ZIP verifican cada contenido desde el manifiesto. Escaneo completo repetido: 6978 archivos, 5988 UTF-8, 990 binarios, 0 errores; los mismos dos candidatos sintéticos sin cambios, 0 confirmados.
