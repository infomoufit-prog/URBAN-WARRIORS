import {assistCredentialScope} from './assist-credential-workflows.js';
import {releaseReady} from './release-readiness.js';
import {clubEventMediaGuideCopy} from '../i18n/assist-club-event-media-copy.js';
const norm=v=>String(v||'').normalize('NFD').replace(/([a-z])\p{M}+/giu,'$1').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s:]/gu,' ').replace(/\s+/g,' ').trim();
const media=/\b(?:multimedia|portada|galeria|cover|gallery|couverture|galerie|capa|galeria|copertina|galleria|titelbild|galerie|larawan)\b|ภาพปก|แกลเลอรี/u;
const priv=/\b(?:privad\w*|privat\w*|prive\w*|intern\w*|pribado\w*)\b|ส่วนตัว|ภายใน/u;
const event=/\b(?:event\w*|evenement\w*|veranstaltung\w*|club\w*|clube\w*|owner)\b|กิจกรรม|สโมสร/u;
const other=/\b(?:arena|participante\w*|participant\w*|peleador\w*|fighter\w*|carnet\w*|sport id|y luego|despues|and then|no quiero|analiz\w*|analy\w*)\b|ผู้เข้าร่วม/u;
export function clubEventMediaGuideIntent(text,{fileSelected=false}={}){const q=norm(text);return Boolean(q&&q.length<=1500&&!fileSelected&&media.test(q)&&priv.test(q)&&event.test(q)&&!other.test(q));}
export function clubEventMediaGuide(text,ctx,{fileSelected=false,ready=releaseReady,clubRoutes=[]}={}){
 if(!clubEventMediaGuideIntent(text,{fileSelected}))return null;
 const active=ready('clubEventMediaNext')&&!ready('clubEventCover20235'),s=ctx?.session;
 if(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s?.id||'')&&s.scope==='platform-admin'&&s.platform_admin===true&&s.platform_level==='owner'&&!s.support_mode&&!s.platform_legal_required&&!s.birth_date_required)return active?'owner':'off';
 const scope=assistCredentialScope(ctx),route=Array.isArray(clubRoutes)&&clubRoutes.some(r=>r==='events'||r==='my-events');if(!scope||scope.type!=='club'||!route)return 'denied';
 if(['direccion','secretaria'].includes(scope.role))return active?'manager':'off';
 if(['alumno','familia','monitor','coordinacion'].includes(scope.role))return active?'cover':'off';
 return 'denied';
}
export const clubEventMediaGuideAnswer=(key,locale)=>clubEventMediaGuideCopy(key,locale);
