import {getLocale} from './index.js';
const keys=['eyebrow','title','subtitle','overview','identities','business','intelligence','operations','overviewDesc','identitiesDesc','businessDesc','intelligenceDesc','operationsDesc','hqTitle','hqDesc','hqOpen','privateNote','unknown','quick','agentTitle','agentDesc','ownerLogin','loginDesc','hqLogin','passwordShow','passwordHide','brief','detailed','reportTitle','reportNote'];
const data={
 es:['DIRECCIÓN EJECUTIVA · PRIVADO','Kombax Owner','Una consola para decidir, verificar y hacer seguimiento de la plataforma.','Resumen','Identidades','Negocio','Inteligencia','Operaciones','Indicadores, alertas y piloto','Clubes, perfiles, credenciales y carnets','Showcase, servicios y eventos','Informes, IA y conocimiento','Seguridad, soporte y auditoría','Kombax HQ','Canal de Dot, Muse y Codex. Acceso separado de Owner.','Abrir HQ privado','Cada agente necesita su propio acceso autorizado.','No disponible','Accesos del área','Asistentes internos Owner','Herramientas de consulta y preparación del Owner, distintas del equipo externo de coordinación.','Acceso Owner','Usa tu cuenta de administración autorizada. El acceso a HQ es independiente.','Ir a Kombax HQ','Mostrar contraseña','Ocultar contraseña','Resumen PDF','Informe detallado','Informe ejecutivo · Owner','Vista previa local, sin IA ni publicación; datos agregados del periodo seleccionado.'],
 en:['EXECUTIVE DIRECTION · PRIVATE','Kombax Owner','One console for decisions, verification and platform oversight.','Overview','Identities','Business','Intelligence','Operations','Indicators, alerts and pilot','Clubs, profiles and credentials','Showcase, services and events','Reports, AI and knowledge','Security, support and audit','Kombax HQ','Separate coordination workspace for Dot, Muse and Codex. Does not open the admin console.','Open private HQ','Agent connection and responses depend on authorized access.','Unavailable','Area shortcuts','Internal Owner assistants','Owner consultation and preparation tools, separate from the external coordination team.','Owner access','Use your authorized administration account. HQ access is independent.','Go to Kombax HQ','Show password','Hide password','Summary PDF','Detailed report','Executive report · Owner','Local preview, no AI or publication; aggregate data for the selected period.'],
 fr:['DIRECTION EXÉCUTIVE · PRIVÉ','Kombax Owner','Une console pour décider, vérifier et suivre la plateforme.','Synthèse','Identités','Activité','Intelligence','Opérations','Indicateurs, alertes et pilote','Clubs, profils et titres','Showcase, services et événements','Rapports, IA et connaissances','Sécurité, assistance et audit','Kombax HQ','Espace de coordination distinct avec Dot, Muse et Codex. N’ouvre pas la console administrative.','Ouvrir HQ privé','La connexion et les réponses dépendent de l’accès autorisé.','Indisponible','Raccourcis','Assistants internes Owner','Outils de consultation et préparation, distincts de l’équipe externe.','Accès Owner','Utilisez votre compte administratif autorisé. HQ est indépendant.','Accéder à Kombax HQ','Afficher le mot de passe','Masquer le mot de passe','Synthèse PDF','Rapport détaillé','Rapport exécutif · Owner','Aperçu local, sans IA ni publication ; données agrégées de la période.'],
 pt:['DIREÇÃO EXECUTIVA · PRIVADO','Kombax Owner','Uma consola para decidir, verificar e acompanhar a plataforma.','Resumo','Identidades','Negócio','Inteligência','Operações','Indicadores, alertas e piloto','Clubes, perfis e credenciais','Showcase, serviços e eventos','Relatórios, IA e conhecimento','Segurança, apoio e auditoria','Kombax HQ','Espaço separado de coordenação com Dot, Muse e Codex. Não abre a consola administrativa.','Abrir HQ privado','A ligação e resposta dependem do acesso autorizado.','Indisponível','Atalhos','Assistentes internos Owner','Ferramentas de consulta e preparação, separadas da equipa externa.','Acesso Owner','Utilize a conta administrativa autorizada. HQ é independente.','Ir para Kombax HQ','Mostrar palavra-passe','Ocultar palavra-passe','Resumo PDF','Relatório detalhado','Relatório executivo · Owner','Pré-visualização local, sem IA nem publicação; dados agregados do período.'],
 it:['DIREZIONE ESECUTIVA · PRIVATO','Kombax Owner','Una console per decidere, verificare e seguire la piattaforma.','Panoramica','Identità','Business','Intelligenza','Operazioni','Indicatori, avvisi e pilota','Club, profili e credenziali','Showcase, servizi ed eventi','Report, IA e conoscenza','Sicurezza, supporto e audit','Kombax HQ','Spazio separato di coordinamento con Dot, Muse e Codex. Non apre la console amministrativa.','Apri HQ privato','Connessione e risposte dipendono dall’accesso autorizzato.','Non disponibile','Collegamenti','Assistenti interni Owner','Strumenti di consultazione e preparazione, separati dal team esterno.','Accesso Owner','Usa il tuo account amministrativo autorizzato. HQ è indipendente.','Vai a Kombax HQ','Mostra password','Nascondi password','Riepilogo PDF','Report dettagliato','Report esecutivo · Owner','Anteprima locale, senza IA né pubblicazione; dati aggregati del periodo.'],
 de:['GESCHÄFTSLEITUNG · PRIVAT','Kombax Owner','Eine Konsole für Entscheidungen, Prüfungen und Plattformüberwachung.','Übersicht','Identitäten','Geschäft','Intelligenz','Betrieb','Kennzahlen, Warnungen und Pilot','Vereine, Profile und Ausweise','Showcase, Dienste und Events','Berichte, KI und Wissen','Sicherheit, Support und Audit','Kombax HQ','Getrennter Koordinationsraum mit Dot, Muse und Codex. Öffnet nicht die Verwaltungskonsole.','Privates HQ öffnen','Verbindung und Antworten hängen vom autorisierten Zugriff ab.','Nicht verfügbar','Kurzlinks','Interne Owner-Assistenten','Abfrage- und Vorbereitungstools, getrennt vom externen Team.','Owner-Zugang','Verwenden Sie Ihr autorisiertes Verwaltungskonto. HQ ist unabhängig.','Zu Kombax HQ','Passwort anzeigen','Passwort ausblenden','PDF-Zusammenfassung','Detaillierter Bericht','Executive-Bericht · Owner','Lokale Vorschau, ohne KI und Veröffentlichung; aggregierte Periodendaten.'],
 th:['ฝ่ายบริหาร · ส่วนตัว','Kombax Owner','คอนโซลสำหรับการตัดสินใจ ตรวจสอบ และติดตามแพลตฟอร์ม','ภาพรวม','ตัวตน','ธุรกิจ','ปัญญา','ปฏิบัติการ','ตัวชี้วัด การแจ้งเตือน และโครงการนำร่อง','สโมสร โปรไฟล์ และบัตร','Showcase บริการ และกิจกรรม','รายงาน AI และความรู้','ความปลอดภัย การช่วยเหลือ และตรวจสอบ','Kombax HQ','พื้นที่ประสานงานแยกต่างหากกับ Dot, Muse และ Codex ไม่เปิดคอนโซลผู้ดูแล','เปิด HQ ส่วนตัว','การเชื่อมต่อและการตอบขึ้นอยู่กับสิทธิ์เข้าถึง','ไม่พร้อมใช้งาน','ทางลัด','ผู้ช่วยภายใน Owner','เครื่องมือปรึกษาและเตรียมงานแยกจากทีมภายนอก','เข้าสู่ Owner','ใช้บัญชีผู้ดูแลที่ได้รับอนุญาต การเข้าถึง HQ แยกต่างหาก','ไปที่ Kombax HQ','แสดงรหัสผ่าน','ซ่อนรหัสผ่าน','สรุป PDF','รายงานละเอียด','รายงานผู้บริหาร · Owner','ตัวอย่างในเครื่อง ไม่ใช้ AI หรือเผยแพร่ ข้อมูลรวมของช่วงเวลา'],
 fil:['PAMUNUAN · PRIBADO','Kombax Owner','Isang console para sa desisyon, pagpapatunay at pagsubaybay ng platform.','Buod','Mga identidad','Negosyo','Intelligence','Operasyon','Mga sukatan, alerto at pilot','Mga club, profile at credential','Showcase, serbisyo at event','Mga ulat, AI at kaalaman','Seguridad, suporta at audit','Kombax HQ','Hiwalay na workspace kasama sina Dot, Muse at Codex. Hindi binubuksan ang admin console.','Buksan ang pribadong HQ','Nakadepende sa awtorisadong access ang koneksyon at tugon.','Hindi magagamit','Mga shortcut','Mga internal na Owner assistant','Mga tool sa konsultasyon at paghahanda, hiwalay sa external team.','Owner access','Gamitin ang awtorisadong admin account. Hiwalay ang HQ access.','Pumunta sa Kombax HQ','Ipakita ang password','Itago ang password','Buod na PDF','Detalyadong ulat','Executive report · Owner','Lokal na preview, walang AI o paglalathala; aggregate data ng napiling panahon.']
};
const activation={es:'Esta consola no activa automáticamente a Dot, Muse ni Codex.',en:'This console does not automatically activate Dot, Muse or Codex.',fr:'Cette console ne déclenche pas automatiquement Dot, Muse ou Codex.',pt:'Esta consola não ativa automaticamente Dot, Muse nem Codex.',it:'Questa console non attiva automaticamente Dot, Muse o Codex.',de:'Diese Konsole aktiviert Dot, Muse oder Codex nicht automatisch.',th:'คอนโซลนี้ไม่เปิดใช้งาน Dot, Muse หรือ Codex โดยอัตโนมัติ',fil:'Hindi awtomatikong ina-activate ng console na ito sina Dot, Muse o Codex.'};
const analyticsKeys=['analyticsShortcut','analyticsLastDate','analyticsStale','analyticsUnavailable','analyticsRetry'];
const analyticsCopy={
 es:['Informes y analíticas','Datos hasta','La última captura no es de hoy ni ayer. Las cifras pueden estar desactualizadas.','No se han podido consultar las analíticas. No se muestran valores ficticios.','Actualizar consulta'],
 en:['Reports and analytics','Data through','The last snapshot is older than yesterday. Figures may be stale.','Analytics could not be loaded. No fictitious values are shown.','Refresh data'],
 fr:['Rapports et analyses','Données jusqu’au','La dernière capture est antérieure à hier. Les chiffres peuvent être obsolètes.','Impossible de consulter les analyses. Aucun chiffre fictif n’est affiché.','Actualiser les données'],
 pt:['Relatórios e análises','Dados até','A última captura é anterior a ontem. Os valores podem estar desatualizados.','Não foi possível consultar as análises. Não são apresentados valores fictícios.','Atualizar consulta'],
 it:['Report e analisi','Dati fino al','L’ultima rilevazione è precedente a ieri. I valori potrebbero non essere aggiornati.','Impossibile consultare le analisi. Non vengono mostrati valori fittizi.','Aggiorna dati'],
 de:['Berichte und Analysen','Daten bis','Die letzte Erfassung liegt vor gestern. Die Zahlen können veraltet sein.','Analysen konnten nicht geladen werden. Es werden keine fiktiven Werte angezeigt.','Daten aktualisieren'],
 th:['รายงานและการวิเคราะห์','ข้อมูลถึง','ข้อมูลล่าสุดเก่ากว่าเมื่อวาน ตัวเลขอาจไม่เป็นปัจจุบัน','ไม่สามารถโหลดข้อมูลวิเคราะห์ได้ ไม่มีการแสดงค่าที่แต่งขึ้น','รีเฟรชข้อมูล'],
 fil:['Mga ulat at analytics','Data hanggang','Mas matanda sa kahapon ang huling snapshot. Maaaring hindi napapanahon ang mga bilang.','Hindi ma-load ang analytics. Walang ipinapakitang kathang-isip na halaga.','I-refresh ang data']
};
const sectionSearchKeys=['sectionSearch','sectionSearchPlaceholder','sectionSearchEmpty'];
const sectionSearchCopy={
  "es": [
    "Buscar sección de Owner",
    "Escribe una sección o área",
    "No hay secciones disponibles que coincidan."
  ],
  "en": [
    "Search Owner sections",
    "Enter a section or area",
    "No available sections match."
  ],
  "fr": [
    "Rechercher une section Owner",
    "Saisissez une section ou une rubrique",
    "Aucune section disponible ne correspond."
  ],
  "pt": [
    "Pesquisar secções do Owner",
    "Introduza uma secção ou área",
    "Nenhuma secção disponível corresponde."
  ],
  "it": [
    "Cerca sezioni Owner",
    "Inserisci una sezione o area",
    "Nessuna sezione disponibile corrisponde."
  ],
  "de": [
    "Owner-Bereiche suchen",
    "Bereich oder Abschnitt eingeben",
    "Keine verfügbaren Bereiche stimmen überein."
  ],
  "th": [
    "ค้นหาส่วนของ Owner",
    "ป้อนส่วนหรือหมวดหมู่",
    "ไม่พบส่วนที่พร้อมใช้งานตรงกับการค้นหา"
  ],
  "fil": [
    "Maghanap ng seksyon ng Owner",
    "Maglagay ng seksyon o lugar",
    "Walang katugmang available na seksyon."
  ]
};
export const ownerCommandCenterKeys=Object.freeze([...keys,'externalActivation',...analyticsKeys,...sectionSearchKeys]);
export function ownerCommandCenterCopy(k,locale=getLocale()){const si=sectionSearchKeys.indexOf(k);if(si>=0)return (sectionSearchCopy[locale]||sectionSearchCopy.es)[si];if(k==='externalActivation')return activation[locale]||activation.es;const ai=analyticsKeys.indexOf(k);if(ai>=0)return (analyticsCopy[locale]||analyticsCopy.es)[ai];const i=keys.indexOf(k);return i<0?'':(data[locale]||data.es)[i]||data.es[i];}
