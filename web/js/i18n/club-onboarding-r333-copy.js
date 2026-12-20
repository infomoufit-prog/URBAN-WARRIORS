// Exact reviewed copy for club onboarding, invitation feedback and activation states.
const locales=['es','en','fr','pt','it','de','th','fil'];
const rows=[
  [
    "No se ha enviado el correo. El proveedor de correo no está configurado. [email_not_configured]",
    "Email was not sent. The email provider is not configured. [email_not_configured]",
    "L’e-mail n’a pas été envoyé. Le fournisseur de messagerie n’est pas configuré. [email_not_configured]",
    "O e-mail não foi enviado. O fornecedor de e-mail não está configurado. [email_not_configured]",
    "L’e-mail non è stata inviata. Il provider di posta non è configurato. [email_not_configured]",
    "Die E-Mail wurde nicht gesendet. Der E-Mail-Anbieter ist nicht konfiguriert. [email_not_configured]",
    "ยังไม่ได้ส่งอีเมล เนื่องจากยังไม่ได้ตั้งค่าผู้ให้บริการอีเมล [email_not_configured]",
    "Hindi naipadala ang email. Hindi naka-configure ang email provider. [email_not_configured]"
  ],
  [
    "No se ha enviado el correo. Falta configurar el seguimiento seguro. [tracking_not_configured]",
    "Email was not sent. Secure tracking must be configured. [tracking_not_configured]",
    "L’e-mail n’a pas été envoyé. Le suivi sécurisé doit être configuré. [tracking_not_configured]",
    "O e-mail não foi enviado. É necessário configurar o acompanhamento seguro. [tracking_not_configured]",
    "L’e-mail non è stata inviata. Il tracciamento sicuro deve essere configurato. [tracking_not_configured]",
    "Die E-Mail wurde nicht gesendet. Die sichere Nachverfolgung muss konfiguriert werden. [tracking_not_configured]",
    "ยังไม่ได้ส่งอีเมล ต้องตั้งค่าการติดตามที่ปลอดภัย [tracking_not_configured]",
    "Hindi naipadala ang email. Kailangang i-configure ang ligtas na pagsubaybay. [tracking_not_configured]"
  ],
  [
    "No se ha iniciado el envío: el seguimiento seguro no está disponible. Revisa la invitación antes de reenviar. [tracking_unavailable]",
    "Sending did not start: secure tracking is unavailable. Review the invitation before resending. [tracking_unavailable]",
    "L’envoi n’a pas démarré : le suivi sécurisé est indisponible. Vérifiez l’invitation avant de la renvoyer. [tracking_unavailable]",
    "O envio não começou: o acompanhamento seguro está indisponível. Reveja o convite antes de reenviar. [tracking_unavailable]",
    "L’invio non è iniziato: il tracciamento sicuro non è disponibile. Verifica l’invito prima di reinviarlo. [tracking_unavailable]",
    "Der Versand wurde nicht gestartet: Die sichere Nachverfolgung ist nicht verfügbar. Prüfe die Einladung vor dem erneuten Versand. [tracking_unavailable]",
    "ยังไม่ได้เริ่มส่ง เนื่องจากระบบติดตามที่ปลอดภัยไม่พร้อมใช้งาน ตรวจสอบคำเชิญก่อนส่งอีกครั้ง [tracking_unavailable]",
    "Hindi nagsimula ang pagpapadala: hindi magagamit ang ligtas na pagsubaybay. Suriin ang imbitasyon bago ipadala muli. [tracking_unavailable]"
  ],
  [
    "No se ha enviado el correo. El enlace de acceso no está configurado. [web_not_configured]",
    "Email was not sent. The access link is not configured. [web_not_configured]",
    "L’e-mail n’a pas été envoyé. Le lien d’accès n’est pas configuré. [web_not_configured]",
    "O e-mail não foi enviado. A ligação de acesso não está configurada. [web_not_configured]",
    "L’e-mail non è stata inviata. Il link di accesso non è configurato. [web_not_configured]",
    "Die E-Mail wurde nicht gesendet. Der Zugangslink ist nicht konfiguriert. [web_not_configured]",
    "ยังไม่ได้ส่งอีเมล เนื่องจากยังไม่ได้ตั้งค่าลิงก์เข้าใช้งาน [web_not_configured]",
    "Hindi naipadala ang email. Hindi naka-configure ang link sa pag-access. [web_not_configured]"
  ],
  [
    "No se ha enviado el correo. El servicio de invitaciones no está configurado. [backend_not_configured]",
    "Email was not sent. The invitation service is not configured. [backend_not_configured]",
    "L’e-mail n’a pas été envoyé. Le service d’invitations n’est pas configuré. [backend_not_configured]",
    "O e-mail não foi enviado. O serviço de convites não está configurado. [backend_not_configured]",
    "L’e-mail non è stata inviata. Il servizio di inviti non è configurato. [backend_not_configured]",
    "Die E-Mail wurde nicht gesendet. Der Einladungsdienst ist nicht konfiguriert. [backend_not_configured]",
    "ยังไม่ได้ส่งอีเมล เนื่องจากยังไม่ได้ตั้งค่าบริการคำเชิญ [backend_not_configured]",
    "Hindi naipadala ang email. Hindi naka-configure ang serbisyo ng imbitasyon. [backend_not_configured]"
  ],
  [
    "El envío no está confirmado. No reenvíes hasta revisar el historial.",
    "Sending is unconfirmed. Do not resend until you review the history.",
    "L’envoi n’est pas confirmé. Ne renvoyez rien avant de consulter l’historique.",
    "O envio não está confirmado. Não reenvie antes de consultar o histórico.",
    "L’invio non è confermato. Non reinviare prima di controllare la cronologia.",
    "Der Versand ist nicht bestätigt. Prüfe den Verlauf, bevor du erneut sendest.",
    "ยังไม่ยืนยันการส่ง อย่าส่งซ้ำจนกว่าจะตรวจสอบประวัติ",
    "Hindi pa kumpirmado ang pagpapadala. Huwag ipadala muli bago suriin ang kasaysayan."
  ],
  [
    "La invitación ha caducado. Crea una nueva desde el listado.",
    "The invitation has expired. Create a new one from the list.",
    "L’invitation a expiré. Créez-en une nouvelle depuis la liste.",
    "O convite expirou. Crie um novo a partir da lista.",
    "L’invito è scaduto. Creane uno nuovo dall’elenco.",
    "Die Einladung ist abgelaufen. Erstelle eine neue aus der Liste.",
    "คำเชิญหมดอายุแล้ว สร้างคำเชิญใหม่จากรายการ",
    "Nag-expire na ang imbitasyon. Gumawa ng bago mula sa listahan."
  ],
  [
    "La invitación ya no está pendiente. Actualiza el listado.",
    "The invitation is no longer pending. Refresh the list.",
    "L’invitation n’est plus en attente. Actualisez la liste.",
    "O convite já não está pendente. Atualize a lista.",
    "L’invito non è più in sospeso. Aggiorna l’elenco.",
    "Die Einladung ist nicht mehr offen. Aktualisiere die Liste.",
    "คำเชิญไม่ได้อยู่ในสถานะรอดำเนินการแล้ว รีเฟรชรายการ",
    "Hindi na nakabinbin ang imbitasyon. I-refresh ang listahan."
  ],
  [
    "El intento anterior fue rechazado. Confirma el reenvío desde el listado.",
    "The previous attempt was rejected. Confirm resending from the list.",
    "La tentative précédente a été rejetée. Confirmez le renvoi depuis la liste.",
    "A tentativa anterior foi rejeitada. Confirme o reenvio na lista.",
    "Il tentativo precedente è stato rifiutato. Conferma il reinvio dall’elenco.",
    "Der vorherige Versuch wurde abgelehnt. Bestätige den erneuten Versand in der Liste.",
    "การส่งครั้งก่อนถูกปฏิเสธ ยืนยันการส่งซ้ำจากรายการ",
    "Tinanggihan ang nakaraang pagsubok. Kumpirmahin ang muling pagpapadala mula sa listahan."
  ],
  [
    "Espera dos minutos antes de volver a reenviar.",
    "Wait two minutes before resending.",
    "Attendez deux minutes avant de renvoyer.",
    "Aguarde dois minutos antes de reenviar.",
    "Attendi due minuti prima di reinviare.",
    "Warte zwei Minuten, bevor du erneut sendest.",
    "รอสองนาทีก่อนส่งอีกครั้ง",
    "Maghintay ng dalawang minuto bago ipadala muli."
  ],
  [
    "El proveedor rechazó el correo. Revisa el destinatario y el estado antes de reenviar.",
    "The provider rejected the email. Review the recipient and status before resending.",
    "Le fournisseur a rejeté l’e-mail. Vérifiez le destinataire et le statut avant de le renvoyer.",
    "O fornecedor rejeitou o e-mail. Reveja o destinatário e o estado antes de reenviar.",
    "Il provider ha rifiutato l’e-mail. Verifica il destinatario e lo stato prima di reinviare.",
    "Der Anbieter hat die E-Mail abgelehnt. Prüfe Empfänger und Status vor dem erneuten Versand.",
    "ผู้ให้บริการปฏิเสธอีเมล ตรวจสอบผู้รับและสถานะก่อนส่งซ้ำ",
    "Tinanggihan ng provider ang email. Suriin ang tatanggap at katayuan bago ipadala muli."
  ],
  [
    "No tienes permiso para enviar esta invitación desde el espacio actual.",
    "You do not have permission to send this invitation from the current workspace.",
    "Vous n’avez pas l’autorisation d’envoyer cette invitation depuis cet espace.",
    "Não tem permissão para enviar este convite a partir do espaço atual.",
    "Non hai il permesso di inviare questo invito dallo spazio attuale.",
    "Du hast keine Berechtigung, diese Einladung aus dem aktuellen Bereich zu senden.",
    "คุณไม่มีสิทธิ์ส่งคำเชิญนี้จากพื้นที่ปัจจุบัน",
    "Wala kang pahintulot na ipadala ang imbitasyong ito mula sa kasalukuyang workspace."
  ],
  [
    "Acceso activo",
    "Active access",
    "Accès actif",
    "Acesso ativo",
    "Accesso attivo",
    "Aktiver Zugang",
    "เปิดใช้งานการเข้าถึงแล้ว",
    "Aktibo ang access"
  ],
  [
    "Pendiente de correo de acceso",
    "Access email pending",
    "E-mail d’accès en attente",
    "E-mail de acesso pendente",
    "E-mail di accesso in sospeso",
    "Zugangs-E-Mail ausstehend",
    "รออีเมลสำหรับเข้าใช้งาน",
    "Nakabinbin ang email para sa access"
  ],
  [
    "Pendiente de alta en KOMBAX",
    "KOMBAX activation pending",
    "Activation KOMBAX en attente",
    "Ativação KOMBAX pendente",
    "Attivazione KOMBAX in sospeso",
    "KOMBAX-Aktivierung ausstehend",
    "รอเปิดใช้งาน KOMBAX",
    "Nakabinbin ang pag-activate sa KOMBAX"
  ],
  [
    "Invitación pendiente de aceptación",
    "Invitation awaiting acceptance",
    "Invitation en attente d’acceptation",
    "Convite a aguardar aceitação",
    "Invito in attesa di accettazione",
    "Einladung wartet auf Annahme",
    "คำเชิญรอการตอบรับ",
    "Naghihintay ng pagtanggap ang imbitasyon"
  ],
  [
    "Estado de acceso sin confirmar",
    "Access status unconfirmed",
    "Statut d’accès non confirmé",
    "Estado de acesso não confirmado",
    "Stato di accesso non confermato",
    "Zugangsstatus unbestätigt",
    "ยังไม่ยืนยันสถานะการเข้าถึง",
    "Hindi pa kumpirmado ang katayuan ng access"
  ],
  [
    "Completa el correo desde la ficha del alumno.",
    "Complete the email in the pupil’s record.",
    "Renseignez l’e-mail dans la fiche de l’élève.",
    "Preencha o e-mail na ficha do aluno.",
    "Completa l’e-mail nella scheda dell’allievo.",
    "Ergänze die E-Mail in der Schülerakte.",
    "กรอกอีเมลในข้อมูลประวัติผู้เรียน",
    "Kumpletuhin ang email sa rekord ng mag-aaral."
  ],
  [
    "Revisa la invitación desde esta solicitud.",
    "Review the invitation from this application.",
    "Vérifiez l’invitation depuis cette demande.",
    "Reveja o convite a partir deste pedido.",
    "Verifica l’invito da questa richiesta.",
    "Prüfe die Einladung direkt in diesem Antrag.",
    "ตรวจสอบคำเชิญจากคำขอนี้",
    "Suriin ang imbitasyon mula sa kahilingang ito."
  ],
  [
    "Acceso KOMBAX:",
    "KOMBAX access:",
    "Accès KOMBAX :",
    "Acesso KOMBAX:",
    "Accesso KOMBAX:",
    "KOMBAX-Zugang:",
    "การเข้าถึง KOMBAX:",
    "Access sa KOMBAX:"
  ],
  [
    "Preinscripción aprobada. Revisa el destinatario antes de enviar la invitación.",
    "Application approved. Review the recipient before sending the invitation.",
    "Préinscription approuvée. Vérifiez le destinataire avant d’envoyer l’invitation.",
    "Pré-inscrição aprovada. Reveja o destinatário antes de enviar o convite.",
    "Preiscrizione approvata. Verifica il destinatario prima di inviare l’invito.",
    "Voranmeldung genehmigt. Prüfe den Empfänger vor dem Versand der Einladung.",
    "อนุมัติการสมัครเบื้องต้นแล้ว ตรวจสอบผู้รับก่อนส่งคำเชิญ",
    "Naaprubahan ang paunang pagpaparehistro. Suriin ang tatanggap bago ipadala ang imbitasyon."
  ],
  [
    "Revisar invitación",
    "Review invitation",
    "Vérifier l’invitation",
    "Rever convite",
    "Verifica invito",
    "Einladung prüfen",
    "ตรวจสอบคำเชิญ",
    "Suriin ang imbitasyon"
  ]
];
const bySource=new Map(rows.map(row=>[row[0],row]));
export function localizeClubOnboardingR333(value,locale){
 const lang=String(locale||'es').split('-')[0],i=locales.indexOf(lang);
 if(i<=0)return null;
 const exact=bySource.get(value);if(exact)return exact[i];
 if(value.startsWith('Acceso KOMBAX: ')){
  const parts=value.slice('Acceso KOMBAX: '.length).split(' · ');
  if(parts.every(part=>bySource.has(part)))return bySource.get('Acceso KOMBAX:')[i]+' '+parts.map(part=>bySource.get(part)[i]).join(' · ');
 }
 return null;
}
