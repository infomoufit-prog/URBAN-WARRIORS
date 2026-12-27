import {t} from '../i18n/index.js';
import {esc} from './utils.js';
export const sportIdCopy=(key)=>t(['profile','sportId',key].join('.'));
export const SPORT_ID_TIERS=Object.freeze(['sport','advanced','pro']);
export const SPORT_ID_ROLES=Object.freeze(['member','athlete','competitor','coach','referee','trainer','manager','professional','media']);
export const sportIdUuid=v=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(v||''));
export const sportIdNumber=id=>sportIdUuid(id)?String(id).replaceAll('-','').slice(0,16).toUpperCase():'';
export const sportIdLink=token=>sportIdUuid(token)?'https://kombax.es/sport-id.html#'+token:'';
export const sportIdTier=v=>SPORT_ID_TIERS.includes(v)?v:'sport';
export const sportIdRole=v=>SPORT_ID_ROLES.includes(v)?v:'member';
export const sportIdTierName=v=>({sport:'KOMBAX SPORT',advanced:'KOMBAX ADVANCED',pro:'KOMBAX PRO'})[sportIdTier(v)];
export const sportIdRoleLabel=v=>sportIdCopy('role_'+sportIdRole(v));
export function sportIdRolesFor(profile){
 if(!profile)return [...SPORT_ID_ROLES];
 return ({competidor:['competitor'],profesional:['coach','referee','trainer','manager','professional'],media:['media']})[profile.tipo]||[];
}
// Organizational workspaces refer to the real person's account, not the entity.
export function sportIdContextOptions(profile){
 if(profile?.tipo==='espectador')return {spectatorContext:true};
 const roles=sportIdRolesFor(profile),personal=Boolean(profile?.id&&roles.length);
 const roleHint=roles[0]||(['club','federacion','marca','organizacion'].includes(profile?.tipo)?'manager':'member');
 return personal?{profileId:profile.id,roleHint}:{roleHint};
}
export const sportIdClubRoleHint=role=>role==='monitor'?'coach':role==='comunicacion'?'media':'manager';
export function sportIdMayRequestHigher(profile){return ['competidor','profesional'].includes(profile?.tipo)&&profile.estado==='activo'&&profile.verificacion_estado==='verificado';}
export function sportIdActive(card,now=Date.now()){return !!(card&&sportIdUuid(card.id)&&sportIdUuid(card.token)&&SPORT_ID_TIERS.includes(card.tier)&&card.state==='active'&&Date.parse(card.expires_at)>now);}
export function sportIdBadgeHtml(data){if(!data||!SPORT_ID_TIERS.includes(data.tier))return '';return '<span class="kx-sid-badge" data-tier="'+esc(data.tier)+'">'+esc(sportIdTierName(data.tier))+'</span>';}
export function sportIdClubEligibleRows(result){
 const out=new Map();
 for(const r of Array.isArray(result?.items)?result.items:[]){
  if(!r||!sportIdUuid(r.socio_id)||r.state!=='eligible'||typeof r.name!=='string'||!r.name.trim()||out.has(r.socio_id))continue;
  out.set(r.socio_id,{socio_id:r.socio_id,name:r.name,state:'eligible'});
 }
 return [...out.values()];
}
export const sportIdClubIssueResult=(card,now)=>sportIdActive(card,now)&&card.tier==='sport'&&card.role==='athlete'&&card.requested_tier==='sport'&&card.share_name===false&&card.show_badge===false;
