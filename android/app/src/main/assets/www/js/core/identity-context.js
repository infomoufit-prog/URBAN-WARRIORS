import { backend } from './backend.js';
import { state } from './state.js';
import {resolveIdentity} from './social-identity-resolution.js';

const STORAGE_PREFIX='kombax_active_identity';
const ephemeralIdentity=new Map();
export const PERSONAL_EXPLORATION_ID='__kx_personal_exploration__';
const NO_ACTOR_ID='__kx_no_authorized_actor__';
export const identityTypeLabel={club:'Club',miembro:'Miembro',competidor:'Competidor',marca:'Marca',federacion:'Federación',profesional:'Profesional / Representante',media:'Media / Creador',espectador:'Espectador'};

function key(){const s=state.session;const support=s?.support_mode?`:support:${s.support_entity_type||''}:${s.support_entity_id||''}:${s.support_entity_session_id||''}`:'';return `${STORAGE_PREFIX}:${s?.id||'guest'}:${s?.club_id||'global'}:${s?.rol||'global'}${support}`;}
export function resolveIdentityMedia(identity,kind='avatar'){
  const url=kind==='banner'?identity?.banner_url:identity?.avatar_url;
  const path=kind==='banner'?identity?.banner_path:identity?.avatar_path;
  return path?backend.publicUrl('kombax-public-media',path):(url||'');
}
export function identityLabel(identity){
  if(!identity)return 'Identidad KOMBAX';
  if(identity.is_personal===true){const types=identity.facet_types||[identity.perfil_tipo||identity.sujeto_tipo];return `${identity.nombre_publico||'Perfil'} · ${types.map(x=>identityTypeLabel[x]||x).join(' / ')}`;}
  if(identity.identity_label)return identity.identity_label;
  const type=identity.perfil_tipo||identity.sujeto_tipo;
  if(type==='miembro')return `${identity.nombre_publico||'Miembro'}${identity.club_nombre?` · Miembro de ${identity.club_nombre}`:' · Miembro'}`;
  if(type==='club')return `${identity.nombre_publico||identity.club_nombre||'Club'} · Club`;
  return `${identity.nombre_publico||'Perfil'} · ${identityTypeLabel[type]||type||'KOMBAX'}`;
}
function storedIdentity(){
 const scoped=key();if(ephemeralIdentity.has(scoped))return ephemeralIdentity.get(scoped);
 // The browser-wide preference initializes a new tab; it never replaces the actor
 // in an already-open tab. Session storage keeps that view on reload.
 let value='';try{value=sessionStorage.getItem(scoped)??localStorage.getItem(scoped)??'';}catch{try{value=localStorage.getItem(scoped)||'';}catch{}}
 ephemeralIdentity.set(scoped,value);try{sessionStorage.setItem(scoped,value);}catch{}return value;
}
export function personalExplorationSelected(){
  return Boolean(state.session?.id)&&!state.session?.club_id&&!state.session?.support_mode&&storedIdentity()===PERSONAL_EXPLORATION_ID;
}
export function chooseDefaultIdentity(profiles=[]){
  const storedId=storedIdentity();
  if(storedId===PERSONAL_EXPLORATION_ID||storedId===NO_ACTOR_ID)return null;
  // Revoked or unavailable explicit actor must not silently become another identity.
  if(storedId&&!profiles.some(p=>String(p.id)===String(storedId)||(p.personal_aliases||[]).some(id=>String(id)===String(storedId))))return null;
  return resolveIdentity(profiles,{storedId,clubId:state.session?.club_id,role:state.session?.rol});
}
export function selectPersonalExploration(){
  if(!state.session?.id||state.session?.club_id||state.session?.support_mode)return false;
  setActiveIdentity(PERSONAL_EXPLORATION_ID);return true;
}
export function setActiveIdentity(id){const scoped=key(),value=String(id||NO_ACTOR_ID);ephemeralIdentity.set(scoped,value);try{sessionStorage.setItem(scoped,value);}catch{}try{if(id)localStorage.setItem(scoped,String(id));else localStorage.removeItem(scoped);}catch{}if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('kombax-identity-changed',{detail:{id:id||null}}));}
export function getActiveIdentity(profiles=[]){return chooseDefaultIdentity(profiles);}
export function initials(name='K'){return String(name||'K').trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'K';}
