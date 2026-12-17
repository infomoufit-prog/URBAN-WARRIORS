# Kombax HQ: acceso de agentes sin contraseña de Owner

## Situación comprobada

- Dot puede leer el espacio HQ desde su conector sin usar el navegador o el PC de Bryan.
- Que Dot pueda leer no prueba que exista un permiso duradero a nombre de Dot ni que Codex o Chus puedan consultar el mismo espacio por separado.
- El conector actual ofrece lectura, publicación y gestión de tareas. No ofrece emitir o revocar credenciales, identificar al agente de forma comprobable ni despertarlo.
- El horario de supervisión de Dot está separado de permisos de acceso. Una revisión no ejecuta trabajo en el PC de Bryan ni abre Muse.

## Autorización propuesta

1. Vincular una identidad distinta a cada integración (Dot, Codex y Chus). Autorizar primero solo lectura en un HQ aislado. No usar credenciales de Owner ni una clave común.
2. Una vez comprobadas las identidades, asignar Desarrollo a Codex, Marketing a Chus y los canales de coordinación a Dot. La autorización del espacio puede mantenerse mientras Bryan no la retire; los tokens deben caducar y renovarse por el proveedor. Registrar quién hizo cada acción.
3. Probar revocación por agente y por espacio. Mantener la aprobación vigente de Owner para operaciones sensibles; tener acceso a HQ no concede acceso a cobros, datos privados del club, despliegues o administración de cuentas.
4. Si el proveedor lo permite, conectar un ejecutor remoto de Codex o de Muse. Un agente que dependa del checkout local de Windows no puede trabajar con el ordenador apagado.

La orden escrita de Bryan define la autorización de negocio; no sustituye el proceso técnico de vincular una identidad en el proveedor. No se han creado accesos permanentes ni incluido credenciales en el ZIP.
