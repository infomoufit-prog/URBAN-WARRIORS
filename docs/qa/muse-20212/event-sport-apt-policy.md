# 20212 — Aptitud deportiva federada vinculada a política aprobada

Estado: REVIEW local aislado. No cambia configuración, no activa funciones, no modifica pesos declarados ni oficiales. No se conectó a Supabase real ni se publicaron migraciones, cambios GitHub o Netlify.

## Contrato y orden

Aplicar `core_2027_event_sport_apt_policy_20212_REVIEW.sql` después del control deportivo 20211, publicación federada 20212, y registro delegado 20212; antes de la capa incremental de emparejamiento. Las decisiones federadas nuevas requieren:
- Inscripción canónica aceptada, origen Kombax, actor organizador exacto, disciplina/categoría de la inscripción y política Owner vigente con autoridad/issuer correcto.
- Consentimiento actual para esa licencia y titular; origen de inscripción/club/licencia válido, fuente privada de nacimiento concordante entre cuenta, socio e identidad verificada, adulto actual y edad en fecha del evento dentro de límites aprobados.
- Peso **oficial** v218, bloqueado y registrado por vía auditada de control, numéricamente dentro de la categoría aprobada. El peso declarado se conserva.
- Llegada, revisión de licencia/peso/documentos conforme e incidencias resueltas.
- Sello privado congelado en `controls.federation_apt_stamp`: versión de política, federación, disciplina, categoría, revisión y ámbito de consentimiento, licencia e identificación/valor/fecha de peso canónico. El helper privado `federated_apt_stamp(event,registration,type,subject)` calcula únicamente la prueba actual. Si falta o cambia la prueba, la decisión efectiva pasa a pendiente; el historial y decisión registrada siguen intactos. Nunca se rellena retrospectivamente la prueba.
- Proyección pública autorizada devuelve exclusivamente booleanos `federation_policy_ready`, `federation_apt_ready`, estado efectivo `decision` y estado previo `decision_recorded`, no sello ni DOB/credenciales. Frontend bloquea Apto sin ambas señales, incluso con backend antiguo; aviso de política o apt anterior en 8 idiomas. El matcher y el informe agregado deben exigir igualdad del sello almacenado y actual mediante su overlay.

## Evidencias

El harness combinado 20212 se ejecutó localmente con un parche independiente temporal (no se modifica el harness de integración; responsable de integración incorpora pruebas finales). PostgreSQL 17.12 loopback, dos conexiones: 14 fases PASS; PGlite: 13 fases PASS (sin segunda conexión). Incluye RPC real de pesaje oficial fuera de categoría: conforme y apt rechazados; peso declarado intacto. Restauración mediante rollback de transacción de prueba, recorrido válido real, dos sellos; revisión de política incrementada en fixture, apt efectivo pendiente / registrado apt; Owner revoke real, mismo resultado; evento interno ordinario llega a apt tras manual, pesaje, revisión sin sello. Se conserva carrera de doble confirmación de titular. Prueba focal modelo `test-event-sport-apt-policy-model.mjs`: PASS, incluyendo backend antiguo y no federado.

Chromium 5 anchos (360,390,430,768,1280) con frontend real/transportes explícitamente sintéticos: control, aviso de apt histórica, backend sin señales, apt válido, sin overflow, pérdida de conexión/identidad, retirada y textos completos en 8 idiomas. Fixture 20211 adopta política simulada explícita conforme a sus límites, nunca prueba verificación real. QR: modelo actual decoder y comprobaciones de cámara simulada de Chromium 5 anchos; no es prueba de dispositivo Android físico.

No certificar acceso físico, instalación PWA real, backend remoto, cobertura de todo el esquema Supabase, ni producción. No activación ni disparos de pago/comunicación. Las pruebas SQL usan prerrequisitos/adaptadores fixture marcados DEMO.
