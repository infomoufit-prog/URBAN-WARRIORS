const translations=Object.freeze({
 imageLabel:["Imagen privada (JPEG, PNG o WebP; máximo 2 MB)", "Private image (JPEG, PNG or WebP; up to 2 MB)", "Imatge privada (JPEG, PNG o WebP; màxim 2 MB)"],
 imageSend:["Enviar imagen", "Send image", "Envia la imatge"],
 imageInvalid:["Selecciona una imagen válida de hasta 2 MB.", "Select a valid image up to 2 MB.", "Selecciona una imatge vàlida de fins a 2 MB."],
 imageSent:["Imagen enviada.", "Image sent.", "Imatge enviada."],
 imageRetry:["No se confirmó el envío. Puedes reintentar la misma imagen.", "Sending was not confirmed. You can retry the same image.", "No s’ha confirmat l’enviament. Pots tornar a enviar la mateixa imatge."],
 imageAlt:["Imagen privada del grupo", "Private group image", "Imatge privada del grup"],
 alertSettings:["Sonido y vibración", "Sound and vibration", "So i vibració"],
 alertSound:["Sonido", "Sound", "So"],
 alertVibration:["Vibración", "Vibration", "Vibració"],
 alertTest:["Probar aviso", "Test alert", "Prova l’avís"],
 alertScope:["Avisos en este dispositivo mientras tienes el chat abierto.", "Alerts on this device while the chat is open.", "Avisos en aquest dispositiu mentre tens el xat obert."],
 alertNoDevice:["Este dispositivo no ofrece esa opción.", "This device does not offer that option.", "Aquest dispositiu no ofereix aquesta opció."],
 alertMuted:["El grupo está silenciado.", "The group is muted.", "El grup està silenciat."],
 alertRan:["Se solicitó el aviso en este dispositivo.", "The alert was requested on this device.", "S’ha sol·licitat l’avís en aquest dispositiu."],
 alertNothing:["Activa sonido o vibración para probar el aviso.", "Enable sound or vibration to test the alert.", "Activa el so o la vibració per provar l’avís."],
 alertMute:["Silenciar grupo", "Mute group", "Silencia el grup"],
 alertUnmute:["Activar avisos del grupo", "Unmute group", "Activa els avisos del grup"],
 alertPermission:["Permitir notificaciones en el móvil", "Allow mobile notifications", "Permet les notificacions al mòbil"],
 alertPermissionNote:["Aceptar el permiso no activa por sí solo los avisos de grupos con la app cerrada.", "Permission alone does not enable group alerts when the app is closed.", "Acceptar el permís no activa per si sol els avisos de grup amb l’app tancada."],
 alertPermissionBlocked:["Revisa el permiso de notificaciones en los ajustes de tu dispositivo.", "Check notification permissions in your device settings.", "Revisa el permís de notificacions als ajustos del dispositiu."],
 privateNew:["Crear grupo privado", "Create private group", "Crea un grup privat"],
 privateManage:["Gestionar integrantes", "Manage members", "Gestiona els integrants"],
 privateExplain:["Solo quien crea el grupo y las personas que acepten la invitación podrán ver el chat.", "Only the group creator and invited members who accept can see the chat.", "Només qui crea el grup i les persones que acceptin la invitació poden veure el xat."],
 privateSearch:["Buscar miembros o equipo del club", "Search club members or staff", "Cerca membres o equip del club"],
 privateEmpty:["No hay resultados para esta búsqueda.", "No results match this search.", "No hi ha resultats per a aquesta cerca."],
 privateStaff:["Equipo", "Staff", "Equip"],
 privateMember:["Miembro", "Member", "Membre"],
 privateSelected:["Seleccionados", "Selected", "Seleccionats"],
 privateMaximum:["Puedes seleccionar hasta 25 personas.", "You can select up to 25 people.", "Pots seleccionar fins a 25 persones."],
 privateBlocked:["Personas bloqueadas", "Blocked members", "Persones bloquejades"],
 privateUnblock:["Desbloquear", "Unblock", "Desbloqueja"],
 privateBlockEmpty:["No has bloqueado a nadie en este club.", "You have not blocked anyone in this club.", "No has bloquejat ningú en aquest club."],
 privateBlockScope:["Al bloquear, dejaréis de ver vuestros mensajes en los grupos de este club. Puedes deshacerlo en Personas bloqueadas.", "Blocking hides your messages from each other in this club's groups. You can undo it under Blocked members.", "En bloquejar deixareu de veure els vostres missatges als grups del club. Pots desfer-ho a Persones bloquejades."],
 privateInvitations:["Invitaciones de grupo", "Group invitations", "Invitacions de grup"],
 privateAccept:["Aceptar invitación", "Accept invitation", "Accepta la invitació"],
 privateDecline:["Rechazar invitación", "Decline invitation", "Rebutja la invitació"],
 privateInvite:["Invitar", "Invite", "Convida"],
 privateRemove:["Retirar acceso", "Remove access", "Retira l’accés"],
 privateNoName:["Miembro del club", "Club member", "Membre del club"],
 privateConfirmRemove:["¿Retirar el acceso de esta persona al grupo?", "Remove this person’s access to the group?", "Vols retirar l’accés d’aquesta persona al grup?"],
 clubWide:["Crear grupo para todo el club", "Create a group for the entire club", "Crea un grup per a tot el club"],
 title:['Grupos y avisos','Groups and announcements','Grups i avisos'],
 subtitle:['Un espacio privado para coordinar a tu club.','A private space for your club to coordinate.','Un espai privat per coordinar el teu club.'],
 back:['Volver a Comunidad','Back to Community','Tornar a Comunitat'],
 unavailable:['Este club no tiene Grupos y avisos disponible.','Groups and announcements is unavailable for this club.','Aquest club no té Grups i avisos disponible.'],
 notices:['Avisos oficiales','Official announcements','Avisos oficials'],groups:['Grupos','Groups','Grups'],
 noticeNew:['Preparar canal de avisos','Set up announcements','Prepara el canal d’avisos'],
 newGroup:['Crear grupo del club','Create a club group','Crea un grup del club'],
 roomName:['Nombre del grupo','Group name','Nom del grup'],none:['Todavía no hay conversaciones.','No conversations yet.','Encara no hi ha converses.'],
 empty:['Todavía no hay mensajes.','No messages yet.','Encara no hi ha missatges.'],
 reload:['Actualizar','Refresh','Actualitza'],send:['Enviar','Send','Envia'], compose:['Escribe un mensaje','Write a message','Escriu un missatge'],
 fail:['No se pudo completar. Vuelve a intentarlo.','Could not complete the action. Try again.','No s’ha pogut completar. Torna-ho a provar.'],
 like:['Me gusta','Like','M’agrada'],unlike:['Quitar me gusta','Remove like','Treu M’agrada'],reply:['Responder','Reply','Respon'],
 replying:['Respuesta a un mensaje','Replying to a message','Resposta a un missatge'],cancel:['Cancelar','Cancel','Cancel·la'],
 report:['Denunciar','Report','Denuncia'],block:['Bloquear','Block','Bloqueja'],done:['Acción guardada.','Action saved.','Acció desada.'],
 readonly:['Solo el equipo autorizado puede publicar aquí.','Only authorized staff can publish here.','Només l’equip autoritzat hi pot publicar.'],
 archive:['Archivado','Archived','Arxivat'],older:['Cargar anteriores','Load older messages','Carrega els anteriors'],
 reason:['Motivo de denuncia','Reason for reporting','Motiu de denúncia'],more:['Opciones','Options','Opcions'],
 confirmBlock:['¿Bloquear este perfil en los chats de este club?','Block this profile in this club’s chats?','Vols bloquejar aquest perfil als xats del club?'],
 reasons:['Acoso|Amenaza|Riesgo para menores|Privacidad|Spam|Otro','Harassment|Threat|Risk to children|Privacy|Spam|Other','Assetjament|Amenaça|Risc per a menors|Privadesa|Spam|Altre']
});
const extended=Object.freeze({
  "title": [
    "Groupes et annonces",
    "Grupos e avisos",
    "Gruppi e avvisi",
    "Gruppen und Mitteilungen",
    "กลุ่มและประกาศ",
    "Mga grupo at anunsyo"
  ],
  "subtitle": [
    "Un espace privé pour coordonner votre club.",
    "Um espaço privado para coordenar o seu clube.",
    "Uno spazio privato per coordinare il tuo club.",
    "Ein privater Bereich zur Koordination deines Vereins.",
    "พื้นที่ส่วนตัวสำหรับประสานงานในสโมสร",
    "Pribadong lugar para sa koordinasyon ng iyong club."
  ],
  "back": [
    "Retour à la communauté",
    "Voltar à comunidade",
    "Torna alla community",
    "Zurück zur Community",
    "กลับไปที่ชุมชน",
    "Bumalik sa komunidad"
  ],
  "unavailable": [
    "Les groupes et annonces ne sont pas disponibles pour ce club.",
    "Os grupos e avisos não estão disponíveis para este clube.",
    "Gruppi e avvisi non sono disponibili per questo club.",
    "Für diesen Verein sind Gruppen und Mitteilungen nicht verfügbar.",
    "สโมสรนี้ยังใช้กลุ่มและประกาศไม่ได้",
    "Hindi available ang mga grupo at anunsyo para sa club na ito."
  ],
  "notices": [
    "Annonces officielles",
    "Avisos oficiais",
    "Avvisi ufficiali",
    "Offizielle Mitteilungen",
    "ประกาศอย่างเป็นทางการ",
    "Mga opisyal na anunsyo"
  ],
  "groups": [
    "Groupes",
    "Grupos",
    "Gruppi",
    "Gruppen",
    "กลุ่ม",
    "Mga grupo"
  ],
  "noticeNew": [
    "Configurer les annonces",
    "Configurar os avisos",
    "Configura gli avvisi",
    "Mitteilungskanal einrichten",
    "ตั้งค่าช่องประกาศ",
    "I-set up ang mga anunsyo"
  ],
  "newGroup": [
    "Créer un groupe du club",
    "Criar um grupo do clube",
    "Crea un gruppo del club",
    "Vereinsgruppe erstellen",
    "สร้างกลุ่มของสโมสร",
    "Gumawa ng grupo ng club"
  ],
  "roomName": [
    "Nom du groupe",
    "Nome do grupo",
    "Nome del gruppo",
    "Gruppenname",
    "ชื่อกลุ่ม",
    "Pangalan ng grupo"
  ],
  "none": [
    "Aucune conversation pour le moment.",
    "Ainda não há conversas.",
    "Non ci sono ancora conversazioni.",
    "Noch keine Unterhaltungen.",
    "ยังไม่มีการสนทนา",
    "Wala pang mga pag-uusap."
  ],
  "empty": [
    "Aucun message pour le moment.",
    "Ainda não há mensagens.",
    "Non ci sono ancora messaggi.",
    "Noch keine Nachrichten.",
    "ยังไม่มีข้อความ",
    "Wala pang mga mensahe."
  ],
  "reload": [
    "Actualiser",
    "Atualizar",
    "Aggiorna",
    "Aktualisieren",
    "รีเฟรช",
    "I-refresh"
  ],
  "send": [
    "Envoyer",
    "Enviar",
    "Invia",
    "Senden",
    "ส่ง",
    "Ipadala"
  ],
  "compose": [
    "Écrire un message",
    "Escreva uma mensagem",
    "Scrivi un messaggio",
    "Schreibe eine Nachricht",
    "เขียนข้อความ",
    "Sumulat ng mensahe"
  ],
  "fail": [
    "Action impossible. Réessayez.",
    "Não foi possível concluir. Tente novamente.",
    "Impossibile completare l’azione. Riprova.",
    "Aktion fehlgeschlagen. Versuche es erneut.",
    "ดำเนินการไม่สำเร็จ โปรดลองอีกครั้ง",
    "Hindi makumpleto. Subukan muli."
  ],
  "like": [
    "J’aime",
    "Gosto",
    "Mi piace",
    "Gefällt mir",
    "ถูกใจ",
    "I-like"
  ],
  "unlike": [
    "Retirer la mention J’aime",
    "Remover o gosto",
    "Rimuovi Mi piace",
    "Gefällt mir entfernen",
    "เลิกถูกใจ",
    "Alisin ang like"
  ],
  "reply": [
    "Répondre",
    "Responder",
    "Rispondi",
    "Antworten",
    "ตอบกลับ",
    "Sumagot"
  ],
  "replying": [
    "Réponse à un message",
    "Resposta a uma mensagem",
    "Risposta a un messaggio",
    "Antwort auf eine Nachricht",
    "ตอบกลับข้อความ",
    "Sumasagot sa mensahe"
  ],
  "cancel": [
    "Annuler",
    "Cancelar",
    "Annulla",
    "Abbrechen",
    "ยกเลิก",
    "Kanselahin"
  ],
  "report": [
    "Signaler",
    "Denunciar",
    "Segnala",
    "Melden",
    "รายงาน",
    "I-report"
  ],
  "block": [
    "Bloquer",
    "Bloquear",
    "Blocca",
    "Blockieren",
    "บล็อก",
    "I-block"
  ],
  "done": [
    "Action enregistrée.",
    "Ação guardada.",
    "Azione salvata.",
    "Aktion gespeichert.",
    "บันทึกการดำเนินการแล้ว",
    "Na-save ang pagkilos."
  ],
  "readonly": [
    "Seuls les membres autorisés de l’équipe peuvent publier ici.",
    "Apenas a equipa autorizada pode publicar aqui.",
    "Solo il personale autorizzato può pubblicare qui.",
    "Hier darf nur das befugte Team Beiträge veröffentlichen.",
    "เฉพาะทีมที่ได้รับอนุญาตเท่านั้นที่โพสต์ที่นี่ได้",
    "Ang awtorisadong team lang ang makakapag-post dito."
  ],
  "archive": [
    "Archivé",
    "Arquivado",
    "Archiviato",
    "Archiviert",
    "เก็บถาวรแล้ว",
    "Na-archive"
  ],
  "older": [
    "Charger les messages précédents",
    "Carregar mensagens anteriores",
    "Carica messaggi precedenti",
    "Ältere Nachrichten laden",
    "โหลดข้อความก่อนหน้า",
    "I-load ang mas lumang mga mensahe"
  ],
  "reason": [
    "Motif du signalement",
    "Motivo da denúncia",
    "Motivo della segnalazione",
    "Grund für die Meldung",
    "เหตุผลในการรายงาน",
    "Dahilan ng pag-report"
  ],
  "more": [
    "Options",
    "Opções",
    "Opzioni",
    "Optionen",
    "ตัวเลือก",
    "Mga opsyon"
  ],
  "confirmBlock": [
    "Bloquer ce profil dans les conversations de ce club ?",
    "Bloquear este perfil nas conversas deste clube?",
    "Bloccare questo profilo nelle chat di questo club?",
    "Dieses Profil in den Chats dieses Vereins blockieren?",
    "บล็อกโปรไฟล์นี้ในแชตของสโมสรนี้หรือไม่",
    "I-block ang profile na ito sa mga chat ng club na ito?"
  ],
  "reasons": [
    "Harcèlement|Menace|Risque pour les mineurs|Confidentialité|Spam|Autre",
    "Assédio|Ameaça|Risco para menores|Privacidade|Spam|Outro",
    "Molestie|Minaccia|Rischio per minori|Privacy|Spam|Altro",
    "Belästigung|Drohung|Gefährdung Minderjähriger|Privatsphäre|Spam|Sonstiges",
    "การคุกคาม|การข่มขู่|ความเสี่ยงต่อผู้เยาว์|ความเป็นส่วนตัว|สแปม|อื่น ๆ",
    "Panliligalig|Banta|Panganib sa mga menor de edad|Privacy|Spam|Iba pa"
  ]
});
const base=['es','en','ca'],extra=['fr','pt','it','de','th','fil'];
export const clubGroupReportReasons=Object.freeze(['acoso','amenaza','menores','privacidad','spam','otro']);
export const clubGroupCopyKeys=Object.freeze(Object.keys(translations));
export function clubGroupsCopy(key,language){
 const locale=String(language??'').toLowerCase().split('-')[0];
 const baseIndex=base.indexOf(locale),extraIndex=extra.indexOf(locale);
 return (baseIndex>=0?translations[key]?.[baseIndex]:extended[key]?.[extraIndex])??translations[key]?.[1]??'';
}

