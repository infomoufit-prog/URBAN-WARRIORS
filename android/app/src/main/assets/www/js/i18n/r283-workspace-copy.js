import {getLocale} from './index.js';
const names={es:{marks:'Marcas y organizaciones',clubs:'Gestión de clubes',family:'Familia y participantes',people:'Perfiles personales',title:'Elige tu espacio',lead:'Una cuenta, varios espacios. Abre el que necesites sin cerrar sesión.',none:'Aún no tienes espacios activos.',last:'Último espacio',active:'Espacio actual',discover:'Descubrir',manage:'Ver y gestionar mis perfiles',unavailable:'No pudimos comprobar qué perfiles están archivados. Usa la lista de gestión.',picker:'Cambiar de espacio',free:'Cuenta básica',profileClub:'Identidad pública de club',roleClub:'Área privada de club',cardTitle:'Editar mi carnet deportivo',cardPrivacy:'Puedes guardar el carnet en privado. Mostrarlo dentro de Kombax no lo publica en Google. Solo la federación emisora verifica su licencia.',cardVisibility:'Mostrar a usuarios con sesión (solo 18+)'},en:{marks:'Brands and organizations',clubs:'Club management',family:'Family and participants',people:'Personal profiles',title:'Choose a workspace',lead:'One account, several workspaces. Switch without signing out.',none:'No active workspaces yet.',last:'Last workspace',active:'Current workspace',discover:'Discover',manage:'View and manage my profiles',unavailable:'Archived status could not be verified. Use the management list.',picker:'Switch workspace',free:'Basic account',profileClub:'Public club identity',roleClub:'Private club workspace',cardTitle:'Edit my sports card',cardPrivacy:'Save your card privately. Showing it within Kombax does not publish it to Google. Only the issuing federation can verify a licence.',cardVisibility:'Show to signed-in users (18+ only)'}};
const types={marca:['Marca','Brand','brandMark'],federacion:['Federación','Federation','federation'],club:['Club','Club','club'],competidor:['Competidor','Competitor','fighter'],profesional:['Profesional','Professional','professional'],media:['Creador / Media','Creator / Media','sparkles'],espectador:['Espectador','Spectator','user']};
const isEs=()=>getLocale().startsWith('es');
// The member and guardian contexts are not interchangeable. Use localized group labels.
const contextualGroups=Object.freeze({
  es:{members:'Mis clubes · participante',family:'Mi familia · tutor'},
  en:{members:'My clubs · member',family:'My family · guardian'},
  fr:{members:'Mes clubs · membre',family:'Ma famille · tuteur'},
  pt:{members:'Meus clubes · membro',family:'Minha família · tutor'},
  it:{members:'I miei club · membro',family:'La mia famiglia · tutore'},
  de:{members:'Meine Vereine · Mitglied',family:'Meine Familie · Sorgeberechtigte'},
  th:{members:'สโมสรของฉัน · สมาชิก',family:'ครอบครัวของฉัน · ผู้ปกครอง'},
  fil:{members:'Aking mga club · miyembro',family:'Aking pamilya · tagapag-alaga'}
});
export const workspaceCopy=key=>contextualGroups[getLocale().split('-')[0]]?.[key]||contextualGroups.en[key]||(isEs()?names.es:names.en)[key]||key;
export const workspaceTypeMeta=type=>types[type]||['Perfil','Profile','identity'];
// Account management, distinct from a single active workspace.
const accountSpaceTitles=Object.freeze({es:'Mis espacios',en:'My spaces',fr:'Mes espaces',pt:'Meus espaços',it:'I miei spazi',de:'Meine Bereiche',th:'พื้นที่ของฉัน',fil:'Mga workspace ko'});
export const accountSpacesTitle=()=>accountSpaceTitles[getLocale().split('-')[0]]||accountSpaceTitles.en;

