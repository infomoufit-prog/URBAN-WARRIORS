// Static reviewed inventory. No runtime authorization or writes; never use a row as proof of entitlement.
export const ownerAuthorityInventory=Object.freeze({
  "sourceBase": "3ef28c7e5ee1704384b06cc5133dd1f91cbd331c",
  "inventoryRevision": "da9642e2fe4313b65cd6ece16deb9d99482ce638",
  "capabilities": [
    {
      "id": "brand.analytics.read",
      "title": "Consultar analítica de marca",
      "family": "Marca",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "brand.opportunities.publish",
      "title": "Publicar oportunidades como marca",
      "family": "Marca",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "brand.profile.corporate",
      "title": "Gestionar ficha corporativa",
      "family": "Marca",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "club.federations.manage",
      "title": "Gestionar afiliaciones del club",
      "family": "Club",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-clubs",
      "kind": "capability"
    },
    {
      "id": "club.licenses.manage",
      "title": "Gestionar licencias del club",
      "family": "Club",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-clubs",
      "kind": "capability"
    },
    {
      "id": "club.licenses.read",
      "title": "Consultar licencias del club",
      "family": "Club",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-clubs",
      "kind": "capability"
    },
    {
      "id": "club.licenses.submit",
      "title": "Enviar solicitudes de licencias",
      "family": "Club",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-clubs",
      "kind": "capability"
    },
    {
      "id": "club.manage",
      "title": "Administrar club",
      "family": "Club",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-clubs",
      "kind": "capability"
    },
    {
      "id": "competitor.analytics.read",
      "title": "Consultar analítica deportiva",
      "family": "Competidor",
      "plans": [
        "competidor_premium"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "competitor.opportunities.receive",
      "title": "Recibir oportunidades deportivas",
      "family": "Competidor",
      "plans": [
        "competidor_premium"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "competitor.profile.advanced",
      "title": "Perfil avanzado competidor",
      "family": "Competidor",
      "plans": [
        "competidor_premium"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "competitor.record.manage",
      "title": "Gestionar historial deportivo",
      "family": "Competidor",
      "plans": [
        "competidor_premium"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "contact.request",
      "title": "Solicitar contacto",
      "family": "Mensajería",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-support-entity",
      "kind": "capability"
    },
    {
      "id": "events.medical.assignments.read",
      "title": "Consultar asignaciones médicas",
      "family": "Events",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.official.assignments.read",
      "title": "Consultar asignaciones de oficiales",
      "family": "Events",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.official.results.submit",
      "title": "Enviar resultados oficiales",
      "family": "Events",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.engage",
      "title": "Interactuar en Events",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.fightcards.read",
      "title": "Consultar cartelera pública",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.fights.manage",
      "title": "Gestionar combates",
      "family": "Events",
      "plans": [
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.organize",
      "title": "Organizar eventos públicos",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.participate",
      "title": "Participar en Events",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.partners.manage",
      "title": "Gestionar colaboradores de Events",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.read",
      "title": "Consultar Events público",
      "family": "Events",
      "plans": [],
      "profileCount": 5,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.share",
      "title": "Compartir eventos",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "events.public.share.social",
      "title": "Compartir eventos en Social",
      "family": "Events",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-capabilities",
      "kind": "capability"
    },
    {
      "id": "federation.calendar.publish",
      "title": "Publicar calendario federativo",
      "family": "Federación",
      "plans": [
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.clubs.directory",
      "title": "Directorio de clubes afiliados",
      "family": "Federación",
      "plans": [
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.clubs.manage",
      "title": "Gestionar clubes afiliados",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 3,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.clubs.read",
      "title": "Consultar clubes afiliados",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 6,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.documents.publish",
      "title": "Publicar documentación federativa",
      "family": "Federación",
      "plans": [
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.federates.read",
      "title": "Consultar federados",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 4,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.licenses.approve",
      "title": "Aprobar licencias federativas",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 2,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.licenses.read",
      "title": "Consultar licencias federativas",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 5,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.licenses.review",
      "title": "Revisar licencias federativas",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 3,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.results.official",
      "title": "Resultados oficiales federativos",
      "family": "Federación",
      "plans": [
        "federacion_institucional",
        "federation",
        "federation_partner"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.team.communications",
      "title": "Comunicaciones del equipo federativo",
      "family": "Federación",
      "plans": [],
      "profileCount": 0,
      "roleCount": 3,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.team.finance",
      "title": "Finanzas del equipo federativo",
      "family": "Federación",
      "plans": [],
      "profileCount": 0,
      "roleCount": 2,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "federation.team.manage",
      "title": "Gestionar equipo federativo",
      "family": "Federación",
      "plans": [],
      "profileCount": 1,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "licenses.self.documents.manage",
      "title": "Gestionar documentos de licencia propia",
      "family": "Licencias",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "licenses.self.read",
      "title": "Consultar licencia propia",
      "family": "Licencias",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "licenses.self.request",
      "title": "Solicitar licencia propia",
      "family": "Licencias",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-organizations",
      "kind": "capability"
    },
    {
      "id": "manager.licenses.manage_delegated",
      "title": "Gestionar licencias delegadas",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "privacy.self",
      "title": "Gestionar privacidad propia",
      "family": "Privacidad",
      "plans": [],
      "profileCount": 5,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-privacy",
      "kind": "capability"
    },
    {
      "id": "professional.clients.manage",
      "title": "Gestionar clientes profesionales",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.credentials.manage",
      "title": "Gestionar credenciales profesionales",
      "family": "Verificaciones",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-verifications",
      "kind": "capability"
    },
    {
      "id": "professional.credentials.medical",
      "title": "Credenciales médicas",
      "family": "Verificaciones",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-verifications",
      "kind": "capability"
    },
    {
      "id": "professional.credentials.official",
      "title": "Credenciales de oficiales",
      "family": "Verificaciones",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-verifications",
      "kind": "capability"
    },
    {
      "id": "professional.delegations.manage",
      "title": "Gestionar delegación profesional",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.finance.manage",
      "title": "Gestionar finanzas profesionales",
      "family": "Profesional",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.finance.reports",
      "title": "Informes financieros profesionales",
      "family": "Profesional",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.licenses.read_authorized",
      "title": "Consultar licencias autorizadas",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 2,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.opportunities.manage",
      "title": "Gestionar oportunidades profesionales",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.profile.manage",
      "title": "Gestionar perfil profesional",
      "family": "Profesional",
      "plans": [],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.represented.manage",
      "title": "Gestionar personas representadas",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.schedule.manage",
      "title": "Gestionar agenda profesional",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 6,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.services.manage",
      "title": "Gestionar servicios profesionales",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 5,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.sessions.manage",
      "title": "Gestionar sesiones profesionales",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "professional.training.notes.manage",
      "title": "Gestionar notas de entrenamiento",
      "family": "Profesional",
      "plans": [],
      "profileCount": 0,
      "roleCount": 1,
      "sensitive": true,
      "target": "owner-professional-credentials",
      "kind": "capability"
    },
    {
      "id": "profile.album.publish",
      "title": "Publicar álbum del perfil",
      "family": "Perfiles",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "profile.card.share",
      "title": "Compartir carnet del perfil",
      "family": "Perfiles",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "profile.direct.manage",
      "title": "Gestionar identidad directa",
      "family": "Perfiles",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "profile.qr",
      "title": "Acceso QR del perfil",
      "family": "Perfiles",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "profile.self.read",
      "title": "Consultar perfil propio",
      "family": "Perfiles",
      "plans": [],
      "profileCount": 5,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "profile.settings.manage",
      "title": "Ajustes de perfil",
      "family": "Perfiles",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "profile.verified.badge",
      "title": "Distintivo de perfil verificado",
      "family": "Perfiles",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-identities",
      "kind": "capability"
    },
    {
      "id": "showcase.publish",
      "title": "Publicar en Showcase",
      "family": "Showcase",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "marca_profesional"
      ],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-commercial",
      "kind": "capability"
    },
    {
      "id": "showcase.read",
      "title": "Consultar Showcase",
      "family": "Showcase",
      "plans": [],
      "profileCount": 5,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-commercial",
      "kind": "capability"
    },
    {
      "id": "social.moderate",
      "title": "Moderación Social",
      "family": "Social",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-team",
      "kind": "capability"
    },
    {
      "id": "social.publish",
      "title": "Publicar en Social",
      "family": "Social",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 1,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-team",
      "kind": "capability"
    },
    {
      "id": "social.read",
      "title": "Consultar Social",
      "family": "Social",
      "plans": [
        "brand_enterprise",
        "brand_growth",
        "brand_start",
        "competidor_premium",
        "federacion_institucional",
        "federation",
        "federation_partner",
        "marca_profesional"
      ],
      "profileCount": 2,
      "roleCount": 0,
      "sensitive": false,
      "target": "owner-team",
      "kind": "capability"
    },
    {
      "id": "support.self",
      "title": "Solicitar soporte propio",
      "family": "Soporte",
      "plans": [],
      "profileCount": 5,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-support-entity",
      "kind": "capability"
    },
    {
      "id": "verification.review",
      "title": "Revisión de verificaciones",
      "family": "Verificaciones",
      "plans": [],
      "profileCount": 0,
      "roleCount": 0,
      "sensitive": true,
      "target": "owner-verifications",
      "kind": "capability"
    }
  ],
  "actions": [
    {
      "id": "club_public_team",
      "title": "Permisos públicos del equipo del club",
      "family": "Equipo Club",
      "state": "existing_dedicated",
      "route": "Clubes → club → Equipo activo → Permisos públicos",
      "note": "5 permisos públicos exactos. Miembro activo del club; sin caducidad individual existente; revocación explícita.",
      "target": "owner-clubs",
      "kind": "action"
    },
    {
      "id": "club_event_media",
      "title": "Política de imágenes de evento",
      "family": "Eventos",
      "state": "existing_scoped_conditionally_ready",
      "route": "Clubes → club → política de imágenes de evento",
      "note": "1–90 días, Owner AAL2, club activo, confirmación y revisión de versión. Subidas separadas.",
      "target": "owner-clubs",
      "kind": "action"
    },
    {
      "id": "event_promotions",
      "title": "Promoción de evento",
      "family": "Eventos",
      "state": "existing_scoped_gate_check_pending",
      "route": "Verificaciones/Operaciones → Promoción de evento",
      "note": "1–365 días, evento exacto y motivo; disponibilidad de versión no certificada.",
      "target": "owner-verifications",
      "kind": "action"
    },
    {
      "id": "hq_media",
      "title": "Moderación multimedia HQ",
      "family": "HQ",
      "state": "existing_dedicated",
      "route": "Moderación multimedia → Administrar permisos → Conceder acceso por un año",
      "note": "365 días, Owner AAL2, cuenta independiente confirmada. Revisión/escalado; ocultación reversible opcional con MFA. Captura: cero concesiones activas.",
      "target": "owner-team",
      "kind": "action"
    },
    {
      "id": "hq_transport",
      "title": "Acceso de transporte HQ",
      "family": "HQ",
      "state": "existing_list_revoke_not_provision",
      "route": "HQ transport grant administration",
      "note": "30 días; identidad de transporte verificada por separado; no acceso amplio.",
      "target": "owner-team",
      "kind": "action"
    },
    {
      "id": "legacy_moderator",
      "title": "Moderación global anterior",
      "family": "Moderación",
      "state": "existing_sensitive_not_for_assistant",
      "route": "Identidades → Rol global de moderación",
      "note": "Rol global amplio sin vencimiento, incluye acciones sensibles. No utilizar como Asistente Owner.",
      "target": "owner-identities",
      "kind": "action"
    },
    {
      "id": "verifier",
      "title": "Acceso documental de verificación",
      "family": "Verificaciones",
      "state": "existing_sensitive_not_for_assistant",
      "route": "Identidades → Acceso a verificación privada",
      "note": "Permiso documental privado; no vencimiento individual. Evidencia y motivo, no concesión arbitraria.",
      "target": "owner-verifications",
      "kind": "action"
    },
    {
      "id": "club_plan",
      "title": "Activar o rechazar solicitud de plan",
      "family": "Planes",
      "state": "existing_dedicated_review",
      "route": "Solicitudes comerciales → activar/rechazar plan",
      "note": "Solicitud y contratación separadas; no se acredita pago por activar acceso.",
      "target": "owner-plan-requests",
      "kind": "action"
    },
    {
      "id": "punctual_request",
      "title": "Revisar activación puntual",
      "family": "Planes",
      "state": "existing_review_not_generic",
      "route": "Solicitudes comerciales → revisar activación",
      "note": "Solicitud de activación existente. Duración/código concreto; no habilitación ilimitada.",
      "target": "owner-plan-requests",
      "kind": "action"
    },
    {
      "id": "seller",
      "title": "Revisión de vendedor",
      "family": "Verificaciones",
      "state": "existing_evidence_review",
      "route": "Vendedores y compradores → revisar vendedor",
      "note": "Proveedor legítimo, identidad y documentos/políticas; preparación Stripe separada.",
      "target": "owner-market-verifications",
      "kind": "action"
    },
    {
      "id": "buyer",
      "title": "Revisión de comprador",
      "family": "Verificaciones",
      "state": "existing_evidence_review",
      "route": "Vendedores y compradores → revisar comprador",
      "note": "Identidad y edad verificadas con evidencia real.",
      "target": "owner-market-verifications",
      "kind": "action"
    },
    {
      "id": "ticketing_access",
      "title": "Solicitud de Events Ticketing",
      "family": "Eventos",
      "state": "existing_review_not_timed_bonus",
      "route": "Servicios comerciales → Events Ticketing",
      "note": "Servicio de evento exacto, contrato, vendedor y requisitos de pago.",
      "target": "owner-commercial",
      "kind": "action"
    },
    {
      "id": "profile_verify",
      "title": "Verificación de identidad",
      "family": "Verificaciones",
      "state": "existing_evidence_review",
      "route": "Centro de verificaciones → Revisar/resolver",
      "note": "Identidad, representación, contacto y evidencia. No activa plan o pago.",
      "target": "owner-verifications",
      "kind": "action"
    },
    {
      "id": "professional_credentials",
      "title": "Credenciales profesionales",
      "family": "Verificaciones",
      "state": "existing_evidence_review",
      "route": "Credenciales profesionales → revisión",
      "note": "Validez de credencial y especialidad independiente.",
      "target": "owner-professional-credentials",
      "kind": "action"
    },
    {
      "id": "sport_id_levels",
      "title": "Revisión Sport ID niveles 2/3",
      "family": "Carnets",
      "state": "existing_evidence_review",
      "route": "Sport ID Owner → revisar nivel",
      "note": "Carnet y revisión exactos; evidencia para niveles superiores.",
      "target": "owner-sport-id",
      "kind": "action"
    },
    {
      "id": "sports_age",
      "title": "Prueba de edad deportiva",
      "family": "Ficha deportiva",
      "state": "existing_evidence_review",
      "route": "Verificaciones → prueba de edad",
      "note": "Cuenta, documento, elección y revocación independientes.",
      "target": "owner-verifications",
      "kind": "action"
    },
    {
      "id": "sports_document_age",
      "title": "Documento de edad deportiva",
      "family": "Ficha deportiva",
      "state": "existing_evidence_review",
      "route": "Verificaciones → documento de edad",
      "note": "Documento original y fecha real; consentimiento específico separado.",
      "target": "owner-verifications",
      "kind": "action"
    },
    {
      "id": "privacy_delete",
      "title": "Solicitud de eliminación",
      "family": "Privacidad",
      "state": "existing_irreversible_confirmation",
      "route": "Solicitudes eliminación → revisión y ejecutar",
      "note": "Owner/privacidad, confirmación exacta y autorización reciente; nunca delegar por bono.",
      "target": "owner-privacy",
      "kind": "action"
    },
    {
      "id": "public_content_moderation",
      "title": "Moderación de contenido",
      "family": "Moderación",
      "state": "existing_sensitive_action",
      "route": "Moderación contenido → editar/ocultar/restaurar/eliminar",
      "note": "Ocultar/restaurar según autoridad; eliminar requiere confirmación.",
      "target": "owner-operations",
      "kind": "action"
    },
    {
      "id": "owner_personal_mfa",
      "title": "MFA personal del Owner",
      "family": "Seguridad",
      "state": "holder_security_action",
      "route": "Seguridad → Google Authenticator personal",
      "note": "El titular vincula y verifica su propio factor.",
      "target": "security-console",
      "kind": "action"
    },
    {
      "id": "owner_assistant",
      "title": "Invitación Asistente de Owner",
      "family": "Equipo",
      "state": "integration_required",
      "route": "Nueva invitación/asistente",
      "note": "Invitación vinculada a cuenta; un uso, vigencia de prueba 1–365 días. Requiere integración externa.",
      "target": "owner-team",
      "kind": "action"
    },
    {
      "id": "bonus_templates",
      "title": "Bonos de funciones puntuales",
      "family": "Planes",
      "state": "integration_required",
      "route": "Bonos → Crear/editar/asignar plantilla",
      "note": "Bonos de funciones 1–30 días en laboratorio, consumidor específico pendiente. Las plantillas de plan son candidato separado.",
      "target": "owner-plan-bonuses",
      "kind": "action"
    },
    {
      "id": "private_events",
      "title": "Eventos internos del club",
      "family": "Club",
      "state": "existing_tenant_actor_not_owner_grant",
      "route": "Mi Club → Eventos internos",
      "note": "Miembro activo y rol gestor exacto; sin cuota pública.",
      "target": "owner-clubs",
      "kind": "action"
    },
    {
      "id": "mesa",
      "title": "Mesa de combate",
      "family": "Eventos",
      "state": "technical_gate_off",
      "route": "Mis Eventos → Mesa de combate",
      "note": "Permiso del evento/ring y disponibilidad técnica; no grant genérico desde Owner.",
      "target": "owner-capabilities",
      "kind": "action"
    },
    {
      "id": "sport_record",
      "title": "Ficha deportiva privada",
      "family": "Club",
      "state": "existing_tenant_actor_not_owner_grant",
      "route": "Alumnos → ficha deportiva privada",
      "note": "Gestor, alumno y club exactos con sesión válida; no consentimiento público implícito.",
      "target": "owner-clubs",
      "kind": "action"
    },
    {
      "id": "sport_public",
      "title": "Publicación de ficha deportiva",
      "family": "Descubrir",
      "state": "holder_consent_age_and_canonical",
      "route": "Ficha deportiva → publicar",
      "note": "Consentimiento y evidencia de edad/titularidad; foto independiente.",
      "target": "owner-clubs",
      "kind": "action"
    },
    {
      "id": "holder_consent",
      "title": "Consentimiento del titular o tutor",
      "family": "Privacidad",
      "state": "holder_decision_only",
      "route": "Inscripción/Autorizaciones personales",
      "note": "Titular/tutor firma alcance exacto y revoca; no override Owner.",
      "target": "owner-club-card-guardians",
      "kind": "action"
    },
    {
      "id": "federation_team",
      "title": "Equipo de federación",
      "family": "Federación",
      "state": "domain_delegation",
      "route": "Equipo de federación",
      "note": "Federación activa y verificada; rol e invitación específicos.",
      "target": "owner-organizations",
      "kind": "action"
    },
    {
      "id": "event_staff",
      "title": "Equipo del evento",
      "family": "Eventos",
      "state": "domain_delegation",
      "route": "Centro evento → Equipo → invitar",
      "note": "Organizador autorizado del evento; rol de destino limitado.",
      "target": "owner-capabilities",
      "kind": "action"
    },
    {
      "id": "brand_team",
      "title": "Equipo de marca",
      "family": "Marca",
      "state": "domain_delegation",
      "route": "Equipo de marca → rol",
      "note": "Gestor autorizado de marca; identidad exacta.",
      "target": "owner-organizations",
      "kind": "action"
    },
    {
      "id": "club_family_member",
      "title": "Vinculación club / familia",
      "family": "Club",
      "state": "domain_delegation",
      "route": "Alumnos/Familias → vinculación/roles",
      "note": "Relación de cuenta y rol club/familia reales; no conversión sintética.",
      "target": "owner-clubs",
      "kind": "action"
    },
    {
      "id": "stripe",
      "title": "Conectar Stripe / vendedor",
      "family": "Finanzas",
      "state": "external_provider_required",
      "route": "Conectar Stripe / vendedor",
      "note": "KYC y cuenta comercial legítima; Owner no procesa el pago.",
      "target": "owner-commercial",
      "kind": "action"
    },
    {
      "id": "provider_wake",
      "title": "Tarea periódica del asistente",
      "family": "Equipo",
      "state": "external_provider_required",
      "route": "Tarea automática periódica",
      "note": "Identidad firmada y permisos de ejecución externa; programar no garantiza ejecución.",
      "target": "owner-team",
      "kind": "action"
    }
  ],
  "gateGroups": {
    "Events": 36,
    "Ficha deportiva": 15,
    "Carnets": 16,
    "Inscripciones": 3,
    "Federación": 18,
    "Entrenamiento": 2,
    "Finanzas": 10,
    "Assist": 5,
    "Comunicaciones": 2,
    "Migración": 1,
    "Social": 2,
    "Showcase": 2,
    "Interclub": 2,
    "Nutrición": 1
  },
  "planCount": 13,
  "limitCount": 32,
  "routeCount": 48
});
