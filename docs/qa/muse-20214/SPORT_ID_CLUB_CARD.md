# Candidato 20214 · tres carnets separados

Base publicada: 20213, commit 1806ca87a94bdc128072870c4c8ff4625e402fad.
No se han aplicado SQL, cambios de configuración ni despliegue de esta fase.
Finanzas Premium y cobros quedan intactos.

- SPORT ID físico: cuenta personal de 16 años cumplidos con correo confirmado y DOB privada, con o sin club. Nivel 1 permite declarar nueve roles, disciplina, club y federación. Un rol declarado no concede permisos ni licencias. Nivel 2/3 siguen exigiendo perfil personal verificado y revisión Owner. Entidades no son titulares del carnet. Conserva QR, privacidad, revocación y único carnet por cuenta.
- La emisión delegada sigue exigiendo alumno activo propio y vinculación. La emisión personal de un deportista sin club no permite al club imprimir o editar el carnet. El cambio voluntario del titular de una emisión delegada a declaración propia rota el QR.
- Accesos: Mi perfil contextual de Club/Marca/Federación/Competidor/Profesional/Media/Espectador; desde Mis espacios y portal propio, incluidos tutores para su propia cuenta (no hijos).
- Carnet privado de club: gestión en Personas → Alumnos; acceso muestra estado de activación en vez de desaparecer. Permisos, consentimiento, 13 paletas y QR privado independientes. La producción estaba desactivada tanto en las flags como en SQL. El candidato incluye ambas flags de frontend juntas, manteniendo el cierre de emisión en servidor hasta comprobar la vía de retirada. Activación y rollback requieren el procedimiento CLUB_CARD_ACTIVATION_20213.md. Retrato opcional inicialmente cerrado.
- Carnet deportivo digital y registro de licencias no se sustituyen.

Evidencia focal: 78 aserciones PGlite v4, test histórico v3 PASS; 5 tamaños (360/390/430/768/1280) navegador con entrada real contextual y RPC de prueba; 8 pruebas browser de ciclo de vida/impresión digital y física; carnet privado 327 verificaciones SQL, 17.306 comprobaciones de modelo/contraste, 152 de acceso y 5 tamaños browser (fixtures). 8 idiomas; R79 y runtime sin textos pendientes, 1560 comprobaciones de conocimiento. No equivalen a sesión real en producción ni PWA Android instalada.
