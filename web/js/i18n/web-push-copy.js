export const WEB_PUSH_SETTINGS_COPY={
 es:['Notificaciones push','Activar en este dispositivo','Desactivar en este dispositivo','Bloqueadas en el navegador; cambia el permiso en Ajustes.','No disponible todavía.','Activadas en este dispositivo.','No se pudo confirmar; inténtalo de nuevo.'],
 en:['Push notifications','Enable on this device','Disable on this device','Blocked by your browser; change permission in Settings.','Not available yet.','Enabled on this device.','Could not confirm; try again.'],
 fr:['Notifications push','Activer sur cet appareil','Désactiver sur cet appareil','Bloquées par le navigateur ; modifiez les autorisations.','Pas encore disponible.','Activées.','Impossible de confirmer. Réessayez.'],
 pt:['Notificações push','Ativar neste dispositivo','Desativar neste dispositivo','Bloqueadas no navegador; altere a permissão nas definições.','Ainda indisponível.','Ativadas.','Não foi possível confirmar; tente novamente.'],
 it:['Notifiche push','Attiva su questo dispositivo','Disattiva su questo dispositivo','Bloccate dal browser; modifica i permessi nelle impostazioni.','Non ancora disponibile.','Attivate.','Impossibile confermare; riprova.'],
 de:['Push-Mitteilungen','Auf diesem Gerät aktivieren','Auf diesem Gerät deaktivieren','Vom Browser blockiert; Berechtigung in den Einstellungen ändern.','Noch nicht verfügbar.','Aktiviert.','Bestätigung fehlgeschlagen; erneut versuchen.'],
 th:['การแจ้งเตือนแบบพุช','เปิดใช้งานบนอุปกรณ์นี้','ปิดใช้งานบนอุปกรณ์นี้','เบราว์เซอร์ปิดกั้น โปรดเปลี่ยนสิทธิ์ในการตั้งค่า','ยังไม่พร้อมใช้งาน','เปิดใช้งานแล้ว','ยืนยันไม่ได้ โปรดลองอีกครั้ง'],
 fil:['Mga push notification','I-on sa device na ito','I-off sa device na ito','Na-block ng browser; baguhin ang pahintulot sa Settings.','Hindi pa available.','Naka-on.','Hindi nakumpirma; subukan muli.']
};
export const WEB_PUSH_CATEGORY_COPY={
 es:['Cobros y pagos','Clases','Invitaciones','Seguridad','Mensajería','Eventos','Comunidad y comunicaciones','Otros avisos'],
 en:['Charges and payments','Classes','Invitations','Security','Messaging','Events','Community and announcements','Other alerts'],
 fr:['Frais et paiements','Cours','Invitations','Sécurité','Messagerie','Événements','Communauté et annonces','Autres alertes'],
 pt:['Cobranças e pagamentos','Aulas','Convites','Segurança','Mensagens','Eventos','Comunidade e avisos','Outros avisos'],
 it:['Quote e pagamenti','Lezioni','Inviti','Sicurezza','Messaggi','Eventi','Comunità e annunci','Altri avvisi'],
 de:['Beiträge und Zahlungen','Kurse','Einladungen','Sicherheit','Nachrichten','Veranstaltungen','Community und Mitteilungen','Andere Hinweise'],
 th:['ค่าใช้จ่ายและการชำระเงิน','คลาสเรียน','คำเชิญ','ความปลอดภัย','ข้อความ','กิจกรรม','ชุมชนและประกาศ','การแจ้งเตือนอื่น ๆ'],
 fil:['Mga singil at bayad','Mga klase','Mga imbitasyon','Seguridad','Mga mensahe','Mga kaganapan','Komunidad at mga anunsyo','Iba pang abiso']
};
export const WEB_PUSH_NOTICE_COPY={es:['Tienes mensajes nuevos en KOMBAX.','Tienes una nueva notificación en KOMBAX.'],en:['You have new messages in KOMBAX.','You have a new KOMBAX notification.'],fr:['Vous avez de nouveaux messages sur KOMBAX.','Vous avez une nouvelle notification KOMBAX.'],pt:['Tem novas mensagens no KOMBAX.','Tem uma nova notificação KOMBAX.'],it:['Hai nuovi messaggi in KOMBAX.','Hai una nuova notifica KOMBAX.'],de:['Du hast neue Nachrichten in KOMBAX.','Du hast eine neue KOMBAX-Mitteilung.'],th:['คุณมีข้อความใหม่ใน KOMBAX','คุณมีการแจ้งเตือนใหม่ใน KOMBAX'],fil:['May mga bagong mensahe ka sa KOMBAX.','May bagong abiso ka sa KOMBAX.']};
export function webPushNoticeCopy(locale,kind='notice'){return (WEB_PUSH_NOTICE_COPY[locale]||WEB_PUSH_NOTICE_COPY.es)[kind==='message'?0:1];}
