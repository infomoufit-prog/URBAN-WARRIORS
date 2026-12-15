import { localizeSystemText } from '../i18n/legacy-runtime.js';
import {esc} from '../core/utils.js';
import {featureIcon,icon} from './icons.js';
export function profileRequestOptionsHtml(types,{isOrganization=()=>false}={}){
 return '<div class="kx-profile-request-picker">'+(types||[]).filter(p=>p?.id&&!p.disabled).map(p=>{
   const accent=/^#[0-9a-f]{6}$/i.test(p.accent||'')?p.accent:'#ef4661';
   const hint=p.id==='miembro_familia'?'Vinculación con un club':p.id==='espectador'?'Identidad personal':isOrganization(p.id)?'Perfil de organización':'Perfil personal';
   const steps=p.id==='miembro_familia'?'El club revisa la vinculación. Esto no concede permisos ni publicación automática.':p.id==='espectador'?'Explora con tu cuenta personal. No necesitas contratar un plan.':isOrganization(p.id)?'Puedes solicitar el perfil público sin contratar un plan. La verificación va aparte.':'Consulta los requisitos antes de completar la solicitud. La verificación, si corresponde, se hace por separado.';
   const actionLabel=localizeSystemText('Ver requisitos y continuar');
   return `<details name="kx-profile-request-types" class="kx-profile-request-row" style="--kx-profile-accent:${accent}"><summary><span class="kx-profile-request-icon" aria-hidden="true">${featureIcon(p.icon,{size:31})}</span><span class="kx-profile-request-copy"><strong>${esc(p.label)}</strong><small>${esc(hint)}</small></span><i class="kx-profile-request-chevron" aria-hidden="true">${icon('chevronDown',{size:17})}</i></summary><div class="kx-profile-request-content"><p>${esc(p.description||'')}</p><small>${esc(steps)}</small>${p.benefits?.length&&p.id!=='espectador'?`<ul class="kx-profile-request-benefits" aria-label="Funciones según perfil, permisos y servicios habilitados">${p.benefits.slice(0,3).map(benefit=>`<li>${esc(benefit)}</li>`).join('')}</ul>`:''}<button type="button" class="btn btn-ghost" data-kx-pick="${esc(p.id)}">${esc(actionLabel)} ${icon('chevronRight',{size:17})}</button></div></details>`;
 }).join('')+'</div>';
}
