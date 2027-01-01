const keys=['holder','holderOff','withdraw','staff','staffOff','denied'];
const rows={
 es:[
 'Si el servidor autoriza tu inscripción confirmada y eres el titular adulto vinculado: Mi Club → Eventos internos → tu inscripción → Foto en Arena privada. Revisa y acepta voluntariamente el aviso; elige una foto propia opcional, comprueba la vista previa local y pulsa Subir. No se publica ni se copia de tu ficha. Puedes retirarla sin cancelar la inscripción. Assist no envía fotos ni concede permisos.',
 'La foto temporal de Arena privada aún no está habilitada para esta operación. Cuando esté disponible, encontrarás Mi Club → Eventos internos → tu inscripción confirmada → Foto en Arena privada. Solo el titular adulto elegible elige autorizar y subir; no he enviado nada.',
 'Solo está preparada la retirada: Mi Club → Eventos internos → tu inscripción → Foto en Arena privada → Retirar autorización si el servidor permite tu permiso existente. No habilita nuevas fotos. No he cambiado nada.',
 'Mi Club → Eventos internos → Cartelera → KOMBAX Arena. Solo Dirección o Secretaría autorizadas del evento ven la foto temporal aportada por el titular adulto vinculado y confirmado, si el servidor acredita su permiso vigente. Sin foto o permiso aparecen iniciales. No puedes aceptar por el titular ni publicarla.',
 'Mi Club → Eventos internos → Cartelera → KOMBAX Arena. La foto temporal no está habilitada para este entorno; la cartelera usa iniciales. La autorización del titular es independiente. No he cambiado nada.',
 'La foto de Arena privada requiere el titular adulto vinculado o Dirección/Secretaría autorizadas en el club y evento exactos. Esta identidad o contexto no permite esa gestión. No he abierto, enviado ni cambiado nada.'
 ],
 en:[
 'If the server authorizes your confirmed registration and you are the linked adult holder: My Club → Internal events → your registration → Photo in private Arena. Read and voluntarily accept the notice, choose an optional photo of yourself, review the local preview and press Upload. It is not published or copied from your sports record. You can withdraw without cancelling registration. Assist does not send photos or grant permission.',
 'The temporary private Arena photo is not enabled for this action. When available: My Club → Internal events → your confirmed registration → Photo in private Arena. Only an eligible adult holder chooses consent and upload; nothing has been sent.',
 'Only withdrawal is prepared: My Club → Internal events → your registration → Photo in private Arena → Withdraw consent, if the server allows your existing permission. This does not enable new photos. Nothing has changed.',
 'My Club → Internal events → Fight card → KOMBAX Arena. Only authorized club direction or administration can see the temporary photo provided by a linked, confirmed adult holder whose current consent the server verifies. Otherwise initials appear. You cannot accept on their behalf or publish it.',
 'My Club → Internal events → Fight card → KOMBAX Arena. Temporary photos are not enabled in this environment; the board shows initials. Holder consent is independent. Nothing has changed.',
 'Private Arena photos require the linked adult holder or authorized club direction/administration for the exact event. This identity or context does not allow that task. Nothing has been opened, sent or changed.'
 ],
 fr:[
 'Si le serveur autorise votre inscription confirmée et si vous êtes le titulaire adulte lié : Mon club → Événements internes → votre inscription → Photo dans l’Arena privée. Lisez et acceptez librement l’avis, choisissez une photo facultative de vous, vérifiez l’aperçu local et appuyez sur Envoyer. Elle n’est ni publiée ni copiée de votre fiche sportive. Le retrait n’annule pas l’inscription. Assist n’envoie pas de photo et ne donne pas d’autorisation.',
 'La photo temporaire dans l’Arena privée n’est pas activée pour cette opération. Lorsqu’elle sera disponible : Mon club → Événements internes → votre inscription confirmée → Photo dans l’Arena privée. Seul le titulaire adulte éligible choisit de l’autoriser et de l’envoyer. Rien n’a été envoyé.',
 'Seul le retrait est prévu : Mon club → Événements internes → votre inscription → Photo dans l’Arena privée → Retirer l’autorisation si le serveur permet votre consentement existant. Cela n’active pas de nouvelles photos. Rien n’a changé.',
 'Mon club → Événements internes → Carte des combats → KOMBAX Arena. Seules la direction et le secrétariat autorisés de l’événement voient la photo temporaire fournie par le titulaire adulte lié et confirmé, si le serveur valide son consentement actuel. Sinon, des initiales s’affichent. Vous ne pouvez ni accepter à sa place ni publier.',
 'Mon club → Événements internes → Carte des combats → KOMBAX Arena. Les photos temporaires ne sont pas activées ici ; les initiales restent visibles. Le consentement du titulaire est indépendant. Rien n’a changé.',
 'La photo dans l’Arena privée exige le titulaire adulte lié ou la direction/le secrétariat autorisés du club et de l’événement exacts. Cette identité ou ce contexte ne permet pas cette gestion. Rien n’a été ouvert, envoyé ou modifié.'
 ],
 de:[
 'Wenn der Server deine bestätigte Anmeldung berechtigt und du der verknüpfte erwachsene Inhaber bist: Mein Verein → Interne Veranstaltungen → deine Anmeldung → Foto in privater Arena. Lies den Hinweis, stimme freiwillig zu, wähle optional ein eigenes Foto, prüfe die lokale Vorschau und drücke Hochladen. Kein öffentliches Foto und keine Kopie aus dem Sportprofil. Du kannst die Erlaubnis ohne Abmeldung widerrufen. Assist sendet keine Fotos und vergibt keine Rechte.',
 'Das temporäre Foto in der privaten Arena ist für diesen Vorgang noch nicht aktiviert. Wenn verfügbar: Mein Verein → Interne Veranstaltungen → deine bestätigte Anmeldung → Foto in privater Arena. Nur der berechtigte erwachsene Inhaber entscheidet über Erlaubnis und Upload. Nichts wurde gesendet.',
 'Nur der Widerruf ist vorgesehen: Mein Verein → Interne Veranstaltungen → deine Anmeldung → Foto in privater Arena → Erlaubnis widerrufen, wenn der Server deine vorhandene Erlaubnis zulässt. Dadurch werden keine neuen Fotos aktiviert. Nichts wurde geändert.',
 'Mein Verein → Interne Veranstaltungen → Kampfkarte → KOMBAX Arena. Nur berechtigte Vereinsleitung und Verwaltung können das temporäre Foto des verknüpften, bestätigten Erwachsenen sehen, wenn der Server seine aktuelle Erlaubnis prüft. Sonst stehen Initialen. Du kannst nicht in seinem Namen zustimmen oder veröffentlichen.',
 'Mein Verein → Interne Veranstaltungen → Kampfkarte → KOMBAX Arena. Temporäre Fotos sind hier nicht aktiviert; Initialen bleiben sichtbar. Die Erlaubnis des Inhabers ist unabhängig. Nichts wurde geändert.',
 'Private Arena-Fotos erfordern den verknüpften erwachsenen Inhaber oder die berechtigte Vereinsleitung/Verwaltung des genauen Vereins und Events. Diese Identität oder dieser Kontext erlaubt die Aufgabe nicht. Nichts wurde geöffnet, gesendet oder geändert.'
 ],
 it:[
 'Se il server autorizza la tua iscrizione confermata e sei il titolare adulto collegato: Il mio club → Eventi interni → la tua iscrizione → Foto nell’Arena privata. Leggi e accetta volontariamente l’avviso, scegli una tua foto facoltativa, verifica l’anteprima locale e premi Carica. Non viene pubblicata né copiata dalla scheda sportiva. Puoi ritirarla senza annullare l’iscrizione. Assist non invia foto né concede permessi.',
 'La foto temporanea nell’Arena privata non è ancora abilitata per questa operazione. Quando disponibile: Il mio club → Eventi interni → la tua iscrizione confermata → Foto nell’Arena privata. Solo il titolare adulto idoneo sceglie autorizzazione e caricamento. Nulla è stato inviato.',
 'È prevista solo la revoca: Il mio club → Eventi interni → la tua iscrizione → Foto nell’Arena privata → Revoca autorizzazione se il server consente il tuo permesso esistente. Non abilita nuove foto. Nulla è cambiato.',
 'Il mio club → Eventi interni → Cartellone → KOMBAX Arena. Solo direzione e segreteria autorizzate possono vedere la foto temporanea fornita dal titolare adulto collegato e confermato, se il server verifica il consenso vigente. Altrimenti compaiono le iniziali. Non puoi accettare per lui né pubblicare.',
 'Il mio club → Eventi interni → Cartellone → KOMBAX Arena. Le foto temporanee non sono abilitate qui; si vedono le iniziali. Il consenso del titolare è indipendente. Nulla è cambiato.',
 'La foto nell’Arena privata richiede il titolare adulto collegato o direzione/segreteria autorizzate del club e dell’evento esatti. Questa identità o contesto non permette l’operazione. Nulla è stato aperto, inviato o modificato.'
 ],
 pt:[
 'Se o servidor autorizar a tua inscrição confirmada e fores o titular adulto associado: O meu clube → Eventos internos → a tua inscrição → Foto na Arena privada. Lê e aceita voluntariamente o aviso, escolhe uma foto própria opcional, verifica a pré-visualização local e carrega em Enviar. Não é publicada nem copiada da ficha desportiva. Podes retirar sem cancelar a inscrição. Assist não envia fotos nem concede permissões.',
 'A foto temporária na Arena privada ainda não está ativada para esta operação. Quando disponível: O meu clube → Eventos internos → a tua inscrição confirmada → Foto na Arena privada. Só o titular adulto elegível escolhe autorizar e enviar. Nada foi enviado.',
 'Só está prevista a retirada: O meu clube → Eventos internos → a tua inscrição → Foto na Arena privada → Retirar autorização se o servidor permitir o teu consentimento existente. Não ativa novas fotos. Nada mudou.',
 'O meu clube → Eventos internos → Cartaz de combates → KOMBAX Arena. Só direção e secretaria autorizadas veem a foto temporária fornecida pelo titular adulto associado e confirmado, se o servidor verificar o consentimento vigente. Caso contrário aparecem iniciais. Não podes aceitar pelo titular nem publicar.',
 'O meu clube → Eventos internos → Cartaz de combates → KOMBAX Arena. As fotos temporárias não estão ativadas neste ambiente; aparecem iniciais. O consentimento do titular é independente. Nada mudou.',
 'A foto na Arena privada exige o titular adulto associado ou direção/secretaria autorizadas do clube e evento exatos. Esta identidade ou contexto não permite a operação. Nada foi aberto, enviado ou alterado.'
 ],
 fil:[
 'Kung pinapayagan ng server ang iyong kumpirmadong rehistro at ikaw ang naka-link na adult holder: Aking Club → Mga panloob na event → iyong rehistro → Larawan sa pribadong Arena. Basahin at kusang tanggapin ang abiso, pumili ng opsyonal na sariling larawan, tingnan ang lokal na preview at pindutin ang I-upload. Hindi ito inilalathala o kinokopya mula sa sports record. Maaari mong bawiin nang hindi kinakansela ang rehistro. Hindi nagpapadala ng larawan o nagbibigay ng pahintulot ang Assist.',
 'Hindi pa pinapagana ang pansamantalang larawan sa pribadong Arena para sa gawaing ito. Kapag available: Aking Club → Mga panloob na event → iyong kumpirmadong rehistro → Larawan sa pribadong Arena. Tanging ang eligible na adult holder ang kusang pumapayag at nag-a-upload. Walang ipinadala.',
 'Pagbawi lang ang nakahanda: Aking Club → Mga panloob na event → iyong rehistro → Larawan sa pribadong Arena → Bawiin ang pahintulot kung pinapayagan ng server ang kasalukuyang pahintulot. Hindi nito pinapagana ang bagong larawan. Walang binago.',
 'Aking Club → Mga panloob na event → Fight card → KOMBAX Arena. Tanging awtorisadong direksyon at administrasyon ng club ang nakakakita ng pansamantalang larawan ng naka-link at kumpirmadong adult holder kung napatunayan ng server ang pahintulot. Kung wala, inisyal ang makikita. Hindi ka maaaring pumayag para sa kanya o maglathala.',
 'Aking Club → Mga panloob na event → Fight card → KOMBAX Arena. Hindi naka-enable ang pansamantalang larawan dito; inisyal ang makikita. Hiwalay ang pahintulot ng holder. Walang binago.',
 'Ang larawan sa pribadong Arena ay nangangailangan ng naka-link na adult holder o awtorisadong direksyon/administrasyon ng eksaktong club at event. Hindi pinapayagan ng identidad o kontekstong ito ang gawain. Walang binuksan, ipinadala o binago.'
 ],
 th:[
 'หากเซิร์ฟเวอร์อนุญาตการสมัครที่ยืนยันแล้ว และคุณเป็นเจ้าของบัญชีผู้ใหญ่ที่เชื่อมโยง: สโมสรของฉัน → กิจกรรมภายใน → การสมัครของคุณ → รูปใน Arena ส่วนตัว อ่านและยินยอมโดยสมัครใจ เลือกรูปของคุณเองหากต้องการ ตรวจตัวอย่างในเครื่องแล้วกดอัปโหลด ไม่เผยแพร่หรือคัดลอกจากประวัติกีฬา ถอนความยินยอมได้โดยไม่ยกเลิกการสมัคร Assist ไม่ส่งรูปหรือให้สิทธิ์',
 'รูปชั่วคราวใน Arena ส่วนตัวยังไม่เปิดใช้สำหรับการดำเนินการนี้ เมื่อพร้อม: สโมสรของฉัน → กิจกรรมภายใน → การสมัครที่ยืนยันแล้ว → รูปใน Arena ส่วนตัว เฉพาะเจ้าของบัญชีผู้ใหญ่ที่มีสิทธิ์เลือกยินยอมและอัปโหลด ไม่มีการส่งข้อมูล',
 'ขณะนี้รองรับเฉพาะการถอนความยินยอม: สโมสรของฉัน → กิจกรรมภายใน → การสมัครของคุณ → รูปใน Arena ส่วนตัว → ถอนความยินยอม หากเซิร์ฟเวอร์อนุญาตสิทธิ์เดิม ไม่เปิดให้เพิ่มรูปใหม่ ไม่มีการเปลี่ยนแปลง',
 'สโมสรของฉัน → กิจกรรมภายใน → รายการคู่แข่งขัน → KOMBAX Arena เฉพาะผู้บริหารและเจ้าหน้าที่สำนักงานที่ได้รับอนุญาตของกิจกรรมเห็นรูปชั่วคราวของเจ้าของบัญชีผู้ใหญ่ที่เชื่อมโยงและยืนยันแล้ว หากเซิร์ฟเวอร์ตรวจสอบความยินยอมปัจจุบัน มิฉะนั้นแสดงอักษรย่อ ไม่สามารถยินยอมแทนหรือเผยแพร่ได้',
 'สโมสรของฉัน → กิจกรรมภายใน → รายการคู่แข่งขัน → KOMBAX Arena รูปชั่วคราวยังไม่เปิดใช้ในสภาพแวดล้อมนี้ จะแสดงอักษรย่อ ความยินยอมของเจ้าของบัญชีแยกต่างหาก ไม่มีการเปลี่ยนแปลง',
 'รูปใน Arena ส่วนตัวต้องเป็นเจ้าของบัญชีผู้ใหญ่ที่เชื่อมโยงหรือผู้บริหาร/เจ้าหน้าที่สำนักงานที่ได้รับอนุญาตสำหรับสโมสรและกิจกรรมที่ตรงกัน ตัวตนหรือบริบทนี้ไม่อนุญาตให้ทำรายการ ไม่มีการเปิด ส่ง หรือเปลี่ยนแปลงข้อมูล'
 ]
};
export const arenaPortraitGuideLocales=Object.freeze(Object.keys(rows));
export const arenaPortraitGuideKeys=Object.freeze(keys);
export const arenaPortraitGuideCopy=(key,locale='es')=>(rows[locale]||rows.en)[keys.indexOf(key)]||'';
