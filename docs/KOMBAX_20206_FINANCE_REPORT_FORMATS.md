# Dos formatos de informes financieros (revisión local)

Finanzas → Informes Premium → Histórico: cada informe histórico mantiene su único ID, versión, filtros y datos congelados. Dos botones explícitos:
- **Resumen ejecutivo**: PDF privado local, indicadores agregados, barras, saldo pendiente separado del vencido, periodo, ID/versión y fecha de generación. No copia filas individuales al PDF, no crea informes nuevos ni modifica un snapshot histórico.
- **Informe detallado**: abre el PDF histórico privado de ese mismo ID desde el almacenamiento autorizado (si falta el archivo, se conserva la generación existente del PDF detallado, sin crear otro snapshot). No se reemplaza un archivo histórico al pedir el resumen.

Gastos y fiscalidad: desde una misma respuesta autorizada de periodo hay dos botones PDF. El ejecutivo muestra resumen, gráficos y totales anuales de presupuesto si están completos, sin datos de facturas individuales. El detallado conserva portada, métricas, gráficos, presupuesto por proyecto, tablas de facturas con NIF y referencias de archivo. Ambos mantienen periodo/fecha de consulta, importes registrados y aviso de gestión no fiscal, no escriben datos ni mueven dinero.

La vista de informes históricos verifica ID, club activo y contexto antes/después de la consulta y generación. Se mantiene la autorización existente en app_finance_v2_report_payload_v145 y la descarga protegida del original. No se necesita SQL ni nueva Edge ni cambios de Storage para estos formatos.

Pruebas: test-executive-finance-report.mjs PDF binario real de una página con datos fixture, aislamiento, ocho idiomas, saldo pendiente/vencido y no exportación de filas personales. test-kombax-finance-expenses-browser.cjs verifica ambos formatos de gastos, PDF histórico/resumen desde el mismo ID con cero mutaciones y vista móvil real de PDF.js en 390/540/768/1280 px. test-finance-navigation-layout.mjs con --experimental-vm-modules PASS. Sin cambios productivos.
