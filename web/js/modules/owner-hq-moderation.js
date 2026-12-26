import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {openForm,toast} from '../ui/components.js';
import {getLocale} from '../i18n/index.js';
import {localizeHqModerationText} from '../i18n/hq-media-copy.js';
const L=s=>localizeHqModerationText(s,getLocale())||s;
const node=(tag,text,className)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;};
// Owner keeps the original moderator, plus delegation and the same HQ intervention references.
export function mountOwnerHqModeration(anchor){
 const session=state.session;if(!anchor?.isConnected||session?.platform_level!=='owner')return;
 const section=node('section',null,'card');anchor.before(section);const live=()=>section.isConnected&&state.session===session&&state.session?.platform_level==='owner';
 section.append(node('h3',L('Moderación multimedia')+' · HQ'));const link=node('a',L('Volver a HQ'),'btn btn-ghost');link.href='/hq-moderation.html';link.target='_blank';link.rel='noopener noreferrer';section.append(link);
 const admin=node('div'),status=node('p','', 'muted');section.append(status,admin);let seq=0;
 const manage=async()=>{const ticket=++seq;try{
 const [grants,escalations]=await Promise.all([backend.globalReadRpc('kx_hq_media_owner_grants_v1'),backend.globalReadRpc('kx_hq_media_owner_escalations_v1')]);if(!live()||seq!==ticket)return;
 admin.replaceChildren();status.textContent='';const grant=node('button',L('Conceder acceso por un año'),'btn btn-primary');grant.type='button';grant.onclick=()=>{if(!live())return;openForm({title:L('Asignar moderadores · Owner'),fields:[{name:'account',label:L('Referencia UUID de la cuenta del agente'),required:true,maxLength:36},{name:'agent',label:L('Nombre operativo del agente'),required:true,minLength:2,maxLength:60},{name:'hide',label:L('Autorizar ocultaciones reversibles con MFA'),type:'checkbox',value:false}],submitText:L('Confirmar'),onSubmit:async value=>{if(!live())return;await backend.globalWriteRpc('kx_hq_media_grant_v2',{p_account:value.account.trim(),p_label:value.agent.trim(),p_can_hide:value.hide===true,p_revoke:false});if(live())await manage();}});};admin.append(grant);
 for(const g of grants||[]){const item=node('article',null,'card');item.append(node('strong',g.agent),node('p',g.account_id,'muted'),node('p',L('Hasta')+' '+new Date(g.expires_at).toLocaleDateString(getLocale()),'muted'),node('p',g.revoked_at?L('Revocado'):g.can_hide?L('Revisión y ocultación'):L('Revisión y escalado')));if(!g.revoked_at){const b=node('button',L('Revocar acceso'),'btn btn-ghost');b.type='button';b.onclick=async()=>{if(!live()||!window.confirm(L('¿Revocar el acceso independiente de')+' '+g.agent+'?'))return;b.disabled=true;try{await backend.globalWriteRpc('kx_hq_media_grant_v1',{p_account:g.account_id,p_revoke:true});if(live())await manage();}catch(e){if(live())toast(L('No se pudo completar. Comprueba los datos y vuelve a intentar.'));}};item.append(b);}admin.append(item);}
 admin.append(node('h4',L('Revisiones elevadas a Owner')));for(const r of escalations||[]){const item=node('article',null,'card');item.append(node('strong',r.channel+' · '+r.agent_label),node('p',r.reason),node('small',r.content_id));admin.append(item);}if(!escalations?.length)admin.append(node('p',L('No hay escalados ni ocultaciones.'),'muted'));
 }catch{if(live()&&seq===ticket)status.textContent=L('Configuración de acceso no disponible.');}};
 const refresh=node('button',L('Administrar permisos (Owner)'),'btn btn-ghost');refresh.type='button';refresh.onclick=manage;section.insertBefore(refresh,status); // no extra RPC on routine moderation navigation
}
