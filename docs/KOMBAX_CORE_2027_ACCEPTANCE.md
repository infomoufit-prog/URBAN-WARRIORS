# KOMBAX Core 2027 — matriz de aceptación (candidato 20201)

**Fuente:** los 70 casos obligatorios de la sección 33 del [prompt maestro](https://chatgpt.com/c/6b2c1754-efd8-83eb-9f9e-a204d4a9c92b?messageId=6301002f-3b70-4aea-be2d-9598ba9b2ca8). Estado de trabajo local, no publicado. Los PASS indican alcance comprobado en el entorno específico indicado, no certifican la misma operación en producción. BLOQUEADO (BLOCKED) indica que requiere backend candidato alojado, cuenta autorizada, dispositivo o política definida, o entorno financiero de prueba. NOT TESTED indica cobertura insuficiente para afirmar el caso completo. Los tests históricos fallidos e iguales en base se documentan aparte (`KOMBAX_CORE_2027_EXTRA_QA.md`); no se cuentan como aprobados. No se realizan cobros reales ni se crean personas ficticias en producción.

| # | Caso exigido | Estado | Evidencia y límite |
|---:|---|---|---|
| 1 | Registro solo espectador | NOT TESTED | Entrada y no creación de perfil PASS 20/20; alta Auth/email real del candidato no ejecutada |
| 2 | Registro sin identidades adicionales | NOT TESTED | Selección neutral y guardas local PASS; falta ciclo Auth real |
| 3 | Compra Showcase como espectador | BLOCKED | test-r280-neutral-account-showcase y nueva verificación privada 18+ PASS en fixture SQL/UI; sin Stripe ni pago |
| 4 | Compra de entrada como espectador | BLOCKED | Preflight 18+ unificado para Events/Showcase; verificación privada PASS SQL aislado; no compra alojada |
| 5 | Like y comentario como espectador | NOT TESTED | Comentario SQL 33/33 + UI 8/8; like E2E no ejecutado, migración staged |
| 6 | Bloqueo de publicación propia espectador | PASS | 20/20 rutas/actor, modo personal sin compositor; gates anteriores R117 |
| 7 | Ampliación espectador a competidor | NOT TESTED | Ruta preservada; alta real y transición no ejecutadas |
| 8 | Creación perfil deportivo autorizado | NOT TESTED | Sport ID/backend y editor existentes preservados; creación alojada no ejecutada |
| 9 | Creación profesional | NOT TESTED | Gate profesional y menú verificados, falta alta completa |
| 10 | Varios perfiles públicos | NOT TESTED | Hub 6 tipos con fixture; políticas de identidad pública compartida/individual requieren decisión y prueba real |
| 11 | Cuenta sin perfiles públicos | PASS | Entrada explícita neutral, guardas de sesión y cuenta base, 20/20 local |
| 12 | Cuenta con varias identidades | PASS | Cuenta y 6 perfiles, roles y 18 combinaciones de tamaño en navegador local |
| 13 | Miembro de un club | PASS | R58 y R333 fixture SQL, contexto y portal exactos; no alta real |
| 14 | Miembro de varios clubes | PASS | 26/26 espacios, 16/16 R280 SQL aislado, aislamiento por club/rol local |
| 15 | Entrenador varios clubes | PASS | 26/26 selector, derechos por club y revocación en modelo local |
| 16 | Administrador varios clubes | PASS | Id/rol independiente, pruebas de contexto y selector; no gestión alojada |
| 17 | Admin club y federación | PASS | Cuenta con club y federación + navegación contextual navegador fixture |
| 18 | Gestor sin perfil público | PASS | Política de cuenta/rol independiente en tests contexto/workspace, perfil no obligatorio |
| 19 | Representante marca | PASS | Identidad Marca y menú, equipo separado; navegador fixture, no nueva verificación |
| 20 | Organizador eventos | NOT TESTED | Aislamiento Events y rutas PASS; organización/publicación completa no ejercitada |
| 21 | Perfil Media | PASS | Hub Media renderizado y acciones de menú en 3 tamaños, fixture |
| 22 | Tutor sin perfil público | PASS | Familia separada de actor público; 3 tamaños browser, pruebas de rol |
| 23 | Tutor varios hijos | PASS | R120 SQL + dos hijos navegador, selector exacto y no cruce |
| 24 | Hijos en distintos clubes | PASS | R280 multiacceso, R58 contrato y filtros por club; tarjetas de hijos distintos en fixture |
| 25 | Dos tutores autorizados de menor | PASS | R58 SQL aislado, dos usuarios autenticados mismo socio; revoca uno sin eliminar otro ni ficha |
| 26 | Revocación familiar | PASS | R120/R280, relación vigente, selection explícita no abre otro hijo, tests aislados |
| 27 | Menor de 16 sin perfil público | PASS | Gating existente y nuevo comentario adulto denegado; Sport ID 16+, no alta real |
| 28 | Acceso privado menor autorizado | PASS | R333 y R120 SQL fixture, portal privado por vínculo exacto; sin cuenta menor real |
| 29 | Usuario 16–17 restringido | BLOCKED | Regla Sport ID 16+, comentario neutro nuevo 18+; validar consentimiento, edad, contacto y política pública antes de ampliar |
| 30 | Transición edad sin duplicar registros | NOT TESTED | No se publica automáticamente; prueba real de transición pendiente |
| 31 | Perfil desde Social | PASS | UI legacy preservada y enlace autorizado en test neutral UI; ruta local |
| 32 | Perfil desde Descubrir | PASS | R280 directorio aislado, navegación/alias R281; no registro real |
| 33 | Perfil desde Showcase | NOT TESTED | R72/R75 separación de contextos y rutas comprobadas estáticamente; no acceso completo perfil desde producto |
| 34 | Perfil desde Events | NOT TESTED | Eventos públicos actuales y navegación local; apertura de identidad desde participante pendiente |
| 35 | Perfil desde carnet | NOT TESTED | Sport ID QR y carnet independiente pasan pruebas; enlace transversal completo no ejercitado |
| 36 | Cambio independiente fotografías | NOT TESTED | 25 buckets reales auditados, tests de aislamiento de mutación; sin subida nueva real |
| 37 | Solicitud de conexión social | NOT TESTED | Contrato de conexiones preexistente, acceso por actor, falta prueba completa con cuentas |
| 38 | Aceptación recíproca | NOT TESTED | R83 lectura red confirmed y políticas existentes; sin ciclo completo de conexión |
| 39 | Eliminación conexión | NOT TESTED | Operaciones existentes preservadas sin prueba nueva del ciclo |
| 40 | Bloqueo usuario | PASS | 33/33 neutral SQL bloqueo recíproco y respuesta legacy, 8 UI; staged |
| 41 | Publicación desde identidad autorizada | NOT TESTED | Selección explícita de actor y permisos backend existentes; no publicación nueva alojada |
| 42 | Publicación no autorizada | PASS | Personal neutral sin actor/compositor, tests permisos/multiaccess, SQL neutral separado |
| 43 | Plan Club y Federación simultáneos | PASS | Proyección de sujeto independiente y consulta por identidad, fixture; no contratación real |
| 44 | Dos clubes con planes distintos | PASS | Keys por sujeto, no mezcla de contexto, proyección verificada en test local |
| 45 | Plan Multiclub | BLOCKED | Catálogo/plan previo preservado; alcance contractual de varios beneficiarios pendiente del CEO |
| 46 | Cancelación independiente | BLOCKED | Historial de pagador separado y gate R118; no cancelación real o Stripe sandbox conectado |
| 47 | Revocación administrador | PASS | Roles/entitlement/revocación UI y SQL aislado de media 5 namespaces, sin revocar datos reales |
| 48 | Cambio contexto móvil | PASS | 390px, vistas 6 tipos y familia, 8 roles club y Owner; navegación, modal, selectores con fixture |
| 49 | Cambio contexto tablet | PASS | 768px, mismos tests |
| 50 | Cambio contexto ordenador | PASS | 1280px, mismos tests |
| 51 | Cambio contexto varias pestañas | PASS | Chromium dos pestañas mismo navegador/contexto, actor independiente tras recarga, revocación y guardas de feed |
| 52 | Acceso por enlace directo | PASS | browser-r330-public-regression: URLs/selección persistidas, retorno a detalle tras login; fixture |
| 53 | Acceso otro club manipulando IDs | PASS | R280 SQL, R333, R120 y context scope, casos aislados; RLS catálogos consultados |
| 54 | Acceso no autorizado a finanzas | PASS | test-kombax-phase1-finance-scope 17/17 + R120 y 17 invariantes repo/finanzas; local |
| 55 | Acceso a datos privados menor | PASS | R333 / R120 vínculo exacto, rechazo ajeno, RLS real metadatos; sin expediente real |
| 56 | Invitación alumno | NOT TESTED | R333 y pruebas de handler/alta fixture, entrega real del candidato no comprobada |
| 57 | Invitación tutor | NOT TESTED | R280 SQL solicitud, aprobación y revocación; entrega por correo no comprobada |
| 58 | Cobro cuota | BLOCKED | Contratos/totales y vistas finan PASS; no movimiento de dinero ni Stripe sandbox conectado |
| 59 | Cobro federativo autorizado | BLOCKED | Centro federativo y contrato V200 preservados; falta flujo de cobro sandbox completo |
| 60 | Compra producto | BLOCKED | Compra preparación cuenta base PASS; sin transacción de pago |
| 61 | Ticket gratuito | PASS | browser-free-admissions: reserva, QR, cartera, lector y gestor en 390/1440, transporte fixture sin dinero |
| 62 | Ticket de pago prueba autorizada | BLOCKED | Sin cuenta Stripe de prueba autorizada/validada para checkout de esta intervención |
| 63 | Recepción de notificaciones | BLOCKED | Pruebas header/dispatch preexistentes; falta dispositivo Android instalado y entrega real |
| 64 | Mensajería club | NOT TESTED | Contratos contextuales y menú PASS, sin intercambio real candidato |
| 65 | Mensajería eventos | NOT TESTED | Contratos privados existentes R322, flags preservadas; no intercambio real candidato |
| 66 | Mensajería comercial | NOT TESTED | Contratos y test 20063 Social Messaging PASS; ciclo Showcase dos cuentas no ejecutado |
| 67 | Visualización pública sin registro | PASS | browser-r330-public-regression 390/768/1280: cuatro tarjetas reales, Social 12, Events, Showcase, Descubrir, y SQL aislado R334 permisos; 20201 aún no desplegada |
| 68 | Preservación datos anteriores | PASS | Sin cambios en producción; migraciones aditivas staged; fixture conserva comentarios previos y respuestas legítimas, ZIP/base reversible. Recuentos post-migración pendientes de autorización |
| 69 | Owner | PASS | 11 destinos del menú Owner en 3 tamaños, usuario ordinario denegado en fixture; SQL Sport ID y permisos previos |
| 70 | Compilación/regresión general | PASS | Build 20201 Node 22.24.0, gate local 154 PASS, 0 P2 conocidos, 0 fallos nuevos; 480 JS y 1327 imports, artefacto sin demos |

**Aceptación final no sustituida por esta matriz.** Los PASS locales no garantizan la publicación segura de nuevas políticas o flujos alojados. El candidato conserva la publicación estable 20200 en producción. Las decisiones comerciales, permisos y política de menores descritas en el maestro necesitan validación antes de ampliar capacidades. La intervención no debe anunciarse como completada al 100% en producción mientras queden casos bloqueados/no ejecutados.
