// Dedicated localized copy for the shared Mensajería overview.
export const MESSAGING_OVERVIEW_COPY=Object.freeze({
  es:['Mensajería','Tus conversaciones en un solo lugar. Cada canal mantiene su propio acceso.'],
  ca:['Missatgeria','Les teves converses en un sol lloc. Cada canal manté el seu propi accés.'],
  en:['Messaging','Your conversations in one place. Each channel keeps its own access rules.'],
  fr:['Messagerie','Vos conversations au même endroit. Chaque canal conserve ses propres règles d’accès.'],
  de:['Nachrichten','Deine Gespräche an einem Ort. Jeder Kanal behält seine eigenen Zugangsregeln.'],
  it:['Messaggistica','Le tue conversazioni in un unico posto. Ogni canale mantiene le proprie regole di accesso.'],
  pt:['Mensagens','As tuas conversas num só lugar. Cada canal mantém as suas próprias regras de acesso.'],
  fil:['Mga Mensahe','Ang iyong mga usapan sa iisang lugar. May sariling mga tuntunin sa pag-access ang bawat channel.'],
  th:['ข้อความ','รวมการสนทนาไว้ในที่เดียว แต่ละช่องมีสิทธิ์การเข้าถึงของตนเอง']
});

const LEGACY_SHOWCASE=Object.freeze({
  es:'Conversaciones anteriores',ca:'Converses anteriors',en:'Previous conversations',
  fr:'Conversations précédentes',de:'Frühere Unterhaltungen',it:'Conversazioni precedenti',
  pt:'Conversas anteriores',fil:'Mga naunang usapan',th:'การสนทนาก่อนหน้า'
});
export const messagingLegacyLabel=locale=>LEGACY_SHOWCASE[String(locale).split('-')[0]]||LEGACY_SHOWCASE.en;
