# Mi nutrición — propuesta visual (DEMO)
**Estado:** borrador aislado para valoración de diseño. NO aprobado, no desplegado, sin migración remota. La fase 1 ya ha probado contratos/RLS aislados, no producción. La fase 3 (integración y regresión completa del informe) está pendiente de aprobación visual.

## Interfaz
- Registro voluntario adulto, privado por defecto, sin objetivos dietéticos ni recomendaciones médicas.
- Diario: selector de día, periodo de 30/60 días, acciones registrar comida/entrenamiento, edición/borrado. Campos cantidad/unidad y preparación opcional, actividad/duración/intensidad autodeclarada.
- Preparación: gráfica descriptiva de pesajes ya registrados, barras de duración autodeclarada, asistencias con duración programada inequívoca; no inferencia de intensidad ni relación causal.
- Informe privado con periodo, fuentes, registro, gráficas de entrenamiento, PDF descargable. La autorización del deportista limita entrenador/ámbito/periodo, caduca a 14 días y se puede revocar.
- Vista de escritorio en dos columnas; móvil en una. No se usan recursos externos ni datos reales.

## Prueba visual aislada
Ejecutar desde raíz con Chromium/Playwright disponibles:
`KOMBAX_PLAYWRIGHT_PATH=... KOMBAX_CHROMIUM_PATH=... node scripts/preview-nutrition-20236.cjs`
La fixture es sintética y devuelve datos solo en navegador mediante RPC interceptada. Capturas PNG y PDF en /tmp, no se escribe producción. Sin overflow detectado en 360×800, 390×844, 844×390, 768×1024, 1280×900. PDF real de ejemplo A4, dos páginas extraíbles. Modelo/idiomas 23 verificaciones. No se certifica persistencia UI→SQL mediante esta vista previa; esa prueba se realizará separadamente después de la aprobación.
