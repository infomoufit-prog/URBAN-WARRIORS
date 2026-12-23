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
