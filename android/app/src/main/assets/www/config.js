window.UW_CONFIG = {
  appName: 'KOMBAX',
  clubSlug: 'urban-warriors',
  primaryClubId: '11111111-1111-4111-8111-111111111111',
  locale: 'es-ES',
  currency: 'EUR',
  timezone: 'Europe/Madrid',
  integrations: { instagram: { enabled: true } }, // Supabase configured; Meta callbacks registered. Real OAuth validation pending.
  supabase: {
    enabled: true,
    url: 'https://poggsobhtutbuagjiydc.supabase.co',
    anonKey: 'sb_publishable_wLRr_1E8WmJcOW_gd-VH4g_KquHKiL3'
  },
  release: {
    revision: 'R307',
    interclubPreview20249: false,
    backendCapabilities: { clubEventMediaNext: false, arenaRealtime: false, arenaAwards20255: false, arenaPrivatePortraitNext: false, arenaPrivatePortraitWithdrawalsNext: false, classTimerRoutineNext: false, federationPortraitManage20250: false, federationPortraitWithdrawals20250: false, federationSportPortrait20250: false, eventFightDesk: false, eventFightDeskHistory20250: false, eventFightDeskRing20250: false, federationCompetitionScope20250: false, federationAwards20250: false, interclubPrivate20249: false, interclubCamera20249: false, familyCard20249: false, privateClubCardIdentification20248: false, nativeSportEnrollment20247: false, sportRecordClubValidation20247: false, eventFederationCredentialManual20239: false, eventFederationCredential20239: false, federationBoutValidation20239: false, memberSportRecordHolder20238: false, privateClubCardPhotoFlow20238: false, privateClubCardFederationSeal20238: false, memberSportPortraitWithdrawals20241: false, memberSportPortrait20241: false, memberSportPublicExtras20241: false, memberSportRecord20237: false, memberSportAgeEvidence20237: false, memberSportDocumentAge20237: false, memberSportPublication20237: false, enrollmentPending20236: false, federationDocumentShare20236: false, sportRecordScope20236: false, customClasses20236: false, nutrition20236: false, privateClubCardEnrollmentReuse20236: false, eventPromotions2027: false, eventGiveawayLifecyclePreview: false, eventSponsorWorkspace2027: false, eventPromotionsP0: false, financeDocumentFlex: false, assistFinanceRecurrence20232: false, assistChargeRead20232: false, assistTeamEdit20232: false, assistPrivateArchive20232: false, assistEditorialDrafts20233: false, clubFighterPortrait20241: false, directoryWebPortrait: false, directoryWebPortraitWithdrawals: false, clubFighterDelegation20220: false, clubFighterDelegationWithdrawals20220: false, federationDirectoryDelegation20234: false, federationDirectoryDelegationWithdrawals20234: false, privateClubCards: false, privateClubCardOnboarding: false, privateClubCardOnboardingWithdrawals: false, privateClubCardPhotoOnboarding20226: false, privateClubCardPhotoChoicesWithdrawals20226: false, privateClubCardWithdrawals: false, privateClubCardLocalPortrait: false, privateClubCardPersistentPortrait: false, sportIdPrivatePortrait: false, sportIdPrivatePortraitWithdrawals: false, nativePush: true, studentInvites: true, terminalReconciliation: true, counterSales: true, annualCashBudget: false, manualReconciliation: false, manualFinanceProjection: false, oneoffCollections: false, oneoffCardCheckout: false, oneoffNative: false, federationCoordination: false, federationAffiliations: false, federationRenewals: false, federationCompetitions: false, federationFinanceOffers: false, federationEventTransfer: false, federationEventTransferWithdrawals: false, federationEventLegacyScopedRead: false, eventModel20211: false, eventFederationCoordination: false, eventLicenseConsentWithdrawals: false, eventFederationPublication: false, eventFederationPublicationWithdrawals: false, eventClubRegistration: false, eventClubRegistrationWithdrawals: false, eventCompetitionReport20212: false, eventSportCamera20212: false, eventTicketCamera20212: false, credentialCamera20233: false, eventCommunicationsDemo: false, sportsMigrationDemo: false, eventMatchmaking: false, eventSportControl: false, eventSportControlWithdrawals: false, socialClubFeed: false, brandShowcaseProvider: false, brandFinance: false, federationFinanceWorkspace: false, groupImages: false, eventParticipantChat: false, eventInformationGroups: false, eventStaff20235: false, eventOps20235: false, clubEventCover20235: false, eventProfessionalParticipation20235: false, eventWorkspaceActivation20233: false, publicSocialExplorer: false, publicEventsExplorer: false, showcaseExactDetail: false },
    version: '2.0.0-rc.13-r307-federated-review-20261225',
    build: 20256,
    backendVersion: '1.6.0',
    schemaEpoch: 160,
    mutationEndpoint: 'app_mutate_v160',
    contractEndpoint: 'app_runtime_contract_v160',
    probeEndpoint: 'app_write_channel_probe_v160',
    diagnosticEndpoint: 'app_diagnostico_final_v166',
    requiredOperations: [
      'perfil_deportivo.guardar','perfil_deportivo.foto','perfil_deportivo.moderar','comunidad.like',
      'evento.guardar','evento.estado','evento.participante.externo','evento.inscripcion.solicitar',
      'evento.inscripcion.estado','evento.inscripcion.baja','evento.combate.guardar','evento.combate.eliminar',
      'notificacion.revisar','club_publico.guardar','comunidad.denunciar',
      'comunidad.bloquear','comunidad.denuncia.estado','comunidad_general.moderar_acceso'
    ],
    webUrl: 'https://kombax.es'
  },
  features: {
    kombaxGateway: true,
    directProfiles: true,
    kombaxSocial: true,
    kombaxShowcase: true,
    kombaxEvents: true,
    demoDirectory: false,
    showcaseDemo: false,
    localExamples: false
  },
  brand: {
    name: 'Urban Warriors',
    slogan: 'Bring the Pain',
    logo: './assets/urban-warriors-logo.png'
  }
};
// historical-release-marker: version: '2.0.0-rc.13-r81-tap-to-pay' · r81-tap-to-pay build: 20134

// historical-release-marker: version: '2.0.0-rc.13-r108-finance-guide-poster' · build: 20161
