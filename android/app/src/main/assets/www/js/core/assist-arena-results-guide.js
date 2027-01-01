import {assistCredentialScope} from './assist-credential-workflows.js';
import {clubInternalEventAllowed} from './event-creation-model.js';
import {has} from './permissions.js';
import {arenaResultsGuideCopy} from '../i18n/assist-arena-results-copy.js';
const normalize=v=>String(v||'').normalize('NFD').replace(/([a-z])\p{M}+/giu,'$1').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s:]/gu,' ').replace(/\s+/g,' ').trim();
const arena=/\barena\b|\btablero de resultados\b|\bcartelera y resultados\b|\bresults board\b|\btableau des resultats\b|\bquadro de resultados\b|\btabellone dei risultati\b|\bergebnistafel\b|\bresulta na board\b|กระดานผล/u;
const excluded=/\b(?:fot\w*|photo\w*|portrait\w*|bild\w*|larawan|medaller\w*|medal\w*|medaill\w*|medagl\w*|timer|temporizador|cronometro|tabata|stopwatch|anul\w*|crea\w*|elimina\w*|publicar|publicacion|publish\w*|publier|veroffentlich\w*|upload\w*|analy\w*|y luego|despues|and then|no quiero)\b|รูป|เหรียญ/u;
const privateEvent=/\b(?:privad\w*|privat\w*|prive\w*|intern\w*|pribado\w*|sin datos personales|without personal data|sans donnees personnelles|sem dados pessoais|senza dati personali|ohne personenbezogene daten)\b|ส่วนตัว|ภายใน|ไม่มีข้อมูลส่วนบุคคล/u;
const display=/\b(?:pantalla|proyecci\w*|proyect\w*|display|screen|projection|ecran|scherm\w*|bildschirm|ecra|tela)\b|หน้าจอ/u;
export function arenaResultsGuideIntent(text,{fileSelected=false}={}){const q=normalize(text);return Boolean(q&&q.length<=1500&&!fileSelected&&arena.test(q)&&!excluded.test(q));}
export function arenaResultsGuide(text,ctx,{fileSelected=false,clubRoutes=[]}={}){
 if(!arenaResultsGuideIntent(text,{fileSelected}))return null;const q=normalize(text);if(!privateEvent.test(q))return 'public';
 const s=assistCredentialScope(ctx),route=Array.isArray(clubRoutes)&&clubRoutes.some(r=>r==='events'||r==='my-events');
 if(!s||s.type!=='club'||!route||!clubInternalEventAllowed(ctx.session)||!has(ctx.session,'eventManage'))return 'privateDenied';
 return display.test(q)?'privateProjection':'private';
}
export const arenaResultsGuideAnswer=(key,locale)=>arenaResultsGuideCopy(key,locale);
