import {sportPublicationStepsCopy as sportAgeCopy} from './sport-publication-steps-copy-20249.js';
const keys=['permission','federationLicense','sellerPublish','sellerOrders','mediaVideo','mediaProfile','eventAccreditation','eventAccreditationOff','familySign','familyChildCard','familyChildCardOff','financeBoth','monitorFinance','nutrition','nutritionOff','nutritionBoth','nutritionBothOff','preparation','sportAgeHolder','sportAgeOff'];
const rows={
 es:[
 'Esta gestión necesita la identidad y el permiso correspondientes. No he abierto, publicado ni cambiado nada.',
 'Mi Federación → Licencias. Localiza la solicitud del deportista y abre Revisar licencia si tu permiso lo permite. Comprueba los documentos y el estado; aprobar y activar no es crear una tasa. Si sólo puedes consultar, pide a un responsable federativo que la revise.',
 'Mi Marca → Mi Showcase → Productos. Abre o crea la ficha del producto, revisa su modalidad de escaparate o venta y los requisitos de publicación. La publicación y los cobros exigen permisos del vendedor; no se activan al consultar esta guía.',
 'Mi Marca → Mi Showcase → Pedidos para las compras recibidas; en Mi Showcase → Consultas encontrarás las conversaciones de productos. Si aún no tienes pedidos o consultas, el área estará vacía. La venta requiere habilitación; no es la verificación del vendedor.',
 'Perfil Media → Centro de contenido → Publicar en Social. Elige el vídeo y revisa la vista previa y la audiencia antes de publicar. Sólo se habilita con la identidad y permisos de publicación vigentes.',
 'Perfil Media → Mi perfil → Perfil público. Edita presentación, foto y banner según los permisos de esta identidad; si falta activación, completa el proceso indicado. Esto no es una ficha deportiva.',
 'Events → Mis Eventos → Centro → Participantes → Verificar acreditación, en una inscripción aceptada. Sólo el organizador autorizado verifica manualmente la credencial vigente. No registra entrada, llegada, pesaje, aptitud ni resultados.',
 'Events → Mis Eventos → Centro → Participantes. La verificación manual de acreditaciones aún no está habilitada en este entorno. No puedo ofrecerla como operativa ni registrar una entrada.',
 'Para firmar la inscripción de cada hijo, pide al club su enlace privado de firma. Abre el documento del hijo correcto, revisa los datos y las decisiones separadas de imagen y firma; firma con el dedo. Cada hijo conserva su documento y estado. No se firma desde Mis solicitudes.',
 'Mi Club → Mi perfil. Selecciona al hijo vinculado en el selector y abre Carnet privado del club. Sólo ves el carnet emitido o pendiente de ese hijo; no puedes editarlo ni emitirlo desde Familia.',
 'Mi Club → Mi perfil → selecciona al hijo vinculado. El carnet privado del club no está habilitado en este entorno. No debes crear un Sport ID propio para sustituir su carnet.',
 'Son dos gestiones distintas: 1. Finanzas → Cobro puntual: revisa destinatario, concepto, importe y método; si necesitas una deuda de socio, usa el cargo correspondiente. 2. Finanzas → Conciliar pagos: revisa el cargo y el pago comunicado o pendiente, y confirma sólo el ingreso real. La conciliación manual depende de su habilitación. No dupliques cuotas ni confirmes automáticamente.',
 'El Panel Monitor → Mis pagos es tu ámbito personal. Emitir facturas del club requiere el rol económico o administrativo autorizado. No puedo convertir un recibo en factura ni realizar esa gestión desde Monitor.',
 'Mi alimentación y nutrición en el menú lateral de tu identidad. En el diario privado puedes usar Registrar peso y consultar Mi seguimiento personal. Sólo adultos elegibles con cuenta vinculada; el peso autodeclarado no es pesaje oficial ni se publica.',
 'Mi alimentación y nutrición no está habilitada en este entorno o identidad. No puedo ofrecer el diario ni el registro de peso como operativos. Cuando esté disponible, aparecerá en el menú lateral de tu propia cuenta elegible.',
 'Perfil Competidor → Mi preparación para objetivos, fechas y seguimiento; Mi alimentación y nutrición en el menú lateral para el diario y Registrar peso. El diario es privado, sólo para cuentas elegibles; no es pesaje oficial.',
 'Perfil Competidor → Mi preparación para objetivos, fechas y seguimiento cuando esté disponible. Mi alimentación y nutrición todavía no está habilitada en este entorno o identidad; no puedo ofrecer el diario ni el peso como operativos.',
 'Perfil Competidor → Mi preparación. Abre tu seguimiento y elige una preparación existente. El área privada permite consultar objetivos y fechas según los datos disponibles; no crea una competición ni un pesaje oficial.'
 ],
 en:[
 'This task needs the corresponding identity and permission. Nothing has been opened, published or changed.',
 'My Federation → Licences. Find the athlete’s application and open Review licence if permitted. Check documents and status; approving and activating is not creating a fee. If you have read-only access, ask an authorised federation officer.',
 'My Brand → My Showcase → Products. Open or create the product listing, check display versus sale and publication requirements. Seller permissions are required; this guide does not activate publication or payments.',
 'My Brand → My Showcase → Orders for incoming orders; My Showcase → Inquiries for product conversations. Empty areas mean no records. Sales need activation; this is not seller verification.',
 'Media profile → Content centre → Publish in Social. Choose the video and check preview and audience before publishing. Current identity and publishing permissions are required.',
 'Media profile → My profile → Public profile. Edit presentation, photo and banner within this identity’s permissions; follow activation if missing. This is not a sports record.',
 'Events → My Events → Centre → Participants → Verify accreditation on an accepted registration. Only the authorised organiser verifies the current credential manually. No entry, arrival, weighing, eligibility or results are recorded.',
 'Events → My Events → Centre → Participants. Manual accreditation verification is not enabled here; it cannot be offered as operational or record an entry.',
 'Ask the club for each child’s private signing link. Open the correct child’s document, review data and separate image choices, and sign with your finger. Each child has a separate document and status. This is not My requests.',
 'My Club → My profile. Select the linked child and open Private club card. See that child’s issued or pending card; Family cannot edit or issue it.',
 'My Club → My profile → select the linked child. Private club cards are not enabled here. Do not create your own Sport ID to substitute for that child’s card.',
 'Two separate tasks: 1. Finance → One-off payment: check recipient, description, amount and method; use the member charge when creating a debt. 2. Finance → Reconcile payments: check charge and reported or pending payment; confirm only real receipts. Manual reconciliation depends on activation. Do not duplicate fees or auto-confirm.',
 'Monitor panel → My payments is your personal area. Issuing club invoices requires an authorised finance or admin role. A receipt is not an invoice; Monitor cannot perform it here.',
 'My food and nutrition in your identity sidebar. In the private diary use Record weight and My personal tracking. Eligible adults with linked accounts only; self-reported weight is not an official weigh-in or public.',
 'My food and nutrition is not enabled here or for this identity. The diary and weight recording cannot be offered as operational. When available, it appears in the eligible account’s sidebar.',
 'Competitor profile → My preparation for objectives, dates and tracking; My food and nutrition in the sidebar for the diary and Record weight. Private, eligible accounts only; not an official weigh-in.',
 'Competitor profile → My preparation for objectives, dates and tracking when available. My food and nutrition is not enabled here or for this identity; the diary and weight recording cannot be offered as operational.',
 'Competitor profile → My preparation. Open your tracking and select an existing preparation. View available objectives and dates privately; this does not create a competition or official weigh-in.'
 ],
 ca:[
 'Aquesta gestió necessita la identitat i el permís corresponents. No he obert, publicat ni canviat res.',
 'La meva Federació → Llicències. Localitza la sol·licitud de l’esportista i obre Revisar llicència si tens permís. Comprova documents i estat; aprovar i activar no és crear una taxa. Si només pots consultar, demana-ho al responsable.',
 'La meva Marca → El meu Showcase → Productes. Obre o crea la fitxa, revisa aparador o venda i els requisits. Calen permisos del venedor; aquesta guia no activa publicacions ni cobraments.',
 'La meva Marca → El meu Showcase → Comandes per a les compres rebudes; El meu Showcase → Consultes per a les converses de productes. Si no n’hi ha, l’espai és buit. La venda requereix habilitació.',
 'Perfil Media → Centre de contingut → Publicar a Social. Tria el vídeo, revisa la previsualització i el públic. Calen identitat i permisos de publicació vigents.',
 'Perfil Media → El meu perfil → Perfil públic. Edita presentació, foto i bàner segons els permisos; completa l’activació si falta. No és una fitxa esportiva.',
 'Events → Els meus esdeveniments → Centre → Participants → Verificar acreditació en una inscripció acceptada. Només l’organitzador autoritzat verifica la credencial manualment. No registra entrada, arribada, pesatge, aptitud ni resultats.',
 'Events → Els meus esdeveniments → Centre → Participants. La verificació manual d’acreditacions no està habilitada. No puc oferir-la com a operativa ni registrar entrada.',
 'Demana al club l’enllaç privat de signatura per a cada fill. Obre el document correcte, revisa les dades i les opcions d’imatge separades i signa amb el dit. Cada fill conserva el seu document i estat. No es fa des de Sol·licituds.',
 'El meu club → El meu perfil. Tria el fill vinculat i obre Carnet privat del club. Només veus el seu carnet emès o pendent; Família no l’edita ni l’emet.',
 'El meu club → El meu perfil → tria el fill vinculat. El carnet privat no està habilitat. No creïs el teu Sport ID per substituir-lo.',
 'Dues gestions: 1. Finances → Cobrament puntual: comprova destinatari, concepte, import i mètode; per a un deute usa el càrrec de soci. 2. Finances → Conciliar pagaments: revisa el càrrec i el pagament comunicat o pendent; confirma només un ingrés real. La conciliació manual depèn de l’habilitació. No dupliquis quotes.',
 'Panel Monitor → Els meus pagaments és personal. Emetre factures del club requereix permís econòmic o administratiu. Un rebut no és una factura.',
 'La meva alimentació i nutrició al menú lateral de la teva identitat. Al diari privat usa Registrar pes i El meu seguiment personal. Només adults elegibles amb compte vinculat; no és pesatge oficial ni públic.',
 'La meva alimentació i nutrició no està habilitada en aquest entorn o identitat. El diari i el pes no són operatius. Quan estigui disponible, serà al menú lateral del compte elegible.',
 'Perfil Competidor → La meva preparació per a objectius, dates i seguiment; La meva alimentació i nutrició al menú lateral per al diari i Registrar pes. Privat i no oficial.',
 'Perfil Competidor → La meva preparació quan estigui disponible. La meva alimentació i nutrició no està habilitada en aquest entorn o identitat. El diari i el pes no són operatius.',
 'Perfil Competidor → La meva preparació. Tria una preparació existent i consulta objectius i dates de manera privada; no crea competició ni pesatge oficial.'
 ],
 fr:[
 'Cette démarche exige l’identité et les droits correspondants. Rien n’a été ouvert, publié ou modifié.',
 'Ma Fédération → Licences. Retrouvez la demande du sportif et ouvrez Réviser la licence si autorisé. Vérifiez documents et statut ; approuver et activer ne crée pas de cotisation. En lecture seule, demandez au responsable.',
 'Ma Marque → Mon Showcase → Produits. Ouvrez ou créez la fiche, vérifiez vitrine ou vente et les conditions de publication. Les droits vendeur sont requis ; ce guide n’active ni publication ni paiement.',
 'Ma Marque → Mon Showcase → Commandes pour les achats reçus ; Mon Showcase → Demandes pour les conversations produits. Sans données, la zone est vide. La vente nécessite une activation.',
 'Profil Média → Centre de contenu → Publier sur Social. Choisissez la vidéo et vérifiez aperçu et audience avant publication. Droits de publication requis.',
 'Profil Média → Mon profil → Profil public. Modifiez présentation, photo et bannière selon vos droits ; activez si nécessaire. Ce n’est pas une fiche sportive.',
 'Events → Mes événements → Centre → Participants → Vérifier l’accréditation, pour une inscription acceptée. Seul l’organisateur autorisé vérifie manuellement la pièce valide. Ni entrée, arrivée, pesée, aptitude ni résultat.',
 'Events → Mes événements → Centre → Participants. La vérification manuelle des accréditations n’est pas activée ici. Impossible de la présenter comme opérationnelle ou d’enregistrer une entrée.',
 'Demandez au club le lien privé de signature pour chaque enfant. Ouvrez son document, vérifiez données et choix d’image séparés, puis signez avec le doigt. Chaque enfant conserve son document et statut. Pas depuis Mes demandes.',
 'Mon club → Mon profil. Sélectionnez l’enfant lié puis Carte privée du club. Consultez sa carte émise ou en attente ; la Famille ne peut ni modifier ni émettre.',
 'Mon club → Mon profil → sélectionnez l’enfant lié. Les cartes privées ne sont pas activées ici. Ne créez pas votre Sport ID pour remplacer sa carte.',
 'Deux démarches : 1. Finances → Paiement ponctuel : vérifiez bénéficiaire, motif, montant et méthode ; utilisez la créance membre pour une dette. 2. Finances → Rapprocher les paiements : vérifiez créance et paiement déclaré ou en attente ; confirmez uniquement un encaissement réel. Selon activation, sans doublons.',
 'Panel Moniteur → Mes paiements concerne vos paiements. Facturer le club exige un rôle financier ou administratif autorisé. Un reçu n’est pas une facture.',
 'Mon alimentation et nutrition dans le menu latéral. Journal privé → Enregistrer le poids et Mon suivi personnel. Adultes éligibles avec compte lié uniquement ; poids déclaré, non officiel et non public.',
 'Mon alimentation et nutrition n’est pas activé dans cet environnement ou pour cette identité. Journal et poids non opérationnels. Le menu apparaît lorsqu’il est disponible pour le compte éligible.',
 'Profil Compétiteur → Ma préparation pour objectifs, dates et suivi ; Mon alimentation et nutrition dans le menu pour le journal et le poids. Privé, non officiel.',
 'Profil Compétiteur → Ma préparation, si disponible. Mon alimentation et nutrition n’est pas activé ici ; journal et poids non opérationnels.',
 'Profil Compétiteur → Ma préparation. Choisissez une préparation existante et consultez objectifs et dates en privé ; ne crée ni compétition ni pesée officielle.'
 ],
 de:[
 'Diese Aufgabe benötigt die passende Identität und Berechtigung. Nichts wurde geöffnet, veröffentlicht oder geändert.',
 'Mein Verband → Lizenzen. Antrag des Sportlers suchen und Lizenz prüfen öffnen, falls berechtigt. Dokumente und Status prüfen; Genehmigung und Aktivierung sind keine Gebühr. Bei Leserechten den Verantwortlichen fragen.',
 'Meine Marke → Mein Showcase → Produkte. Eintrag öffnen oder erstellen, Schaufenster oder Verkauf und Anforderungen prüfen. Verkäuferrechte erforderlich; diese Anleitung aktiviert nichts.',
 'Meine Marke → Mein Showcase → Bestellungen für erhaltene Käufe; Mein Showcase → Anfragen für Produktgespräche. Ohne Einträge bleibt der Bereich leer. Verkauf braucht Freigabe.',
 'Medienprofil → Inhaltszentrum → In Social veröffentlichen. Video auswählen, Vorschau und Publikum prüfen. Aktuelle Veröffentlichungsrechte erforderlich.',
 'Medienprofil → Mein Profil → Öffentliches Profil. Vorstellung, Foto und Banner gemäß Rechten bearbeiten; bei Bedarf aktivieren. Kein Sportdatensatz.',
 'Events → Meine Veranstaltungen → Zentrum → Teilnehmer → Berechtigung prüfen bei akzeptierter Anmeldung. Nur der befugte Veranstalter prüft den gültigen Nachweis manuell. Kein Eintritt, Ankunft, Wiegen, Eignung oder Ergebnis.',
 'Events → Meine Veranstaltungen → Zentrum → Teilnehmer. Die manuelle Akkreditierungsprüfung ist hier nicht aktiviert. Keine Eintragung eines Eintritts möglich.',
 'Den Club um den privaten Signaturlink für jedes Kind bitten. Richtiges Dokument öffnen, Daten und getrennte Bildoptionen prüfen und mit dem Finger unterschreiben. Jedes Kind hat ein eigenes Dokument und Status. Nicht unter Anfragen.',
 'Mein Club → Mein Profil. Verknüpftes Kind auswählen und Privaten Clubausweis öffnen. Nur dessen ausgestellten oder ausstehenden Ausweis ansehen; Familie kann nicht bearbeiten oder ausstellen.',
 'Mein Club → Mein Profil → Kind auswählen. Private Clubausweise sind hier nicht aktiviert. Eigenen Sport ID nicht als Ersatz erstellen.',
 'Zwei Aufgaben: 1. Finanzen → Einmalzahlung: Empfänger, Zweck, Betrag und Methode prüfen; für eine Schuld die Mitgliederforderung nutzen. 2. Finanzen → Zahlungen abgleichen: Forderung und gemeldete Zahlung prüfen, nur tatsächlichen Zahlungseingang bestätigen. Manueller Abgleich je nach Freigabe. Keine doppelten Beiträge.',
 'Trainerpanel → Meine Zahlungen ist persönlich. Clubrechnungen benötigen befugte Finanz- oder Verwaltungsrolle. Quittung ist keine Rechnung.',
 'Meine Ernährung im Seitenmenü. Im privaten Tagebuch Gewicht erfassen und persönliche Entwicklung ansehen. Nur berechtigte Erwachsene mit verknüpftem Konto; kein offizielles oder öffentliches Wiegen.',
 'Meine Ernährung ist hier oder für diese Identität nicht aktiviert. Tagebuch und Gewicht sind nicht operativ. Bei Verfügbarkeit erscheint das Menü im berechtigten Konto.',
 'Wettkämpferprofil → Meine Vorbereitung für Ziele, Termine und Verlauf; Meine Ernährung im Seitenmenü für Tagebuch und Gewicht. Privat, nicht offiziell.',
 'Wettkämpferprofil → Meine Vorbereitung, falls verfügbar. Meine Ernährung ist nicht aktiviert; Tagebuch und Gewicht nicht operativ.',
 'Wettkämpferprofil → Meine Vorbereitung. Bestehende Vorbereitung auswählen, Ziele und Termine privat ansehen; kein Wettbewerb oder offizielles Wiegen.'
 ],
 it:[
 'Questa gestione richiede identità e permessi corrispondenti. Nulla è stato aperto, pubblicato o modificato.',
 'La mia Federazione → Licenze. Trova la richiesta dell’atleta e apri Revisione licenza se autorizzato. Verifica documenti e stato; approvare e attivare non crea una quota. In sola lettura chiedi al responsabile.',
 'Il mio Marchio → Il mio Showcase → Prodotti. Apri o crea la scheda, verifica vetrina o vendita e i requisiti. Servono permessi del venditore; la guida non attiva nulla.',
 'Il mio Marchio → Il mio Showcase → Ordini per gli acquisti ricevuti; Showcase → Consultazioni per le conversazioni. Senza dati l’area è vuota. La vendita richiede abilitazione.',
 'Profilo Media → Centro contenuti → Pubblica su Social. Scegli il video e verifica anteprima e pubblico. Servono permessi di pubblicazione attivi.',
 'Profilo Media → Il mio profilo → Profilo pubblico. Modifica presentazione, foto e banner secondo i permessi; attiva se necessario. Non è una scheda sportiva.',
 'Events → I miei eventi → Centro → Partecipanti → Verifica accreditamento su iscrizione accettata. Solo l’organizzatore autorizzato verifica manualmente la credenziale valida. Non registra ingresso, arrivo, pesata, idoneità o risultati.',
 'Events → I miei eventi → Centro → Partecipanti. La verifica manuale non è abilitata qui; non posso offrire l’operazione o registrare ingressi.',
 'Chiedi al club il link privato di firma per ogni figlio. Apri il documento corretto, verifica dati e scelte separate sull’immagine, firma col dito. Ogni figlio ha documento e stato propri. Non da Le mie richieste.',
 'Il mio Club → Il mio profilo. Seleziona il figlio collegato e apri Tessera privata del club. Consulta quella emessa o in attesa; Famiglia non modifica o emette.',
 'Il mio Club → Il mio profilo → seleziona il figlio. La tessera privata non è abilitata qui. Non creare il tuo Sport ID per sostituirla.',
 'Due operazioni: 1. Finanze → Incasso singolo: verifica destinatario, causale, importo e metodo; usa l’addebito socio per un debito. 2. Finanze → Riconcilia pagamenti: verifica addebito e pagamento dichiarato o in attesa, conferma solo un incasso reale. Riconciliazione manuale secondo abilitazione; niente duplicati.',
 'Panel Monitor → I miei pagamenti è personale. Fatturare per il club richiede ruolo economico o amministrativo autorizzato. Una ricevuta non è fattura.',
 'La mia alimentazione e nutrizione nel menu laterale. Nel diario privato registra peso e consulta il monitoraggio personale. Solo adulti idonei con account collegato; non pesata ufficiale o pubblica.',
 'La mia alimentazione e nutrizione non è abilitata qui o per questa identità. Diario e peso non operativi. Quando disponibile apparirà nel menu dell’account idoneo.',
 'Profilo Competitore → La mia preparazione per obiettivi, date e monitoraggio; La mia alimentazione e nutrizione per diario e peso. Privato, non ufficiale.',
 'Profilo Competitore → La mia preparazione, se disponibile. Alimentazione e nutrizione non è abilitata; diario e peso non operativi.',
 'Profilo Competitore → La mia preparazione. Scegli una preparazione esistente e consulta obiettivi e date in privato; non crea gare o pesate ufficiali.'
 ],
 pt:[
 'Esta gestão requer a identidade e a autorização correspondentes. Nada foi aberto, publicado ou alterado.',
 'Minha Federação → Licenças. Localiza o pedido do atleta e abre Rever licença se autorizado. Verifica documentos e estado; aprovar e ativar não cria uma taxa. Se só podes consultar, pede ao responsável.',
 'Minha Marca → Meu Showcase → Produtos. Abre ou cria a ficha, verifica montra ou venda e requisitos. São necessárias permissões do vendedor; o guia não ativa nada.',
 'Minha Marca → Meu Showcase → Pedidos para compras recebidas; Meu Showcase → Consultas para conversas de produtos. Se não existirem, fica vazio. Venda exige habilitação.',
 'Perfil Media → Centro de conteúdo → Publicar no Social. Escolhe o vídeo, verifica pré-visualização e público. São necessárias permissões de publicação vigentes.',
 'Perfil Media → Meu perfil → Perfil público. Edita apresentação, foto e banner conforme permissões; ativa se necessário. Não é uma ficha desportiva.',
 'Events → Meus eventos → Centro → Participantes → Verificar acreditação numa inscrição aceite. Só o organizador autorizado verifica a credencial válida manualmente. Não regista entrada, chegada, pesagem, aptidão ou resultados.',
 'Events → Meus eventos → Centro → Participantes. A verificação manual não está habilitada neste ambiente. Não posso oferecê-la como operacional nem registar entrada.',
 'Pede ao clube o link privado de assinatura de cada filho. Abre o documento correto, verifica dados e escolhas separadas de imagem, assina com o dedo. Cada filho mantém o documento e estado. Não através de Meus pedidos.',
 'Meu clube → Meu perfil. Seleciona o filho vinculado e abre Cartão privado do clube. Consulta o cartão emitido ou pendente; Família não edita nem emite.',
 'Meu clube → Meu perfil → seleciona o filho vinculado. O cartão privado não está habilitado. Não cries o teu Sport ID para o substituir.',
 'Duas gestões: 1. Finanças → Cobrança pontual: verifica destinatário, conceito, montante e método; para dívida usa o cargo de sócio. 2. Finanças → Conciliar pagamentos: verifica cargo e pagamento comunicado ou pendente; confirma só um recebimento real. Conciliação manual depende da habilitação; sem duplicações.',
 'Painel Monitor → Meus pagamentos é pessoal. Emitir faturas do clube exige autorização económica ou administrativa. Recibo não é fatura.',
 'Minha alimentação e nutrição no menu lateral. Diário privado → Registar peso e Meu acompanhamento pessoal. Só adultos elegíveis com conta vinculada; peso não oficial nem público.',
 'Minha alimentação e nutrição não está habilitada aqui ou nesta identidade. Diário e peso não operacionais. Quando disponível aparece no menu da conta elegível.',
 'Perfil Competidor → Minha preparação para objetivos, datas e acompanhamento; Minha alimentação e nutrição para diário e peso. Privado, não oficial.',
 'Perfil Competidor → Minha preparação, quando disponível. Alimentação e nutrição não está habilitada; diário e peso não operacionais.',
 'Perfil Competidor → Minha preparação. Seleciona uma preparação existente e consulta objetivos e datas em privado; não cria competição nem pesagem oficial.'
 ],
 fil:[
 'Kailangan ng wastong identidad at pahintulot para sa gawaing ito. Walang binuksan, inilathala o binago.',
 'Aking Federation → Mga lisensya. Hanapin ang aplikasyon ng atleta at buksan ang Suriin ang lisensya kung may pahintulot. Suriin ang dokumento at katayuan; ang pag-apruba ay hindi paggawa ng bayarin. Kung read-only, magtanong sa awtorisadong opisyal.',
 'Aking Brand → Aking Showcase → Mga produkto. Buksan o likhain ang listing, suriin ang display o pagbebenta at mga kinakailangan. Kailangan ang pahintulot ng seller; hindi nagbubukas ng bentahan o paglalathala ang gabay.',
 'Aking Brand → Aking Showcase → Mga order para sa natanggap na pagbili; Aking Showcase → Mga tanong para sa usapan tungkol sa produkto. Kung walang tala, walang laman ang bahagi. Kailangan ng aktibong pagbebenta.',
 'Media profile → Sentro ng nilalaman → Ilathala sa Social. Piliin ang video, suriin ang preview at audience. Kailangan ang aktibong identidad at karapatang maglathala.',
 'Media profile → Aking profile → Pampublikong profile. I-edit ang pagpapakilala, larawan at banner ayon sa pahintulot; kumpletuhin ang activation kung kailangan. Hindi ito sports record.',
 'Events → Aking mga event → Sentro → Mga kalahok → Suriin ang akreditasyon sa tinanggap na rehistro. Awtorisadong organiser lamang ang manu-manong sumusuri ng wastong credential. Hindi nagtatala ng pagpasok, pagdating, timbang, pagiging angkop o resulta.',
 'Events → Aking mga event → Sentro → Mga kalahok. Hindi pa aktibo rito ang manu-manong pagsusuri ng akreditasyon. Hindi ito magagamit sa pagtatala ng pagpasok.',
 'Humingi sa club ng pribadong link sa pagpirma para sa bawat anak. Buksan ang tamang dokumento, suriin ang datos at hiwalay na pagpili sa larawan, at pumirma gamit ang daliri. May sariling dokumento at katayuan ang bawat anak. Hindi mula sa Aking mga kahilingan.',
 'Aking Club → Aking profile. Piliin ang naka-link na anak at buksan ang pribadong club card. Tingnan ang inilabas o nakabinbing card ng anak; hindi maaaring mag-edit o mag-isyu ang Family.',
 'Aking Club → Aking profile → piliin ang naka-link na anak. Hindi aktibo rito ang pribadong club card. Huwag gumawa ng sariling Sport ID bilang kapalit ng card ng anak.',
 'Dalawang gawain: 1. Pananalapi → Isahang singil: suriin ang tatanggap, konsepto, halaga at paraan; gamitin ang singil sa miyembro para sa utang. 2. Pananalapi → Itugma ang bayad: suriin ang singil at iniulat o nakabinbing bayad; kumpirmahin lamang ang totoong natanggap. Depende sa activation ang manu-manong pagtutugma. Huwag doblehin ang bayarin.',
 'Monitor panel → Aking mga bayad ay personal. Kailangan ng awtorisadong tungkuling pinansyal o administratibo upang mag-isyu ng invoice ng club. Ang resibo ay hindi invoice.',
 'Aking pagkain at nutrisyon sa gilid na menu ng identidad. Sa pribadong diary, gamitin ang Itala ang timbang at Aking personal na pagsubaybay. Para lamang sa mga kwalipikadong adult na may naka-link na account; hindi opisyal o pampubliko ang timbang.',
 'Hindi aktibo rito o sa identidad na ito ang Aking pagkain at nutrisyon. Hindi magagamit ang diary at pagtatala ng timbang. Kapag available, lalabas sa gilid na menu ng kwalipikadong account.',
 'Competitor profile → Aking paghahanda para sa layunin, petsa at pagsubaybay; Aking pagkain at nutrisyon sa menu para sa diary at timbang. Pribado at hindi opisyal.',
 'Competitor profile → Aking paghahanda kung available. Hindi aktibo ang pagkain at nutrisyon; hindi magagamit ang diary at timbang.',
 'Competitor profile → Aking paghahanda. Pumili ng umiiral na paghahanda at tingnan nang pribado ang layunin at petsa; hindi lumilikha ng kompetisyon o opisyal na timbang.'
 ],
 th:[
 'งานนี้ต้องใช้ตัวตนและสิทธิ์ที่ตรงกัน ยังไม่ได้เปิด เผยแพร่ หรือเปลี่ยนข้อมูลใด ๆ',
 'สหพันธ์ของฉัน → ใบอนุญาต ค้นหาคำขอของนักกีฬา เปิดตรวจสอบใบอนุญาตเมื่อมีสิทธิ์ ตรวจเอกสารและสถานะ การอนุมัติไม่ใช่การสร้างค่าธรรมเนียม หากอ่านได้อย่างเดียวให้ติดต่อผู้รับผิดชอบ',
 'แบรนด์ของฉัน → Showcase ของฉัน → สินค้า เปิดหรือสร้างรายการ ตรวจว่าเป็นหน้าร้านหรือขายและตรวจเงื่อนไข ต้องมีสิทธิ์ผู้ขาย คู่มือนี้ไม่เปิดขายหรือเผยแพร่',
 'แบรนด์ของฉัน → Showcase ของฉัน → คำสั่งซื้อ สำหรับยอดซื้อที่ได้รับ และ Showcase → สอบถาม สำหรับการสนทนาสินค้า หากไม่มีข้อมูลจะแสดงพื้นที่ว่าง การขายต้องได้รับอนุญาต',
 'โปรไฟล์ Media → ศูนย์เนื้อหา → เผยแพร่ใน Social เลือกวิดีโอ ตรวจตัวอย่างและผู้ชมก่อนเผยแพร่ ต้องมีตัวตนและสิทธิ์ที่ใช้งานได้',
 'โปรไฟล์ Media → โปรไฟล์ของฉัน → โปรไฟล์สาธารณะ แก้ไขคำแนะนำ รูปและแบนเนอร์ตามสิทธิ์ เปิดใช้งานถ้าจำเป็น ไม่ใช่บันทึกกีฬา',
 'Events → กิจกรรมของฉัน → ศูนย์ → ผู้เข้าร่วม → ตรวจสอบการรับรอง สำหรับการสมัครที่ยอมรับแล้ว ผู้จัดที่ได้รับอนุญาตเท่านั้นตรวจเอกสารด้วยตนเอง ไม่บันทึกการเข้า การมาถึง การชั่งน้ำหนัก หรือผลการแข่งขัน',
 'Events → กิจกรรมของฉัน → ศูนย์ → ผู้เข้าร่วม การตรวจรับรองด้วยตนเองยังไม่เปิดใช้ จึงไม่สามารถบันทึกการเข้าได้',
 'ขอลิงก์ลงนามส่วนตัวจากสโมสรแยกตามบุตร เปิดเอกสารของบุตรที่ถูกต้อง ตรวจข้อมูลและตัวเลือกภาพแยกกัน ลงนามด้วยนิ้ว เอกสารและสถานะของแต่ละคนแยกกัน ไม่ใช่เมนูคำขอของฉัน',
 'สโมสรของฉัน → โปรไฟล์ของฉัน เลือกบุตรที่ผูกบัญชี เปิดบัตรส่วนตัวของสโมสร ดูบัตรที่ออกแล้วหรือรอออก ครอบครัวไม่สามารถแก้ไขหรือออกบัตรได้',
 'สโมสรของฉัน → โปรไฟล์ของฉัน → เลือกบุตรที่ผูกบัญชี บัตรส่วนตัวของสโมสรยังไม่เปิดใช้ อย่าสร้าง Sport ID ของตัวเองแทนบัตรของบุตร',
 'สองงานแยกกัน: 1. การเงิน → เรียกเก็บเงินครั้งเดียว ตรวจผู้รับ รายการ จำนวนและวิธีชำระ ใช้ยอดค้างสมาชิกเมื่อสร้างหนี้ 2. การเงิน → กระทบยอดชำระ ตรวจยอดเรียกเก็บและรายการแจ้งชำระ ยืนยันเฉพาะเงินจริง การกระทบยอดด้วยตนเองขึ้นกับการเปิดใช้ อย่าสร้างยอดซ้ำ',
 'แผงผู้ฝึกสอน → การชำระเงินของฉัน เป็นพื้นที่ส่วนตัว การออกใบแจ้งหนี้สโมสรต้องมีสิทธิ์การเงินหรือบริหาร ใบเสร็จไม่ใช่ใบแจ้งหนี้',
 'โภชนาการของฉัน ในเมนูด้านข้าง ใช้บันทึกน้ำหนักและการติดตามส่วนตัวในสมุดบันทึกส่วนตัว สำหรับผู้ใหญ่ที่มีสิทธิ์และบัญชีเชื่อมโยงเท่านั้น ไม่ใช่การชั่งน้ำหนักอย่างเป็นทางการหรือข้อมูลสาธารณะ',
 'โภชนาการของฉัน ยังไม่เปิดใช้ในสภาพแวดล้อมหรือตัวตนนี้ สมุดบันทึกและน้ำหนักยังไม่ใช้งาน เมื่อพร้อมจะแสดงในเมนูบัญชีที่มีสิทธิ์',
 'โปรไฟล์นักกีฬา → การเตรียมตัวของฉัน สำหรับเป้าหมาย วันที่และการติดตาม ส่วนโภชนาการของฉัน ใช้บันทึกอาหารและน้ำหนัก เป็นข้อมูลส่วนตัว ไม่ใช่การชั่งอย่างเป็นทางการ',
 'โปรไฟล์นักกีฬา → การเตรียมตัวของฉัน เมื่อพร้อมใช้งาน โภชนาการของฉันยังไม่เปิดใช้ สมุดบันทึกและน้ำหนักยังไม่พร้อม',
 'โปรไฟล์นักกีฬา → การเตรียมตัวของฉัน เลือกการเตรียมตัวที่มีอยู่ ดูเป้าหมายและวันที่เป็นการส่วนตัว ไม่สร้างการแข่งขันหรือผลชั่งน้ำหนักทางการ'
 ]
};
const nutritionEligibility={"es": "El acceso al diario se confirma al abrirlo: debe ser tu cuenta adulta titular y vinculada. Esta guía no verifica que tengas permiso ni abre el diario.", "en": "Diary access is confirmed when opened: it must be your own linked adult account. This guide neither verifies eligibility nor opens the diary.", "ca": "L’accés al diari es confirma en obrir-lo: ha de ser el teu compte adult titular i vinculat. Aquesta guia no verifica el permís ni obre el diari.", "fr": "L’accès au journal est confirmé à son ouverture : il doit s’agir de votre propre compte adulte lié. Ce guide ne vérifie pas l’autorisation et n’ouvre pas le journal.", "de": "Der Zugriff wird erst beim Öffnen geprüft: Es muss dein eigenes verknüpftes volljähriges Konto sein. Dieser Leitfaden prüft keine Berechtigung und öffnet das Tagebuch nicht.", "it": "L’accesso al diario si verifica all’apertura: deve essere il tuo account adulto titolare collegato. Questa guida non verifica i permessi né apre il diario.", "pt": "O acesso ao diário é confirmado ao abri-lo: tem de ser a tua própria conta adulta associada. Este guia não verifica a autorização nem abre o diário.", "fil": "Kinukumpirma ang access sa diary kapag binuksan: dapat ang sarili mong nakaugnay na adult account. Hindi sinusuri ng gabay ang pahintulot o binubuksan ang diary.", "th": "สิทธิ์ใช้สมุดบันทึกจะได้รับการยืนยันเมื่อเปิด ต้องเป็นบัญชีผู้ใหญ่ที่เป็นเจ้าของและเชื่อมโยงแล้ว คู่มือนี้ไม่ตรวจสอบสิทธิ์หรือเปิดสมุดบันทึก"};
export function contextRouteCopy(key,locale='es'){const lang=rows[locale]?locale:'es';if(key==='sportAgeHolder')return conditional[lang]+' '+sportAgeHolderOnly[lang]+' '+sportAgeCopy('ageInstructions',lang);if(key==='sportAgeOff')return missing[lang]+' '+rows[lang][keys.indexOf('permission')];const i=keys.indexOf(key);if(i<0)return '';if(['nutrition','nutritionBoth'].includes(key))return conditional[lang]+' '+rows[lang][i]+' '+nutritionEligibility[lang];return rows[lang][i];}
export const contextRouteLocales=Object.freeze(Object.keys(rows));
export const contextRouteKeys=Object.freeze(keys);

