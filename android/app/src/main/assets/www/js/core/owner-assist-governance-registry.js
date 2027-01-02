// Reviewed source registry; never an ACL or mutation dispatch.
export const governanceRegistry=Object.freeze({
  "schema": 1,
  "baseTree": "b38f6ea7d84955ab7125fdf61d3bbfb2c8e0be73",
  "domains": [
    {
      "id": "membership",
      "mode": "tenant",
      "target": "owner-clubs",
      "existingActions": [
        "club_public_team"
      ],
      "guides": [
        "students",
        "enrollments",
        "team",
        "access",
        "member-profile"
      ],
      "capabilities": [
        "club.manage"
      ],
      "actions": [
        "club_family_member"
      ],
      "gates": [
        "studentInvites",
        "enrollmentPending20236",
        "nativeSportEnrollment20247"
      ],
      "routes": [
        "members",
        "enrollments",
        "requests",
        "users",
        "scopes"
      ],
      "modules": [
        "identity_admin"
      ],
      "permissions": [
        "member",
        "enrollmentManage",
        "invite"
      ],
      "identities": [
        "club",
        "miembro",
        "familia"
      ],
      "deletion": {
        "mode": "tenant",
        "controls": [],
        "reason": "tenant"
      }
    },
    {
      "id": "club-settings",
      "mode": "tenant",
      "target": "owner-clubs",
      "existingActions": [
        "club_public_team"
      ],
      "guides": [
        "settings",
        "profile",
        "team"
      ],
      "capabilities": [],
      "actions": [
        "club_public_team"
      ],
      "gates": [],
      "routes": [
        "settings",
        "profile",
        "workspace"
      ],
      "modules": [
        "profile_team"
      ],
      "permissions": [
        "clubConfig"
      ],
      "identities": [
        "club"
      ],
      "deletion": {
        "mode": "deactivate",
        "controls": [
          "club-status"
        ],
        "reason": "deactivate"
      }
    },
    {
      "id": "commercial",
      "mode": "review",
      "target": "owner-plan-requests",
      "existingActions": [
        "club_plan",
        "punctual_request",
        "bonus_templates"
      ],
      "guides": [
        "service-activate",
        "identity-choose"
      ],
      "capabilities": [],
      "actions": [
        "club_plan",
        "punctual_request",
        "bonus_templates"
      ],
      "gates": [],
      "routes": [
        "plans-services"
      ],
      "modules": [
        "plans_services",
        "activation_checklist"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "club-plan",
          "direct-plan"
        ],
        "reason": "revoke"
      }
    },
    {
      "id": "public-events",
      "mode": "evidence",
      "target": "owner-event-publication",
      "existingActions": [
        "profile_verify",
        "private_events"
      ],
      "guides": [
        "profile-events",
        "events-create",
        "events-explore",
        "events"
      ],
      "capabilities": [
        "events.public.organize",
        "events.public.partners.manage",
        "events.public.engage",
        "events.public.fightcards.read",
        "events.public.read",
        "events.public.share",
        "events.public.share.social",
        "events.public.participate"
      ],
      "actions": [],
      "gates": [
        "eventFederationPublication",
        "eventFederationPublicationWithdrawals",
        "eventModel20211",
        "eventClubRegistration",
        "eventClubRegistrationWithdrawals",
        "eventProfessionalParticipation20235",
        "eventWorkspaceActivation20233",
        "publicEventsExplorer",
        "eventFederationCoordination"
      ],
      "routes": [
        "kombax-events",
        "my-events"
      ],
      "modules": [
        "events",
        "organizer_events",
        "event_interests",
        "calendar"
      ],
      "permissions": [
        "eventManage"
      ],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "publication-evidence",
          "exact-event-quota-bonus"
        ],
        "reason": "publication"
      }
    },
    {
      "id": "event-operations",
      "mode": "tenant",
      "target": "owner-event-compliance",
      "existingActions": [
        "event_staff"
      ],
      "guides": [
        "events",
        "profile-events",
        "member-events"
      ],
      "capabilities": [
        "events.medical.assignments.read",
        "events.official.assignments.read",
        "events.official.results.submit",
        "events.public.fights.manage"
      ],
      "actions": [
        "event_staff",
        "mesa"
      ],
      "gates": [
        "eventFightDesk",
        "eventFightDeskHistory20250",
        "eventFightDeskRing20250",
        "eventMatchmaking",
        "eventSportControl",
        "eventSportControlWithdrawals",
        "eventOps20235",
        "eventStaff20235",
        "eventSportCamera20212",
        "credentialCamera20233",
        "eventFederationCredentialManual20239",
        "eventFederationCredential20239",
        "eventLicenseConsentWithdrawals"
      ],
      "routes": [
        "events"
      ],
      "modules": [
        "fight_cards",
        "operational_planning"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "profesional",
        "competidor"
      ],
      "deletion": {
        "mode": "tenant",
        "controls": [],
        "reason": "tenant"
      }
    },
    {
      "id": "event-results",
      "mode": "gate",
      "target": "owner-event-compliance",
      "existingActions": [],
      "guides": [
        "events",
        "profile-events",
        "member-events"
      ],
      "capabilities": [
        "federation.results.official"
      ],
      "actions": [],
      "gates": [
        "arenaRealtime",
        "arenaAwards20255",
        "federationBoutValidation20239",
        "eventCompetitionReport20212",
        "federationCompetitionScope20250",
        "federationAwards20250"
      ],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "competidor",
        "profesional",
        "miembro"
      ],
      "deletion": {
        "mode": "retain",
        "controls": [],
        "reason": "retain"
      }
    },
    {
      "id": "event-media",
      "mode": "review",
      "target": "owner-clubs",
      "existingActions": [
        "club_event_media"
      ],
      "guides": [
        "events",
        "member-events",
        "profile-events"
      ],
      "capabilities": [],
      "actions": [
        "club_event_media"
      ],
      "gates": [
        "clubEventMediaNext",
        "clubEventCover20235",
        "arenaPrivatePortraitNext",
        "arenaPrivatePortraitWithdrawalsNext"
      ],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "competidor",
        "miembro"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "club-event-media"
        ],
        "reason": "media"
      }
    },
    {
      "id": "event-ticketing",
      "mode": "review",
      "target": "owner-commercial",
      "existingActions": [
        "ticketing_access"
      ],
      "guides": [
        "events-create",
        "profile-events",
        "events-explore",
        "member-events"
      ],
      "capabilities": [],
      "actions": [
        "ticketing_access"
      ],
      "gates": [
        "eventTicketCamera20212"
      ],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "miembro",
        "familia",
        "media",
        "espectador"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "ticketing-and-seller",
          "general-timed-ticketing-grant"
        ],
        "reason": "ticketing"
      }
    },
    {
      "id": "event-promotion",
      "mode": "review",
      "target": "owner-verifications",
      "existingActions": [
        "event_promotions"
      ],
      "guides": [
        "events-create",
        "profile-events"
      ],
      "capabilities": [],
      "actions": [
        "event_promotions"
      ],
      "gates": [
        "eventPromotions2027",
        "eventPromotionsP0",
        "eventSponsorWorkspace2027",
        "eventGiveawayLifecyclePreview"
      ],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "media"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "promotion-exact"
        ],
        "reason": "revoke"
      }
    },
    {
      "id": "private-events",
      "mode": "tenant",
      "target": "owner-clubs",
      "existingActions": [],
      "guides": [
        "events",
        "member-events",
        "interclub-private"
      ],
      "capabilities": [],
      "actions": [
        "private_events"
      ],
      "gates": [
        "interclubPrivate20249",
        "interclubCamera20249"
      ],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "miembro",
        "familia"
      ],
      "deletion": {
        "mode": "tenant",
        "controls": [],
        "reason": "tenant"
      }
    },
    {
      "id": "showcase",
      "mode": "tenant",
      "target": "owner-commercial",
      "existingActions": [
        "seller",
        "public_content_moderation"
      ],
      "guides": [
        "showcase",
        "profile-showcase",
        "showcase-publish",
        "showcase-explore",
        "member-showcase"
      ],
      "capabilities": [
        "showcase.publish",
        "showcase.read"
      ],
      "actions": [],
      "gates": [
        "brandShowcaseProvider",
        "showcaseExactDetail"
      ],
      "routes": [
        "showcase",
        "my-showcase"
      ],
      "modules": [
        "showcase",
        "brand_catalog",
        "brand_orders",
        "seller_center"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "reconcile",
        "controls": [
          "catalog-courtesy-25",
          "expired-courtesy-reconcile"
        ],
        "reason": "reconcile"
      }
    },
    {
      "id": "seller-buyer",
      "mode": "evidence",
      "target": "owner-market-verifications",
      "existingActions": [
        "seller",
        "buyer"
      ],
      "guides": [
        "profile-showcase",
        "showcase-explore",
        "showcase-publish"
      ],
      "capabilities": [],
      "actions": [
        "seller",
        "buyer"
      ],
      "gates": [],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "moderate",
        "controls": [
          "ticketing-and-seller"
        ],
        "reason": "seller"
      }
    },
    {
      "id": "social-profile",
      "mode": "tenant",
      "target": "owner-identities",
      "existingActions": [
        "public_content_moderation",
        "profile_verify"
      ],
      "guides": [
        "social",
        "social-publish",
        "social-media",
        "profile-public",
        "member-social",
        "social-explore"
      ],
      "capabilities": [
        "social.publish",
        "social.read",
        "profile.album.publish",
        "profile.card.share",
        "profile.direct.manage",
        "profile.qr",
        "profile.self.read",
        "profile.settings.manage"
      ],
      "actions": [],
      "gates": [
        "socialClubFeed",
        "publicSocialExplorer"
      ],
      "routes": [
        "social",
        "personal-profile"
      ],
      "modules": [
        "social",
        "public_profile",
        "identity_profile",
        "content_center",
        "saved"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "moderate",
        "controls": [
          "report-resolution",
          "profile-status"
        ],
        "reason": "moderate"
      }
    },
    {
      "id": "moderation",
      "mode": "evidence",
      "target": "owner-team",
      "existingActions": [
        "hq_media",
        "legacy_moderator",
        "public_content_moderation"
      ],
      "guides": [
        "social",
        "privacy",
        "showcase"
      ],
      "capabilities": [
        "social.moderate"
      ],
      "actions": [
        "hq_media",
        "hq_transport",
        "legacy_moderator",
        "public_content_moderation"
      ],
      "gates": [],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "moderate",
        "controls": [
          "report-resolution"
        ],
        "reason": "moderate"
      }
    },
    {
      "id": "verification",
      "mode": "evidence",
      "target": "owner-verifications",
      "existingActions": [
        "profile_verify",
        "professional_credentials",
        "verifier"
      ],
      "guides": [
        "profile-documents",
        "identity-create",
        "identity-choose"
      ],
      "capabilities": [
        "profile.verified.badge",
        "verification.review",
        "professional.credentials.manage",
        "professional.credentials.medical",
        "professional.credentials.official"
      ],
      "actions": [
        "verifier",
        "profile_verify",
        "professional_credentials",
        "sports_age",
        "sports_document_age"
      ],
      "gates": [],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media"
      ],
      "deletion": {
        "mode": "unsupported",
        "controls": [],
        "reason": "unsupported"
      }
    },
    {
      "id": "sport-record",
      "mode": "holder",
      "target": "owner-clubs",
      "existingActions": [
        "sport_public",
        "sports_age",
        "sports_document_age"
      ],
      "guides": [
        "students",
        "profile-public",
        "member-profile",
        "profile-documents"
      ],
      "capabilities": [
        "competitor.record.manage",
        "competitor.profile.advanced",
        "competitor.analytics.read"
      ],
      "actions": [
        "sport_record",
        "sport_public"
      ],
      "gates": [
        "memberSportRecordHolder20238",
        "sportRecordClubValidation20247",
        "memberSportPublicExtras20241",
        "memberSportRecord20237",
        "memberSportPublication20237",
        "memberSportAgeEvidence20237",
        "memberSportDocumentAge20237",
        "sportRecordScope20236",
        "clubFighterDelegation20220",
        "clubFighterDelegationWithdrawals20220",
        "federationDirectoryDelegation20234",
        "federationDirectoryDelegationWithdrawals20234",
        "memberSportPortrait20241",
        "memberSportPortraitWithdrawals20241",
        "clubFighterPortrait20241",
        "directoryWebPortrait",
        "directoryWebPortraitWithdrawals",
        "federationPortraitManage20250",
        "federationPortraitWithdrawals20250",
        "federationSportPortrait20250"
      ],
      "routes": [
        "discovery",
        "discover",
        "sport-directory"
      ],
      "modules": [
        "sport_card",
        "sport_profile",
        "discovery_availability"
      ],
      "permissions": [
        "certification"
      ],
      "identities": [
        "club",
        "federacion",
        "competidor",
        "miembro"
      ],
      "deletion": {
        "mode": "holder",
        "controls": [],
        "reason": "sport"
      }
    },
    {
      "id": "cards",
      "mode": "holder",
      "target": "owner-sport-id",
      "existingActions": [
        "sport_id_levels",
        "holder_consent"
      ],
      "guides": [
        "students",
        "member-profile",
        "profile-public"
      ],
      "capabilities": [],
      "actions": [
        "sport_id_levels",
        "holder_consent"
      ],
      "gates": [
        "familyCard20249",
        "privateClubCardIdentification20248",
        "privateClubCardPhotoFlow20238",
        "privateClubCardFederationSeal20238",
        "privateClubCardEnrollmentReuse20236",
        "privateClubCards",
        "privateClubCardOnboarding",
        "privateClubCardOnboardingWithdrawals",
        "privateClubCardPhotoOnboarding20226",
        "privateClubCardPhotoChoicesWithdrawals20226",
        "privateClubCardWithdrawals",
        "privateClubCardLocalPortrait",
        "privateClubCardPersistentPortrait",
        "sportIdPrivatePortrait",
        "sportIdPrivatePortraitWithdrawals"
      ],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "competidor",
        "miembro",
        "familia"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "selected-guardian-case",
          "selected-sport-id-case"
        ],
        "reason": "revoke"
      }
    },
    {
      "id": "federation",
      "mode": "tenant",
      "target": "owner-organizations",
      "existingActions": [
        "federation_team"
      ],
      "guides": [
        "profile-federation",
        "profile-documents"
      ],
      "capabilities": [
        "club.licenses.manage",
        "club.licenses.read",
        "club.licenses.submit",
        "federation.calendar.publish",
        "federation.clubs.directory",
        "federation.clubs.manage",
        "federation.clubs.read",
        "federation.documents.publish",
        "federation.federates.read",
        "federation.licenses.approve",
        "federation.licenses.read",
        "federation.licenses.review",
        "federation.team.communications",
        "federation.team.finance",
        "federation.team.manage",
        "licenses.self.documents.manage",
        "licenses.self.read",
        "licenses.self.request",
        "manager.licenses.manage_delegated",
        "professional.licenses.read_authorized",
        "club.federations.manage"
      ],
      "actions": [
        "federation_team"
      ],
      "gates": [
        "federationDocumentShare20236",
        "federationCoordination",
        "federationAffiliations",
        "federationRenewals",
        "federationCompetitions",
        "federationFinanceOffers",
        "federationEventTransfer",
        "federationEventTransferWithdrawals",
        "federationEventLegacyScopedRead"
      ],
      "routes": [
        "federation-admin",
        "my-licenses"
      ],
      "modules": [
        "federation_admin",
        "federates",
        "licenses",
        "federation_team",
        "affiliated_clubs",
        "my_licenses",
        "account_licenses",
        "authorized_licenses"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "profesional",
        "competidor",
        "miembro",
        "familia",
        "marca",
        "media",
        "espectador"
      ],
      "deletion": {
        "mode": "deactivate",
        "controls": [
          "profile-status"
        ],
        "reason": "deactivate"
      }
    },
    {
      "id": "professional",
      "mode": "tenant",
      "target": "owner-professional-credentials",
      "existingActions": [
        "professional_credentials"
      ],
      "guides": [
        "profile-documents",
        "profile-public",
        "profile-events"
      ],
      "capabilities": [
        "professional.clients.manage",
        "professional.delegations.manage",
        "professional.finance.manage",
        "professional.finance.reports",
        "professional.opportunities.manage",
        "professional.profile.manage",
        "professional.represented.manage",
        "professional.schedule.manage",
        "professional.services.manage",
        "professional.sessions.manage",
        "professional.training.notes.manage"
      ],
      "actions": [],
      "gates": [],
      "routes": [],
      "modules": [
        "professional_operations",
        "professional_finance",
        "services",
        "schedule",
        "representation_requests"
      ],
      "permissions": [],
      "identities": [
        "profesional"
      ],
      "deletion": {
        "mode": "deactivate",
        "controls": [
          "profile-status"
        ],
        "reason": "deactivate"
      }
    },
    {
      "id": "brand",
      "mode": "tenant",
      "target": "owner-organizations",
      "existingActions": [
        "brand_team"
      ],
      "guides": [
        "profile-brand",
        "profile-showcase"
      ],
      "capabilities": [
        "brand.opportunities.publish",
        "brand.profile.corporate",
        "competitor.opportunities.receive",
        "brand.analytics.read"
      ],
      "actions": [
        "brand_team"
      ],
      "gates": [],
      "routes": [],
      "modules": [
        "brand_business",
        "brand_discovery",
        "brand_campaigns",
        "brand_collaborations",
        "brand_sponsorships",
        "brand_analytics",
        "brand_team",
        "brand_opportunities",
        "fight_opportunities"
      ],
      "permissions": [],
      "identities": [
        "marca",
        "competidor",
        "profesional"
      ],
      "deletion": {
        "mode": "deactivate",
        "controls": [
          "profile-status"
        ],
        "reason": "deactivate"
      }
    },
    {
      "id": "training",
      "mode": "tenant",
      "target": "owner-clubs",
      "existingActions": [],
      "guides": [
        "sessions",
        "groups",
        "catalog",
        "attendance",
        "tracking",
        "progress",
        "member-schedule",
        "training-timer-free"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [
        "classTimerRoutineNext",
        "customClasses20236"
      ],
      "routes": [
        "training",
        "sessions",
        "catalog",
        "groups",
        "attendance",
        "tracking",
        "progress"
      ],
      "modules": [
        "preparation"
      ],
      "permissions": [
        "discipline",
        "grade",
        "group",
        "graduation",
        "session",
        "attendance",
        "checkin",
        "tracking"
      ],
      "identities": [
        "club",
        "miembro",
        "familia",
        "competidor",
        "profesional",
        "espectador"
      ],
      "deletion": {
        "mode": "tenant",
        "controls": [],
        "reason": "tenant"
      }
    },
    {
      "id": "nutrition",
      "mode": "holder",
      "target": null,
      "existingActions": [],
      "guides": [
        "profile-public",
        "member-profile"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [
        "nutrition20236"
      ],
      "routes": [
        "nutrition"
      ],
      "modules": [
        "nutrition"
      ],
      "permissions": [],
      "identities": [
        "competidor",
        "miembro"
      ],
      "deletion": {
        "mode": "holder",
        "controls": [],
        "reason": "holder"
      }
    },
    {
      "id": "finance",
      "mode": "tenant",
      "target": "owner-finance",
      "existingActions": [],
      "guides": [
        "finance",
        "charge-create",
        "receipts",
        "payment-record",
        "payment-validate",
        "tariff-change",
        "finance-report",
        "automation-prepare",
        "reminders",
        "member-finance"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [
        "financeDocumentFlex",
        "annualCashBudget",
        "manualReconciliation",
        "manualFinanceProjection",
        "oneoffCollections",
        "counterSales",
        "terminalReconciliation",
        "brandFinance",
        "federationFinanceWorkspace"
      ],
      "routes": [
        "finance",
        "reminders"
      ],
      "modules": [
        "organization_finance"
      ],
      "permissions": [
        "tariff",
        "paymentAdmin",
        "feeGenerate",
        "reminders"
      ],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "miembro",
        "familia"
      ],
      "deletion": {
        "mode": "retain",
        "controls": [],
        "reason": "finance"
      }
    },
    {
      "id": "payments",
      "mode": "provider",
      "target": "owner-finance",
      "existingActions": [
        "stripe"
      ],
      "guides": [
        "service-activate",
        "member-finance",
        "profile-showcase",
        "profile-events",
        "finance"
      ],
      "capabilities": [],
      "actions": [
        "stripe"
      ],
      "gates": [
        "oneoffCardCheckout",
        "oneoffNative"
      ],
      "routes": [],
      "modules": [
        "payments"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "retain",
        "controls": [],
        "reason": "finance"
      }
    },
    {
      "id": "communications",
      "mode": "tenant",
      "target": "owner-support-entity",
      "existingActions": [],
      "guides": [
        "communications",
        "member-comms",
        "community",
        "member-community",
        "notifications",
        "member-notifications"
      ],
      "capabilities": [
        "contact.request"
      ],
      "actions": [],
      "gates": [
        "nativePush",
        "groupImages",
        "eventParticipantChat",
        "eventInformationGroups",
        "eventCommunicationsDemo"
      ],
      "routes": [
        "communications",
        "community",
        "conversations",
        "notifications"
      ],
      "modules": [
        "conversations",
        "communications",
        "notifications",
        "contacts"
      ],
      "permissions": [
        "communication"
      ],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "holder",
        "controls": [],
        "reason": "holder"
      }
    },
    {
      "id": "documents",
      "mode": "tenant",
      "target": "owner-clubs",
      "existingActions": [],
      "guides": [
        "documents",
        "archive",
        "material",
        "member-material",
        "profile-documents"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [],
      "routes": [
        "documents",
        "archive",
        "material"
      ],
      "modules": [
        "profile_archive",
        "documents"
      ],
      "permissions": [
        "document",
        "material",
        "materialManage"
      ],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "miembro",
        "familia"
      ],
      "deletion": {
        "mode": "tenant",
        "controls": [],
        "reason": "tenant"
      }
    },
    {
      "id": "assist",
      "mode": "integration",
      "target": "owner-help-learning",
      "existingActions": [],
      "guides": [
        "assist-data",
        "migrations-import"
      ],
      "capabilities": [],
      "actions": [
        "owner_assistant",
        "provider_wake"
      ],
      "gates": [
        "assistFinanceRecurrence20232",
        "assistChargeRead20232",
        "assistTeamEdit20232",
        "assistPrivateArchive20232",
        "assistEditorialDrafts20233",
        "sportsMigrationDemo"
      ],
      "routes": [
        "assist",
        "migrations"
      ],
      "modules": [
        "assist_management",
        "migration_preparation",
        "migration_guide"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "archive",
        "controls": [
          "agent-conversation-archive",
          "team-task-review",
          "team-transport-revoke"
        ],
        "reason": "assist"
      }
    },
    {
      "id": "privacy",
      "mode": "holder",
      "target": "owner-privacy",
      "existingActions": [
        "privacy_delete",
        "owner_personal_mfa"
      ],
      "guides": [
        "privacy",
        "member-profile",
        "account-login",
        "identity-choose"
      ],
      "capabilities": [
        "privacy.self",
        "support.self"
      ],
      "actions": [
        "privacy_delete",
        "owner_personal_mfa"
      ],
      "gates": [],
      "routes": [
        "support",
        "help",
        "install"
      ],
      "modules": [
        "privacy_support",
        "resources"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "delete-review",
        "controls": [
          "account-deletion-review"
        ],
        "reason": "delete-review"
      }
    },
    {
      "id": "platform",
      "mode": "read",
      "target": "owner-readiness",
      "existingActions": [],
      "guides": [
        "start",
        "account-create",
        "account-login",
        "identity-choose",
        "explore-landing",
        "install",
        "member-start",
        "member-install"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [],
      "routes": [
        "dashboard",
        "resources",
        "guides",
        "consulting",
        "platform-admin"
      ],
      "modules": [
        "overview",
        "explore",
        "managers"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "retain",
        "controls": [],
        "reason": "retain"
      }
    },
    {
      "id": "timer",
      "mode": "local",
      "target": null,
      "existingActions": [],
      "guides": [
        "training-timer-free"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [],
      "routes": [],
      "modules": [
        "training_timer"
      ],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca",
        "profesional",
        "competidor",
        "media",
        "miembro",
        "familia",
        "espectador"
      ],
      "deletion": {
        "mode": "local",
        "controls": [],
        "reason": "local"
      }
    },
    {
      "id": "owner-governance",
      "mode": "review",
      "target": "owner-contracts",
      "existingActions": [
        "club_plan",
        "bonus_templates",
        "punctual_request",
        "seller",
        "buyer",
        "hq_media"
      ],
      "guides": [
        "service-activate",
        "privacy",
        "identity-choose",
        "events-create",
        "profile-events",
        "assist-data"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca"
      ],
      "deletion": {
        "mode": "revoke",
        "controls": [
          "club-plan",
          "direct-plan"
        ],
        "reason": "revoke"
      }
    },
    {
      "id": "owner-qa",
      "mode": "review",
      "target": "owner-qa-review",
      "existingActions": [],
      "guides": [
        "privacy",
        "assist-data"
      ],
      "capabilities": [],
      "actions": [],
      "gates": [],
      "routes": [],
      "modules": [],
      "permissions": [],
      "identities": [
        "club",
        "federacion",
        "marca"
      ],
      "deletion": {
        "mode": "retain",
        "controls": [],
        "reason": "qa"
      }
    }
  ],
  "identities": [
    {
      "id": "club",
      "kind": "club",
      "roles": [
        "direccion",
        "coordinacion",
        "secretaria",
        "economia",
        "comunicacion",
        "monitor"
      ],
      "routes": [
        "dashboard",
        "workspace",
        "members",
        "enrollments",
        "catalog",
        "groups",
        "sessions",
        "attendance",
        "progress",
        "tracking",
        "finance",
        "reminders",
        "communications",
        "community",
        "events",
        "material",
        "documents",
        "archive",
        "notifications",
        "users",
        "scopes",
        "settings",
        "help",
        "install",
        "profile",
        "discover",
        "conversations",
        "social",
        "kombax-events",
        "my-events",
        "showcase",
        "my-showcase",
        "federation-admin",
        "plans-services",
        "assist",
        "personal-profile",
        "resources",
        "guides",
        "consulting",
        "training",
        "migrations",
        "support"
      ],
      "modules": [],
      "guides": [
        "team",
        "settings",
        "students",
        "events",
        "finance",
        "service-activate"
      ],
      "capabilityProvenance": "club-role-server",
      "baseCapabilities": []
    },
    {
      "id": "miembro",
      "kind": "member",
      "roles": [
        "alumno"
      ],
      "routes": [
        "dashboard",
        "workspace",
        "groups",
        "finance",
        "communications",
        "community",
        "events",
        "material",
        "notifications",
        "requests",
        "help",
        "install",
        "profile",
        "nutrition",
        "discover",
        "conversations",
        "social",
        "kombax-events",
        "showcase",
        "my-licenses"
      ],
      "modules": [],
      "guides": [
        "member-start",
        "member-schedule",
        "member-finance",
        "member-profile",
        "member-events",
        "member-requests"
      ],
      "capabilityProvenance": "verified-membership-or-guardian-server",
      "baseCapabilities": []
    },
    {
      "id": "familia",
      "kind": "family",
      "roles": [
        "familia"
      ],
      "routes": [
        "dashboard",
        "workspace",
        "groups",
        "finance",
        "communications",
        "community",
        "events",
        "material",
        "notifications",
        "requests",
        "help",
        "install",
        "profile",
        "discover",
        "conversations",
        "social",
        "kombax-events",
        "showcase"
      ],
      "modules": [],
      "guides": [
        "member-start",
        "member-profile",
        "member-finance",
        "member-events",
        "enrollments"
      ],
      "capabilityProvenance": "verified-membership-or-guardian-server",
      "baseCapabilities": []
    },
    {
      "id": "competidor",
      "kind": "profile",
      "roles": [],
      "routes": [],
      "modules": [
        "conversations",
        "nutrition",
        "sport_card",
        "social",
        "events",
        "discovery_availability",
        "my_licenses",
        "preparation",
        "fight_opportunities",
        "brand_opportunities",
        "seller_center",
        "training_timer",
        "sport_profile",
        "fight_cards",
        "representation_requests",
        "profile_team",
        "public_profile",
        "privacy_support"
      ],
      "guides": [
        "profile-public",
        "profile-events",
        "training-timer-free",
        "profile-showcase"
      ],
      "capabilityProvenance": "profile-base-specialty-entitlement-and-owner-server",
      "baseCapabilities": [
        {
          "id": "events.public.read",
          "verified": false
        },
        {
          "id": "licenses.self.documents.manage",
          "verified": false
        },
        {
          "id": "licenses.self.read",
          "verified": false
        },
        {
          "id": "licenses.self.request",
          "verified": false
        },
        {
          "id": "privacy.self",
          "verified": false
        },
        {
          "id": "profile.self.read",
          "verified": false
        },
        {
          "id": "showcase.read",
          "verified": false
        },
        {
          "id": "support.self",
          "verified": false
        }
      ]
    },
    {
      "id": "profesional",
      "kind": "profile",
      "roles": [],
      "routes": [],
      "modules": [
        "conversations",
        "showcase",
        "seller_center",
        "operational_planning",
        "organizer_events",
        "social",
        "events",
        "discovery_availability",
        "my_licenses",
        "brand_opportunities",
        "authorized_licenses",
        "payments",
        "professional_operations",
        "professional_finance",
        "schedule",
        "services",
        "representation_requests",
        "profile_team",
        "public_profile",
        "privacy_support"
      ],
      "guides": [
        "profile-documents",
        "profile-public",
        "profile-events",
        "profile-showcase"
      ],
      "capabilityProvenance": "profile-base-specialty-entitlement-and-owner-server",
      "baseCapabilities": [
        {
          "id": "events.public.read",
          "verified": false
        },
        {
          "id": "privacy.self",
          "verified": false
        },
        {
          "id": "professional.credentials.manage",
          "verified": false
        },
        {
          "id": "professional.finance.manage",
          "verified": true
        },
        {
          "id": "professional.finance.reports",
          "verified": true
        },
        {
          "id": "professional.profile.manage",
          "verified": false
        },
        {
          "id": "profile.self.read",
          "verified": false
        },
        {
          "id": "showcase.read",
          "verified": false
        },
        {
          "id": "social.publish",
          "verified": true
        },
        {
          "id": "social.read",
          "verified": false
        },
        {
          "id": "support.self",
          "verified": false
        }
      ],
      "specialtyCapabilities": [
        {
          "specialty": "arbitro_juez",
          "id": "events.official.assignments.read",
          "accreditationRequired": true
        },
        {
          "specialty": "arbitro_juez",
          "id": "events.official.results.submit",
          "accreditationRequired": true
        },
        {
          "specialty": "arbitro_juez",
          "id": "professional.credentials.official",
          "accreditationRequired": true
        },
        {
          "specialty": "arbitro_juez",
          "id": "professional.schedule.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "entrenador",
          "id": "professional.clients.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "entrenador",
          "id": "professional.licenses.read_authorized",
          "accreditationRequired": false
        },
        {
          "specialty": "entrenador",
          "id": "professional.schedule.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "entrenador",
          "id": "professional.services.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "entrenador",
          "id": "professional.sessions.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "entrenador",
          "id": "professional.training.notes.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "medico_sanitario",
          "id": "events.medical.assignments.read",
          "accreditationRequired": true
        },
        {
          "specialty": "medico_sanitario",
          "id": "professional.credentials.medical",
          "accreditationRequired": true
        },
        {
          "specialty": "medico_sanitario",
          "id": "professional.schedule.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "medico_sanitario",
          "id": "professional.services.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "promotor_organizador",
          "id": "events.public.fights.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "promotor_organizador",
          "id": "events.public.organize",
          "accreditationRequired": false
        },
        {
          "specialty": "promotor_organizador",
          "id": "events.public.partners.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "promotor_organizador",
          "id": "professional.schedule.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "promotor_organizador",
          "id": "professional.services.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "psicologo_deportivo",
          "id": "professional.schedule.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "psicologo_deportivo",
          "id": "professional.services.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "psicoterapeuta",
          "id": "professional.schedule.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "psicoterapeuta",
          "id": "professional.services.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "representante_manager",
          "id": "manager.licenses.manage_delegated",
          "accreditationRequired": false
        },
        {
          "specialty": "representante_manager",
          "id": "professional.delegations.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "representante_manager",
          "id": "professional.licenses.read_authorized",
          "accreditationRequired": false
        },
        {
          "specialty": "representante_manager",
          "id": "professional.opportunities.manage",
          "accreditationRequired": false
        },
        {
          "specialty": "representante_manager",
          "id": "professional.represented.manage",
          "accreditationRequired": false
        }
      ]
    },
    {
      "id": "media",
      "kind": "profile",
      "roles": [],
      "routes": [],
      "modules": [
        "seller_center",
        "content_center",
        "social",
        "showcase",
        "events",
        "profile_team",
        "conversations",
        "saved",
        "public_profile",
        "privacy_support",
        "account_licenses"
      ],
      "guides": [
        "profile-public",
        "social-publish",
        "profile-showcase"
      ],
      "capabilityProvenance": "profile-dynamic-no-base-catalog-row",
      "baseCapabilities": []
    },
    {
      "id": "espectador",
      "kind": "profile",
      "roles": [],
      "routes": [],
      "modules": [
        "saved",
        "event_interests",
        "notifications",
        "social",
        "events",
        "showcase",
        "privacy_support",
        "account_licenses",
        "public_profile"
      ],
      "guides": [
        "social-explore",
        "showcase-explore",
        "events-explore",
        "training-timer-free"
      ],
      "capabilityProvenance": "profile-base-specialty-entitlement-and-owner-server",
      "baseCapabilities": [
        {
          "id": "events.public.engage",
          "verified": false
        },
        {
          "id": "events.public.read",
          "verified": false
        },
        {
          "id": "privacy.self",
          "verified": false
        },
        {
          "id": "profile.self.read",
          "verified": false
        },
        {
          "id": "showcase.read",
          "verified": false
        },
        {
          "id": "social.read",
          "verified": false
        },
        {
          "id": "support.self",
          "verified": false
        }
      ]
    },
    {
      "id": "federacion",
      "kind": "profile",
      "roles": [],
      "routes": [],
      "modules": [
        "conversations",
        "profile_archive",
        "showcase",
        "seller_center",
        "organization_finance",
        "operational_planning",
        "social",
        "events",
        "plans_services",
        "assist_management",
        "federation_admin",
        "federates",
        "licenses",
        "affiliated_clubs",
        "federation_team",
        "migration_guide",
        "payments",
        "documents",
        "communications",
        "profile_team",
        "migration_preparation",
        "public_profile",
        "privacy_support",
        "account_licenses",
        "organizer_events"
      ],
      "guides": [
        "profile-federation",
        "profile-events",
        "profile-showcase",
        "service-activate"
      ],
      "capabilityProvenance": "profile-base-specialty-entitlement-and-owner-server",
      "baseCapabilities": [
        {
          "id": "events.public.read",
          "verified": false
        },
        {
          "id": "federation.clubs.manage",
          "verified": true
        },
        {
          "id": "federation.clubs.read",
          "verified": true
        },
        {
          "id": "federation.federates.read",
          "verified": true
        },
        {
          "id": "federation.licenses.approve",
          "verified": true
        },
        {
          "id": "federation.licenses.read",
          "verified": true
        },
        {
          "id": "federation.licenses.review",
          "verified": true
        },
        {
          "id": "federation.team.manage",
          "verified": true
        },
        {
          "id": "privacy.self",
          "verified": false
        },
        {
          "id": "profile.self.read",
          "verified": false
        },
        {
          "id": "showcase.read",
          "verified": false
        },
        {
          "id": "support.self",
          "verified": false
        }
      ]
    },
    {
      "id": "marca",
      "kind": "profile",
      "roles": [],
      "routes": [],
      "modules": [
        "conversations",
        "profile_archive",
        "seller_center",
        "organization_finance",
        "operational_planning",
        "social",
        "showcase",
        "events",
        "plans_services",
        "assist_management",
        "migration_guide",
        "brand_business",
        "brand_discovery",
        "brand_campaigns",
        "brand_collaborations",
        "brand_sponsorships",
        "brand_analytics",
        "brand_team",
        "brand_catalog",
        "brand_orders",
        "payments",
        "profile_team",
        "migration_preparation",
        "public_profile",
        "privacy_support",
        "account_licenses",
        "organizer_events"
      ],
      "guides": [
        "profile-brand",
        "profile-showcase",
        "profile-events",
        "service-activate"
      ],
      "capabilityProvenance": "profile-base-specialty-entitlement-and-owner-server",
      "baseCapabilities": [
        {
          "id": "events.public.read",
          "verified": false
        },
        {
          "id": "privacy.self",
          "verified": false
        },
        {
          "id": "profile.self.read",
          "verified": false
        },
        {
          "id": "showcase.read",
          "verified": false
        },
        {
          "id": "support.self",
          "verified": false
        }
      ]
    }
  ],
  "ownerSections": {
    "owner-summary": "platform",
    "owner-alerts": "owner-qa",
    "owner-pilot": "commercial",
    "owner-pilot-requests": "commercial",
    "owner-clubs": "membership",
    "owner-organizations": "owner-governance",
    "owner-identities": "social-profile",
    "owner-accounts": "privacy",
    "owner-verifications": "verification",
    "owner-professional-credentials": "professional",
    "owner-sport-id": "cards",
    "owner-club-card-guardians": "cards",
    "owner-market-verifications": "seller-buyer",
    "owner-capabilities": "owner-governance",
    "owner-plan-bonuses": "commercial",
    "owner-commercial": "commercial",
    "owner-event-publication": "public-events",
    "owner-showcase": "showcase",
    "owner-finance": "finance",
    "owner-plan-requests": "commercial",
    "owner-analytics": "platform",
    "owner-ai-economy": "assist",
    "owner-help-learning": "assist",
    "owner-agents": "owner-governance",
    "owner-operations": "owner-governance",
    "owner-contracts": "owner-governance",
    "owner-team": "moderation",
    "owner-support-entity": "privacy",
    "owner-reports": "moderation",
    "owner-privacy": "privacy",
    "owner-readiness": "platform",
    "owner-audit": "platform",
    "owner-technical": "platform",
    "owner-event-compliance": "event-operations",
    "owner-qa-review": "owner-qa",
    "owner-work-center": "owner-qa"
  },
  "actionModes": {
    "club_public_team": "review",
    "club_event_media": "review",
    "event_promotions": "review",
    "hq_media": "review",
    "hq_transport": "integration",
    "legacy_moderator": "evidence",
    "verifier": "evidence",
    "club_plan": "review",
    "punctual_request": "review",
    "seller": "evidence",
    "buyer": "evidence",
    "ticketing_access": "review",
    "profile_verify": "evidence",
    "professional_credentials": "evidence",
    "sport_id_levels": "evidence",
    "sports_age": "evidence",
    "sports_document_age": "evidence",
    "privacy_delete": "evidence",
    "public_content_moderation": "evidence",
    "owner_personal_mfa": "holder",
    "owner_assistant": "integration",
    "bonus_templates": "review",
    "private_events": "tenant",
    "mesa": "gate",
    "sport_record": "holder",
    "sport_public": "holder",
    "holder_consent": "holder",
    "federation_team": "tenant",
    "event_staff": "tenant",
    "brand_team": "tenant",
    "club_family_member": "tenant",
    "stripe": "provider",
    "provider_wake": "provider"
  },
  "controls": [
    {
      "id": "club-plan",
      "mode": "review",
      "domain": "commercial",
      "target": "owner-clubs",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "app_kx_owner_club_benefit_v1"
      ],
      "contract": "supabase/deploy/core_2027_owner_club_administration_REVIEW.sql",
      "contractSymbol": "app_kx_owner_club_benefit_v1"
    },
    {
      "id": "direct-plan",
      "mode": "review",
      "domain": "commercial",
      "target": "owner-contracts",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "app_kx_owner_direct_benefit_mutate_review"
      ],
      "contract": "supabase/deploy/core_2027_owner_direct_profile_benefit_REVIEW.sql",
      "contractSymbol": "app_kx_owner_direct_benefit_mutate_review"
    },
    {
      "id": "bonus-template",
      "mode": "review",
      "domain": "commercial",
      "target": "owner-plan-bonuses",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "app_kx_owner_plan_bonus_apply_v1"
      ],
      "contract": "supabase/deploy/core_2027_owner_plan_bonus_templates_REVIEW.sql",
      "contractSymbol": "app_kx_owner_plan_bonus_apply_v1"
    },
    {
      "id": "ticketing-and-seller",
      "mode": "review",
      "domain": "event-ticketing",
      "target": "owner-contracts",
      "anchor": [
        "web/js/ui/owner-contracts-dossier.js",
        "mountOwnerCommercialOperations"
      ],
      "contract": "supabase/deploy/core_2027_owner_commercial_operations_REVIEW.sql",
      "contractSymbol": "app_kx_owner_commercial_operations_decide_review"
    },
    {
      "id": "seller-evidence",
      "mode": "evidence",
      "domain": "seller-buyer",
      "target": "owner-market-verifications",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "openMarketplaceSellerReview"
      ],
      "contract": "supabase/migration_archive/R306_no_ejecutar/20260911124000_kombax_r627_showcase_marketplace_owner.sql",
      "contractSymbol": "app_kombax_marketplace_owner_seller_review_r627"
    },
    {
      "id": "publication-evidence",
      "mode": "evidence",
      "domain": "public-events",
      "target": "owner-event-publication",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "owner-event-publication-open"
      ],
      "contract": "supabase/deploy/core_2027_federated_publication_20212_REVIEW.sql",
      "contractSymbol": "app_kx_event_publication_v1"
    },
    {
      "id": "event-compliance",
      "mode": "read",
      "domain": "event-operations",
      "target": "owner-event-compliance",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "data-owner-event-compliance"
      ],
      "contract": "supabase/deploy/core_2027_event_compliance_diagnostic_REVIEW.sql",
      "contractSymbol": "kx_owner_event_compliance_list_v1"
    },
    {
      "id": "promotion-exact",
      "mode": "review",
      "domain": "event-promotion",
      "target": "owner-verifications",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "owner-promotions-p0-open"
      ],
      "contract": "supabase/deploy/core_2027_event_promotions_entitlement_owner_REVIEW.sql",
      "contractSymbol": "app_kx_event_promotions_owner_decide_v1"
    },
    {
      "id": "club-event-media",
      "mode": "review",
      "domain": "event-media",
      "target": "owner-clubs",
      "anchor": [
        "web/js/ui/owner-media-credentials.js",
        "mountClubEventMediaOwnerNext"
      ],
      "contract": "docs/review/club-event-media-next_REVIEW.sql",
      "contractSymbol": "kx_club_event_media_policy_next"
    },
    {
      "id": "account-index",
      "mode": "read",
      "domain": "privacy",
      "target": "owner-accounts",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "app_kx_owner_account_index_review"
      ],
      "contract": "supabase/deploy/core_2027_owner_account_lookup_minimization_REVIEW.sql",
      "contractSymbol": "app_kx_owner_account_index_review"
    },
    {
      "id": "platform-finance",
      "mode": "read",
      "domain": "finance",
      "target": "owner-finance",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "app_kx_owner_platform_finance_read_review"
      ],
      "contract": "supabase/deploy/core_2027_owner_platform_finance_REVIEW.sql",
      "contractSymbol": "app_kx_owner_platform_finance_read_review"
    },
    {
      "id": "qa-review",
      "mode": "review",
      "domain": "owner-qa",
      "target": "owner-qa-review",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "data-owner-qa-review"
      ],
      "contract": "supabase/deploy/core_2027_owner_qa_review_REVIEW.sql",
      "contractSymbol": "kx_owner_qa_review_save_v1"
    },
    {
      "id": "hq-moderation",
      "mode": "review",
      "domain": "moderation",
      "target": "owner-team",
      "anchor": [
        "web/js/modules/owner-hq-moderation.js",
        "kx_hq_media_grant_v2"
      ],
      "contract": "supabase/deploy/core_2027_hq_passwordless_access_REVIEW.sql",
      "contractSymbol": "kx_hq_media_grant_v2"
    },
    {
      "id": "moderation-content",
      "mode": "evidence",
      "domain": "moderation",
      "target": "owner-operations",
      "anchor": [
        "web/js/modules/owner-content-moderation.js",
        "renderOwnerContentModeration"
      ],
      "contract": "supabase/deploy/core_2027_owner_privacy_controls_REVIEW.sql",
      "contractSymbol": "app_kombax_content_action_r118"
    },
    {
      "id": "owner-mfa",
      "mode": "holder",
      "domain": "privacy",
      "target": "security-console",
      "anchor": [
        "web/js/ui/owner-personal-mfa.js",
        "/auth/v1/factors"
      ],
      "contract": "web/js/ui/owner-personal-mfa.js",
      "contractSymbol": "/auth/v1/factors"
    },
    {
      "id": "general-feature-bonuses",
      "mode": "integration",
      "domain": "commercial",
      "target": null,
      "anchor": null,
      "contract": null,
      "contractSymbol": null
    },
    {
      "id": "exact-event-quota-bonus",
      "mode": "review",
      "domain": "public-events",
      "target": "owner-contracts",
      "anchor": [
        "web/js/ui/owner-selected-event-controls.js",
        "mountEventCourtesy"
      ],
      "contract": "supabase/deploy/core_2027_event_publication_courtesy_REVIEW.sql",
      "contractSymbol": "kx_event_publication_courtesy_owner_v1"
    },
    {
      "id": "catalog-courtesy-25",
      "mode": "review",
      "domain": "showcase",
      "target": "owner-contracts",
      "anchor": [
        "web/js/ui/owner-commercial-operations.js",
        "eligibleProvider(row)"
      ],
      "contract": "supabase/deploy/core_2027_owner_catalog_courtesy_REVIEW.sql",
      "contractSymbol": "app_kx_owner_catalog_courtesy_decide_review"
    },
    {
      "id": "general-timed-ticketing-grant",
      "mode": "review",
      "domain": "event-ticketing",
      "target": "owner-contracts",
      "anchor": [
        "web/js/ui/owner-selected-event-controls.js",
        "mountOwnerTicketCourtesy"
      ],
      "contract": "supabase/deploy/core_2027_owner_ticket_courtesy_REVIEW.sql",
      "contractSymbol": "app_kx_owner_ticket_courtesy_decide_review"
    },
    {
      "id": "global-role-override",
      "mode": "integration",
      "domain": "owner-governance",
      "target": null,
      "anchor": null,
      "contract": null,
      "contractSymbol": null
    },
    {
      "id": "agent-invites",
      "mode": "integration",
      "domain": "assist",
      "target": null,
      "anchor": null,
      "contract": null,
      "contractSymbol": null
    },
    {
      "id": "owner-support-minimized-projection",
      "mode": "integration",
      "domain": "privacy",
      "target": null,
      "anchor": null,
      "contract": null,
      "contractSymbol": null
    },
    {
      "id": "settled-revenue-ledger",
      "mode": "integration",
      "domain": "finance",
      "target": null,
      "anchor": null,
      "contract": null,
      "contractSymbol": null
    },
    {
      "id": "work-center",
      "mode": "read",
      "domain": "owner-qa",
      "target": "owner-work-center",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "mountOwnerWorkCenter"
      ],
      "contract": "supabase/deploy/core_2027_owner_work_center_REVIEW.sql",
      "contractSymbol": "kx_owner_work_center_v1"
    },
    {
      "id": "selected-guardian-case",
      "mode": "review",
      "domain": "cards",
      "target": "owner-clubs",
      "anchor": [
        "web/js/ui/owner-media-credentials.js",
        "row.state==='pending'?['reject']"
      ],
      "contract": "supabase/deploy/core_2027_owner_media_credentials_REVIEW.sql",
      "contractSymbol": "app_kx_owner_media_credentials_decide_review"
    },
    {
      "id": "selected-sport-id-case",
      "mode": "review",
      "domain": "cards",
      "target": "owner-accounts",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "onCredentials:(row,current)"
      ],
      "contract": "supabase/deploy/core_2027_owner_media_credentials_REVIEW.sql",
      "contractSymbol": "app_kx_owner_media_credentials_decide_review"
    },
    {
      "id": "selected-age-evidence",
      "mode": "evidence",
      "domain": "sport-record",
      "target": "owner-accounts",
      "anchor": [
        "web/js/ui/owner-media-credentials.js",
        "mountMemberSportAgeOwner"
      ],
      "contract": "supabase/deploy/core_2027_owner_media_credentials_REVIEW.sql",
      "contractSymbol": "app_kx_owner_media_credentials_read_review"
    },
    {
      "id": "platform-reports",
      "mode": "read",
      "domain": "platform",
      "target": "owner-analytics",
      "anchor": [
        "web/js/ui/owner-work-center.js",
        "'owner-analytics','openMarketing'"
      ],
      "contract": "supabase/migration_archive/R306_no_ejecutar/20261016175613_owner_knowledge_reports_r278.sql",
      "contractSymbol": "app_kombax_owner_insights_r278"
    },
    {
      "id": "expired-courtesy-reconcile",
      "mode": "review",
      "domain": "showcase",
      "target": "owner-contracts",
      "anchor": [
        "web/js/ui/owner-catalog-courtesy.js",
        "pending_reconciliation"
      ],
      "contract": "supabase/deploy/core_2027_owner_catalog_courtesy_REVIEW.sql",
      "contractSymbol": "app_kx_owner_catalog_courtesy_decide_review"
    },
    {
      "id": "team-task-review",
      "mode": "review",
      "domain": "assist",
      "target": "owner-team",
      "anchor": [
        "web/js/modules/owner-agent-approvals.js",
        "kx_owner_team_mutate_review"
      ],
      "contract": "supabase/deploy/core_2027_owner_team_controls_REVIEW.sql",
      "contractSymbol": "kx_owner_team_mutate_review"
    },
    {
      "id": "team-transport-revoke",
      "mode": "review",
      "domain": "assist",
      "target": "owner-team",
      "anchor": [
        "web/js/modules/owner-agent-approvals.js",
        "data-team-grants"
      ],
      "contract": "supabase/deploy/core_2027_owner_team_controls_REVIEW.sql",
      "contractSymbol": "kx_hq_owner_grants_r306"
    },
    {
      "id": "privacy-account-request-review",
      "mode": "review",
      "domain": "privacy",
      "target": "owner-privacy",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "data-owner-privacy-review"
      ],
      "contract": "supabase/deploy/core_2027_owner_privacy_controls_REVIEW.sql",
      "contractSymbol": "kx_owner_privacy_read_review"
    }
  ],
  "legacyNavigationExtensions": [
    "profile_team",
    "identity_profile",
    "resources",
    "explore"
  ],
  "runtimeCapabilities": [
    {
      "id": "nutrition.competitor.own.eligible",
      "domain": "nutrition",
      "source": [
        "web/js/modules/managed-profile-hub.js",
        "NUTRITION_OWN_CAP"
      ]
    },
    {
      "id": "profile.archive.owner_manage",
      "domain": "documents",
      "source": [
        "web/js/modules/managed-profile-hub.js",
        "profile.archive.owner_manage"
      ]
    }
  ],
  "authorityNotes": "Registration is informational, not an entitlement. Review actions retain source authorization, evidence, exact scope and deployment gates; no action is executable directly from the registry.",
  "navigationAliases": {
    "discovery": "discover",
    "sport-directory": "discover"
  },
  "ownerOnlyRoutes": [
    "platform-admin"
  ],
  "sharedConditionalModules": [
    "identity_admin",
    "activation_checklist",
    "calendar",
    "identity_profile",
    "contacts",
    "resources",
    "overview",
    "explore",
    "managers"
  ],
  "sourceAnchors": [
    [
      "web/js/core/workspace-access.js",
      "workspaceContextKind"
    ],
    [
      "web/js/core/club-workspaces.js",
      "availableClubSpaces"
    ],
    [
      "web/js/app.js",
      "function navFor("
    ],
    [
      "web/js/modules/managed-profile-hub.js",
      "function requiredIdentityModules("
    ],
    [
      "web/js/core/capability-resolver.js",
      "app_kombax_profile_capabilities_v196"
    ],
    [
      "web/js/core/identity-services.js",
      "identityServiceSubjects"
    ],
    [
      "web/js/core/usage-help-knowledge.js",
      "resolveUsageHelpContext"
    ],
    [
      "web/js/modules/managed-profile-hub.js",
      "Espectador no dispone de álbum ni publica en el feed Social"
    ]
  ],
  "deletionControls": [
    {
      "id": "account-deletion-review",
      "target": "owner-privacy",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "data-owner-privacy-review"
      ],
      "contract": "supabase/deploy/core_2027_owner_privacy_controls_REVIEW.sql",
      "contractSymbol": "kx_owner_privacy_read_review"
    },
    {
      "id": "club-status",
      "target": "owner-support-entity",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "repos.platformAdmin.entityStatus"
      ],
      "contract": "supabase/migration_archive/R306_no_ejecutar/114_kombax_global_admin_moderation_20069.sql",
      "contractSymbol": "kombax.admin.entity.status.set"
    },
    {
      "id": "profile-status",
      "target": "owner-support-entity",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "kx-admin-entity-moderation"
      ],
      "contract": "supabase/migration_archive/R306_no_ejecutar/114_kombax_global_admin_moderation_20069.sql",
      "contractSymbol": "kombax.admin.entity.moderation.set"
    },
    {
      "id": "report-resolution",
      "target": "owner-reports",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "function openReport(item,onDone)"
      ],
      "contract": "supabase/migration_archive/R306_no_ejecutar/239_kombax_social_mutation_visibility_r47.sql",
      "contractSymbol": "app_kombax_social_mutate_v123"
    },
    {
      "id": "agent-conversation-archive",
      "target": "owner-agents",
      "anchor": [
        "web/js/modules/platform-admin.js",
        "data-owner-conversation-archive"
      ],
      "contract": "supabase/migration_archive/R306_no_ejecutar/295_kombax_owner_conversations_r107.sql",
      "contractSymbol": "app_kombax_owner_agent_conversation_mutate_r107"
    }
  ]
});