// Account Center: short, consistent words for all supported languages.
const accountCenterLabels=Object.freeze({
 es:['Inicio','Panel del club','Mi actividad personal','Gestionar mi cuenta','Mis perfiles públicos','Planes y facturación','Ampliar mi cuenta','Mis datos personales','Cerrar sesión','Identidades y vinculaciones','Solicitudes y verificaciones','Cuenta, seguridad y privacidad','Actividad y ayuda','Espectador','Mi cuenta KOMBAX'],
 en:['Home','Club dashboard','My personal activity','Manage my account','My public profiles','Plans and billing','Expand my account','My personal details','Sign out','Identities and memberships','Requests and verification','Account, security and privacy','Activity and help','Spectator','My KOMBAX account'],
 fr:['Accueil','Tableau de bord du club','Mon activité personnelle','Gérer mon compte','Mes profils publics','Offres et facturation','Développer mon compte','Mes données personnelles','Se déconnecter','Identités et affiliations','Demandes et vérifications','Compte, sécurité et confidentialité','Activité et aide','Spectateur','Mon compte KOMBAX'],
 pt:['Início','Painel do clube','Minha atividade pessoal','Gerir a minha conta','Meus perfis públicos','Planos e faturação','Expandir a minha conta','Meus dados pessoais','Terminar sessão','Identidades e vínculos','Pedidos e verificações','Conta, segurança e privacidade','Atividade e ajuda','Espectador','Minha conta KOMBAX'],
 it:['Home','Pannello del club','La mia attività personale','Gestisci il mio account','I miei profili pubblici','Piani e fatturazione','Amplia il mio account','I miei dati personali','Esci','Identità e affiliazioni','Richieste e verifiche','Account, sicurezza e privacy','Attività e aiuto','Spettatore','Il mio account KOMBAX'],
 de:['Start','Vereinsübersicht','Meine persönliche Aktivität','Mein Konto verwalten','Meine öffentlichen Profile','Tarife und Abrechnung','Mein Konto erweitern','Meine persönlichen Daten','Abmelden','Identitäten und Mitgliedschaften','Anfragen und Prüfungen','Konto, Sicherheit und Datenschutz','Aktivität und Hilfe','Zuschauer','Mein KOMBAX-Konto'],
 th:['หน้าแรก','แดชบอร์ดสโมสร','กิจกรรมส่วนตัวของฉัน','จัดการบัญชีของฉัน','โปรไฟล์สาธารณะของฉัน','แพ็กเกจและการเรียกเก็บเงิน','ขยายบัญชีของฉัน','ข้อมูลส่วนตัวของฉัน','ออกจากระบบ','ตัวตนและสมาชิกภาพ','คำขอและการยืนยัน','บัญชี ความปลอดภัย และความเป็นส่วนตัว','กิจกรรมและความช่วยเหลือ','ผู้ชม','บัญชี KOMBAX ของฉัน'],
 fil:['Home','Dashboard ng club','Aking personal na aktibidad','Pamahalaan ang aking account','Aking mga pampublikong profile','Mga plano at pagsingil','Palawakin ang aking account','Aking personal na detalye','Mag-sign out','Mga pagkakakilanlan at membership','Mga kahilingan at beripikasyon','Account, seguridad at privacy','Aktibidad at tulong','Manonood','Aking KOMBAX account']
});
const accountCenterKeys=['home','clubPanel','personalActivity','manage','publicProfiles','billing','expand','personalDetails','logout','identities','requests','security','activityHelp','spectator','account'];
const createIdentityLabels={es:'Crear identidad',en:'Create identity',fr:'Créer une identité',pt:'Criar identidade',it:'Crea identità',de:'Identität erstellen',th:'สร้างตัวตน',fil:'Gumawa ng pagkakakilanlan'};
export const accountCenterCopy=key=>key==='createIdentity'?(createIdentityLabels[getLocale().split('-')[0]]||createIdentityLabels.en):(accountCenterLabels[getLocale().split('-')[0]]||accountCenterLabels.en)[accountCenterKeys.indexOf(key)]||key;
