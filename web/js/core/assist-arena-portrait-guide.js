// Read-only guidance for the exact independent Arena event portrait flow.
// Never upload, accept consent, call a provider or infer permission from a guide.
import {assistCredentialScope} from './assist-credential-workflows.js';
import {releaseReady} from './release-readiness.js';
import {arenaPortraitGuideCopy} from '../i18n/assist-arena-portrait-copy.js';
const normalize=v=>String(v||'').normalize('NFD').replace(/([a-z])\p{M}+/giu,'$1').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s:]/gu,' ').replace(/\s+/g,' ').trim();
const where=/^(?:(?:donde|com|como|where|how|ou|comment|wo|wie|dove|come|onde|saan|paano)\b|ที่ไหน|อย่างไร|ฉันจะ)/u;
const photo=/\b(?:fot\w*|photo\w*|portrait\w*|bild\w*|larawan)\b|รูป/u;
const privateEvent=/\b(?:privad\w*|privat\w*|prive\w*|intern\w*|pribado\w*)\b|ส่วนตัว|ภายใน/u;
const other=/\b(?:public\w*|publish\w*|publier|veroffentlich\w*|pubblic\w*|ilathala|y luego|despues|and then|no quiero|con ia|with ai|analy[sz]\w*|analiz\w*|interpreta\w*)\b|เผยแพร่/u;
export function arenaPortraitGuideIntent(text,{fileSelected=false}={}){const q=normalize(text);return Boolean(q&&q.length<=1500&&!fileSelected&&where.test(q)&&/\barena\b/u.test(q)&&photo.test(q)&&privateEvent.test(q)&&!other.test(q));}
export function arenaPortraitGuide(text,ctx,{fileSelected=false,ready=releaseReady,clubRoutes=[]}={}){
 if(!arenaPortraitGuideIntent(text,{fileSelected}))return null;
 const s=assistCredentialScope(ctx),allowedRoute=Array.isArray(clubRoutes)&&clubRoutes.some(r=>['events','my-events'].includes(r));
 if(!s||s.type!=='club'||!allowedRoute)return 'denied';
 const active=ready('arenaPrivatePortraitNext'),withdraw=ready('arenaPrivatePortraitWithdrawalsNext');
 if(s.role==='alumno'){
  const age=ctx.session?.birth_date_age;// A known minor cannot grant/upload; an existing consent may still be
  // withdrawn through the independent server-verified path.
  if(Number.isInteger(age)&&age<18)return withdraw?'withdraw':'denied';
  return active&&withdraw?'holder':withdraw?'withdraw':'holderOff';
 }
 if(['direccion','secretaria'].includes(s.role))return active&&withdraw?'staff':'staffOff';
 return 'denied';
}
export const arenaPortraitGuideAnswer=(key,locale)=>arenaPortraitGuideCopy(key,locale);
