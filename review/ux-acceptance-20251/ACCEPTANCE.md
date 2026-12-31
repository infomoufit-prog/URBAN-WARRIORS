# KOMBAX 20251 · integración de la auditoría UX aprobada
**Revisión aislada, no publicada.** Base fba5d48e388859d6e2ce33453039f296f90b9be6 / tree f436c6313a3d50dc455ce5ef25094f171a9118e5. Candidato 20250 queda intacto. CEO autorizó llegar a aceptación del informe, no publicar: no DDL, main/Netlify, activación de gates, hardware simulado presentado como real, ni IA Netlify.

## Protocolo de integración
Cada fuente se recibe por SHA/tree exacto y parent base, con diff de paths, pruebas observadas, límites y capturas sintéticas. No integrar commit intermedio. Copias de fuente y pruebas en ramas durable review independientes, no confiar en /tmp. En conflicto, merge semántico web primero, conservar ambos cambios autorizados; no resolver mediante checkout completo de un mirror/guía que borre trabajo ajeno. Regenerar dist/APK, catálogos/master/supplements Assist, fingerprints/anchors del módulo, 8 idiomas y mapas R79 desde fuentes finales; no ampliar presupuesto de ayuda ni permisos. Coordinar catálogo/anchors y metadatos exactos al final, no cinco variaciones de build. Versión 20251 una sola vez. Comparar 20250→20251: sin nueva migración/SQL, ningún gate/entitlement cambiado, sin Netlify configuración/AI, artefactos idénticos. Test de invariante anclado al árbol base incluye 110 flags por espejo, 1.066 SQL exactos, configuración normalizada y escenarios de producción/preview/APK exactos (hard OFF distinto de retrato independiente, cuyo default sigue OFF). La política de edad, identidad/privacidad, límites de publicación, confirmación y revocación no cambian.
Cada hallazgo debe conservar el resultado real observable y la ruta usada, no un count aislado sin entrada. Probar 360×800, 390×844, 844×390 horizontal y 1280×900, además referencias existentes; pulsaciones centro y esquinas, scroll, teclado, recarga/volver/cambio identidad o permiso, acceso denegado, gate OFF y exacta ausencia de escrituras/proveedor/externas en fixture. Los fixtures deben estar explícitamente marcados DEMO y no utilizar PII/datos reales. Los resultados cierran sólo después de versión exacta y CI; las pruebas hardware permanecen pendientes.

## 10 P1 agrupados
| ID | Fuente responsable | Aceptación mínima (ruta real) | Estado integración |
|---|---|---|---|
| A1 | Club/Owner | Menú móvil Mi Club visible temprano junto a Mi perfil; contexto de rol; 3/2 clics no aumentan; móvil/desktop; sin duplicar públicos ni selector | Pendiente SHA |
| A2 | Club/Owner | Gestor/Secretaría/Coordinación/Monitor, 844×390 acceso contextual a rápidas, vídeo completo, cinco/cuatro/dos exactos; clic ejecuta destino y autorización correcta | Pendiente SHA |
| B1 | Personal | Mi perfil Miembro: carnets cerca encabezado, aviso Social no afirma ficha única, privacidad accesible; medir y desde misma entrada 390; no edición/impresión no autorizada | Pendiente SHA |
| B2 | Personal | Familia dos hijos y titular propio, selector contextual arriba, cada credencial propia/seleccionada, retorno y cambio de hijo; QR efímero/revocación sin lector general | Pendiente SHA |
| B3 | Personal | .3 estado y CTA única junto a ficha/privacidad si corresponde, pendiente/firmada, autorización previa específica, retirada, gate OFF | Pendiente SHA |
| D1 | Mesa/Fed | Reloj local y Mesa de evento distinguibles; contextual 1 clic sólo rol/gate exacto, estado OFF honesto, no resultado oficial, control manual mantiene independencia | Pendiente SHA |
| E1 | Showcase/públicos | Assist no tapa CTA club/identidad en 360/390: hit-test centro y esquinas, scroll, teclado, avatar/X conservados, ninguna acción oculta | Pendiente SHA |
| E2 | Showcase/públicos | Portada Showcase catálogo/filtros acceso directo visible al entrar, hero íntegro, búsqueda y ficha siguen funcionando, no duplicación | Pendiente SHA |
| C1 | Assist | Matriz 13 contextos, 39+ preguntas, seis contextos heredados rutas correctas: licencias, Marca gestión vendedor, Media vídeo/perfil, organizador acreditación, Club cargo+conciliación, Familia firma/carnet hijo; no acción ni elevación, preguntas compuestas/negativas | Pendiente SHA |
| C2 | Assist | “5 asaltos de 3 minutos y descanso 1:30” precarga 5×180s/90s; forma explícita conserva PASS; revisar sin iniciar, términos ambiguos preguntan; cero proveedor/write | Pendiente SHA |

