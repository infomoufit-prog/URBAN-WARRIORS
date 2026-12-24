import {getLocale} from './index.js';
const copy=Object.freeze({
 es:['Todo KOMBAX','Solo mi club','No se pudo cargar el feed de este club. No se mostrarán publicaciones de otras identidades.','Sin publicaciones visibles en este club.'],
 en:['All KOMBAX','My club only','The club feed could not be loaded. Posts from other identities will not be shown.','No visible posts in this club.'],
 fr:['Tout KOMBAX','Mon club uniquement','Impossible de charger le fil du club. Les publications des autres identités ne seront pas affichées.','Aucune publication visible dans ce club.'],
 pt:['Todo KOMBAX','Só o meu clube','Não foi possível carregar o feed do clube. Não serão mostradas publicações de outras identidades.','Sem publicações visíveis neste clube.'],
 it:['Tutto KOMBAX','Solo il mio club','Impossibile caricare il feed del club. I post di altre identità non verranno mostrati.','Nessun post visibile in questo club.'],
 de:['Ganz KOMBAX','Nur mein Verein','Der Vereinsfeed konnte nicht geladen werden. Beiträge anderer Identitäten werden nicht angezeigt.','Keine sichtbaren Beiträge in diesem Verein.'],
 th:['KOMBAX ทั้งหมด','เฉพาะสโมสรของฉัน','ไม่สามารถโหลดฟีดของสโมสรได้ จะไม่แสดงโพสต์จากตัวตนอื่น','ไม่มีโพสต์ที่มองเห็นได้ในสโมสรนี้'],
 fil:['Lahat ng KOMBAX','Club ko lang','Hindi ma-load ang feed ng club. Hindi ipapakita ang mga post ng ibang pagkakakilanlan.','Walang nakikitang post sa club na ito.']
});
export const clubFeedCopy=key=>(copy[getLocale().split('-')[0]]||copy.en)[['all','club','error','empty'].indexOf(key)]||key;