// The same reviewed Spanish knowledge strings are used by the static guide and Edge catalog.
// Translate exactly these additions when the static guide is opened; never infer activation from a guide.
const catalogRoutes={
  "Si está disponible y tu identidad tiene permiso: Solo el alumno adulto titular vinculado puede usar su propio acceso; no se realiza desde Familia. Si ya existe un documento identificativo válido en el expediente privado, reutilízalo. El titular entra en Mi perfil → Autorizaciones deportivas y acreditación de edad → Acreditación deportiva independiente; solicita revisar ese documento o reutiliza una verificación anterior vigente. Owner verifica la evidencia. La fecha anotada o la inscripción por sí solas no acreditan la edad. No se repite la autorización de publicación.":["sportAgeHolder"],
  "Dirección, Coordinación, Secretaría o Economía con acceso financiero: Cobro puntual y Conciliar pagos son dos gestiones distintas; revisa destinatario, importe, concepto y método antes del cobro y confirma sólo el ingreso real asociado al cargo. La conciliación manual depende de su habilitación. Monitor sólo consulta sus propios pagos; no emite facturas del club.": [
    "financeBoth",
    "monitorFinance"
  ],
  "Familia: en Mi perfil selecciona al hijo vinculado y consulta su carnet privado emitido o pendiente cuando esté habilitado; no lo emite ni lo edita. Para firmar una inscripción, usa el enlace privado que facilita el club por cada hijo, no Mis solicitudes.": [
    "familyChildCard",
    "familySign"
  ],
  "Desde Perfil Media → Mi perfil → Perfil público, edita presentación, foto y banner según los permisos de la identidad; Centro de contenido → Publicar en Social permite preparar vídeo si está autorizado. El Competidor tiene Mi preparación y, cuando se habilite para su cuenta elegible, Mi alimentación y nutrición.": [
    "mediaProfile",
    "mediaVideo",
    "nutritionBoth"
  ],
  "Mi Marca → Mi Showcase → Productos para publicar una ficha, y Mi Showcase → Pedidos y Consultas para compras recibidas y conversaciones; sólo con los permisos de esta identidad y la venta habilitada cuando corresponda. No confundir comprador, vendedor y verificación.": [
    "sellerPublish",
    "sellerOrders"
  ],
  "Mi Federación → Licencias: localiza la solicitud y abre Revisar licencia sólo si aparece con tu permiso. Revisar, aprobar o activar una licencia no equivale a proponer una tasa.": [
    "federationLicense"
  ],
  "Si tu identidad Media tiene Centro de contenido y permiso de publicación, abre Centro de contenido → Publicar en Social, elige el vídeo y verifica la audiencia. No es una ficha deportiva.": [
    "mediaVideo"
  ],
  "Para acreditaciones de participantes, sólo el organizador autorizado: Events → Mis Eventos → Centro → Participantes → Verificar acreditación si la verificación manual está habilitada y la inscripción es aceptada. No equivale a control de entradas, pesaje, llegada o resultados. Si no está habilitada, no se puede ofrecer como operativa.": [
    "eventAccreditation"
  ],
  "Puedes escribir «5 asaltos de 3 minutos y descanso 1:30» o «5×3/1:30» para preparar el temporizador gratuito: cinco rondas de trabajo de tres minutos y descanso de noventa segundos. Si los valores son contradictorios o incompletos, revisa manualmente. Nunca inicia automáticamente ni registra resultados.": [
    "timerExample"
  ],
  "Si la pregunta es emitir o revisar una licencia, abre Mi Federación → Licencias y el expediente autorizado; la propuesta de tasa es una operación distinta.": [
    "federationLicense"
  ],
  "Si no aparece Mi alimentación y nutrición en el menú lateral del alumno adulto elegible, no está habilitada en ese entorno o identidad. No se ofrece diario ni peso operativo. El registro de peso es privado, autodeclarado y no equivale a pesaje oficial.": [
    "nutritionOff"
  ],
  "Mi preparación del Competidor es independiente del diario. Si falta Mi alimentación y nutrición, no está habilitada en ese entorno o identidad. No se ofrece el diario ni el peso operativo; el registro de peso autodeclarado nunca equivale a pesaje oficial.": [
    "nutritionBothOff"
  ]
};
const conditional={es:'Si está disponible y tu identidad tiene permiso:',en:'If available and permitted for your identity:',ca:'Si està disponible i la identitat té permís:',fr:'Si disponible et autorisé pour votre identité :',de:'Wenn verfügbar und für Ihre Identität erlaubt:',it:'Se disponibile e autorizzato per la tua identità:',pt:'Se disponível e autorizado para a tua identidade:',fil:'Kung available at pinahihintulutan para sa iyong identidad:',th:'หากเปิดใช้และตัวตนของคุณได้รับอนุญาต:'};
const sportAgeHolderOnly={"es":"Solo el alumno adulto titular vinculado puede usar su propio acceso; no se realiza desde Familia.","en":"Only the linked adult member may use their own access; this is not done from Family.","ca":"Només l’alumne adult titular vinculat pot utilitzar el seu accés; no es fa des de Família.","fr":"Seul le membre adulte titulaire lié peut utiliser son propre accès ; cette démarche ne se fait pas depuis Famille.","de":"Nur das verknüpfte volljährige Mitglied darf den eigenen Zugang nutzen; nicht über den Familienbereich.","it":"Solo il socio adulto titolare collegato può usare il proprio accesso; non si opera da Famiglia.","pt":"Só o aluno adulto titular associado pode usar o próprio acesso; não se faz através de Família.","fil":"Ang nakaugnay na nasa hustong gulang na miyembrong may-ari lamang ang maaaring gumamit ng sariling access; hindi ito ginagawa mula sa Pamilya.","th":"สมาชิกผู้ใหญ่ที่เป็นเจ้าของบัญชีและเชื่อมโยงแล้วเท่านั้นที่ใช้สิทธิ์ของตนได้ ไม่ใช่จากพื้นที่ครอบครัว"};
const missing={es:'Si no aparece el acceso:',en:'If the access is not shown:',ca:'Si no apareix l’accés:',fr:'Si l’accès ne s’affiche pas :',de:'Wenn der Zugang nicht angezeigt wird:',it:'Se l’accesso non appare:',pt:'Se o acesso não aparecer:',fil:'Kung hindi lumalabas ang access:',th:'หากไม่แสดงทางเข้า:'};
const timerExample={es:'5 asaltos de 3 minutos y descanso 1:30, o 5×3/1:30. Revisa valores incompletos o contradictorios; no inicia automáticamente ni registra resultados.',en:'5 rounds of 3 minutes with 1:30 rest, or 5×3/1:30. Check incomplete or conflicting values; it never starts automatically or records results.',ca:'5 assalts de 3 minuts i descans 1:30, o 5×3/1:30. Revisa els valors incomplets o contradictoris; no inicia ni registra resultats automàticament.',fr:'5 rounds de 3 minutes avec 1:30 de repos, ou 5×3/1:30. Vérifiez les valeurs incomplètes ou contradictoires ; aucun départ automatique ni résultat enregistré.',de:'5 Runden à 3 Minuten mit 1:30 Pause oder 5×3/1:30. Unvollständige oder widersprüchliche Werte prüfen; kein automatischer Start oder Ergebnis.',it:'5 round da 3 minuti con riposo 1:30, oppure 5×3/1:30. Controlla valori incompleti o contraddittori; non parte automaticamente né registra risultati.',pt:'5 assaltos de 3 minutos com descanso 1:30, ou 5×3/1:30. Verifica valores incompletos ou contraditórios; não inicia automaticamente nem regista resultados.',fil:'5 round na tig-3 minuto at pahinga 1:30, o 5×3/1:30. Suriin ang kulang o salungat na halaga; hindi awtomatikong magsisimula o magtatala ng resulta.',th:'5 รอบ รอบละ 3 นาที พัก 1:30 หรือ 5×3/1:30 ตรวจค่าที่ไม่ครบหรือขัดแย้ง จะไม่เริ่มเองหรือบันทึกผลการแข่งขัน'};
export const contextRouteSourceKeys=Object.freeze(Object.keys(catalogRoutes));
export function contextRouteSourceCopy(source,locale='es'){const route=catalogRoutes[source];if(!Array.isArray(route))return null;if(locale==='es')return source;const l=rows[locale]?locale:'en';const prefix=route.some(x=>x.endsWith('Off'))?missing[l]:(route.includes('timerExample')||route.includes('sportAgeHolder'))?'':conditional[l];return [prefix,...route.map(k=>k==='timerExample'?timerExample[l]:contextRouteCopy(k,l))].filter(Boolean).join(' ');}