## 13 P2 agrupados
| ID | Fuente responsable | Aceptación | Estado |
|---|---|---|---|
| A3 | Club/Owner | Equipo una CTA invitar email, misma función y alternativa/código/estado; rol permitido/denegado, no envío real | Pendiente |
| A4 | Club/Owner | Monitor sin scope financiero: cartera no disponible clara; con scope permitido acceso; backend y revocación intactos | Pendiente |
| A5 | Club/Owner | Entrenamiento/Administración entradas primarias/contextuales y secundarias, no duplicar/romper ruta | Pendiente |
| B4 | Personal | Competidor compactar copia/métricas vacías, cinco acciones exactas, Nutrición elegible y Timer gratuito; vídeo/paletas preservados | Pendiente |
| B5 | Personal | Separar añadir hijo y solicitar inscripción; no hacer grupo obligatorio si flujo no lo requiere, respetar contrato y vínculo | Pendiente |
| D2 | Mesa/Fed | Centro agrupado Deporte, Equipo/accesos, Comunicación/informes, 20 herramientas preservadas y 9 locks claros, equipo universal separado de Ticketing, responsive | Pendiente |
| D3 | Mesa/Fed | Acreditación vs Entradas vs Control deportivo; verificación Plan B manual no registra llegada/QR, roles | Pendiente |
| D4 | Mesa/Fed | Federación/club propio, entradas/tabs sin duplicar, dueño de ámbito y club lectura; nueva evidencia si disponible, no activar títulos | Pendiente |
| E3 | Showcase/públicos | 360 tarjeta 2 columnas y CTA visible; DEMO aviso breve ampliable no oculta editor, misma frontera oficial/compra | Pendiente |
| E4 | Showcase/públicos | Timer acceso superior visible desde portada, gratis sin registro, vídeo entero no recortado, CTA persistente | Pendiente |
| E5 | Showcase/públicos | Actividad personal contextual desde mensajes; regreso mismo actor/identidad, invitado/otro rol denegado; no fusionar inbox/alcances | Pendiente |
| C3 | Assist | Nutrición OFF respuesta clara/acción posible, no prometer activo; gate ON sólo fixture con titular | Pendiente |
| C4 | Assist | Foco tras enviar se recupera accesible en diálogo, teclado, close/return y móvil sin overflow | Pendiente |

## Deuda de cobertura (no defectos funcionales)
- A6: registrar y actualizar test-club-quick-actions-browser y test-kombax-core-club-owner-browser: Monitor exacto Asistencia+Timer, Gestor/Secretaría cinco, Coordinación cuatro, soporte/rol denegado. No bajar aserciones o aumentar alcance.
- B6: test familiar antiguo reemplaza expectativa de 0 Sport ID por propiedad exacta del titular autenticado elegible, hijos no obtienen ID público por tutor, no otras cuentas.

## Validación transversal
- Desde sesión/identidad real de prueba: Gestor, Coordinación, Secretaría, Monitor, Miembro, Familia (dos hijos), Competidor, Federación, Profesional/organizador, Espectador, Marca, Media, Owner y soporte. Entrada real, acción observada, cierre y retorno; nunca reutilizar privilegios entre contextos. Menús rápidos 5/4/2 según rol; Competidor exactamente 5 ON/OFF Nutrición y Descubrir sigue en sidebar, Timer sin duplicar. 
- Contratos: todos 110 defaults y release policy 20250 exactos; 1.066 SQL exactos; no nuevas DDL; mismo código de generación política/Netlify. New hard OFF Mesa/ring/federación/rutina; retrato independientes default OFF, cámara sólo isolated preview existente; no ejecutar. 
- Próxima aceptación: recorridos browser suma suites base + nuevos por agente y cobertura reparada; local acumulativo + R79 estricto 8 idiomas, Deno Edge closure, gate test, escaneo Secretlint pinned de árbol pre-informe exacto, manifest de todos paths y cierre SHA/tree remoto exacto, CI cumulative/browser ambos verdes. No tratar logs antiguos/CI parcial como nueva aceptación.
- Demo final privada: capturas de árbol integrado exacto con estados sintéticos, antes/después cuando fuente disponible, mostrar cambios reales y no recrear imágenes perdidas; si se pierde entorno, conservar refs y evidencia durable. Dossier previo 20250 separado, no se confunde con nuevo. Physical Android/cámara/push/auth/Stripe/correo permanecen fuera de certificación hasta prueba real.
