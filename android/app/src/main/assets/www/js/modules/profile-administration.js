import {personalProfileCopy as PC} from '../i18n/personal-profile-copy-20251.js';
import { repos } from '../core/repositories.js';
import { brandWorkspaceProjection } from '../core/brand-workspace.js';
import { backend } from '../core/backend.js';
import {effectiveFederationAccess,federationCapabilityKeys,federationKpi} from '../core/federation-workspace.js';
import { esc, humanError } from '../core/utils.js';
import { metric, openDetail, openForm, closeModal, confirmDialog, toast, setError } from '../ui/components.js';
import { resolveIdentityMedia } from '../core/identity-context.js';
import { t } from '../i18n/index.js';
import { WORKSPACE_DEFAULT_BANNER } from '../core/workspace-visuals.js';

export async function workspacePresentation(profile){
  const rows=await repos.kombaxProfiles.workspaceSettings(profile.id);
  const prefs=rows?.find(x=>x.profile_id===profile.id)||{};
  const [avatar,banner]=await Promise.all(['avatar','banner'].map(async kind=>prefs[`${kind}_path`]
    ?repos.kombaxProfiles.workspaceMediaUrl(prefs[`${kind}_path`]):resolveIdentityMedia(profile,kind)));
  return {...prefs,avatar,banner:banner||WORKSPACE_DEFAULT_BANNER,defaultBanner:!banner};
}

export function editWorkspacePresentation(profile,{onRefresh}={}){
  openForm({title:'Personalizar mi espacio',subtitle:'Foto o logo y banner privados del espacio de gestión. No modifican tu perfil público social.',
    fields:[{name:'kind',label:'Imagen',type:'select',required:true,value:'avatar',options:[{value:'avatar',label:'Foto / logo'},{value:'banner',label:'Banner'}]},
      {name:'file',label:'Archivo',type:'file',required:true,accept:'image/jpeg,image/png,image/webp',full:true,help:'JPG, PNG o WEBP de hasta 5 MB.'}],submitText:'Guardar imagen',
    onSubmit:async v=>{await repos.kombaxProfiles.uploadWorkspaceMedia(profile.id,v.kind,v.file);toast('Espacio actualizado');closeModal();await onRefresh?.();}});
}

export async function openProfileAdministration(profile,{onRefresh}={}){
  try{
    const [settings,requests]=await Promise.all([repos.kombaxProfiles.workspaceSettings(profile.id),repos.accountDeletion.list()]);
    const prefs=settings?.find(x=>x.profile_id===profile.id)||{},pending=(requests||[]).filter(x=>x.alcance==='profile'&&x.perfil_directo_id===profile.id&&!['cancelled','completed','rejected'].includes(x.estado));
    const modal=openDetail({title:`Gestionar identidad · ${profile.nombre_publico}`,subtitle:'Esta acción afecta a esta identidad, no a tu cuenta ni al resto de tus perfiles.',
      body:`<p>Archivar en Mi Espacio aparta esta tarjeta de la lista habitual. Puedes recuperarla buscando en «Archivados». No oculta contenido público ni cancela suscripciones.</p><p>La eliminación del perfil se solicita a administración y conserva la trazabilidad que corresponda.</p>${pending.map(x=>`<p><strong>Solicitud de eliminación:</strong> ${esc(x.estado)}</p>${['requested','needs_information'].includes(x.estado)?`<button class="btn btn-ghost" data-cancel-profile-request="${esc(x.id)}">Cancelar solicitud</button>`:''}`).join('')}`,
      actions:`${prefs.can_archive?`<button class="btn btn-ghost" data-archive-profile>${prefs.archived?'Recuperar en Mi Espacio':'Archivar en Mi Espacio'}</button>`:''}${prefs.can_delete&&!pending.length?'<button class="btn btn-danger" data-delete-profile>Solicitar eliminación del perfil</button>':''}<button class="btn btn-ghost" data-close-profile-admin>Cerrar</button>`});
    modal.wrap.querySelector('[data-close-profile-admin]')?.addEventListener('click',closeModal);
    modal.wrap.querySelector('[data-archive-profile]')?.addEventListener('click',()=>confirmDialog(prefs.archived?'Recuperar identidad':'Archivar identidad','Solo cambia la organización de Mi Espacio. El perfil público y los servicios contratados conservan su estado.',async()=>{
      await repos.kombaxProfiles.saveWorkspace(profile.id,'archive',!prefs.archived);toast(prefs.archived?'Identidad recuperada':'Identidad archivada en Mi Espacio');closeModal();await onRefresh?.();},{confirmText:prefs.archived?'Recuperar':'Archivar'}));
    modal.wrap.querySelector('[data-delete-profile]')?.addEventListener('click',()=>openForm({title:'Solicitar eliminación de esta identidad',subtitle:profile.nombre_publico,
      fields:[{name:'motivo',label:'Motivo (opcional)',type:'textarea',maxLength:1200,full:true}],submitText:'Enviar solicitud',
      onSubmit:async v=>{await repos.accountDeletion.request({alcance:'profile',perfil_directo_id:profile.id,motivo:v.motivo||''});toast('Solicitud de eliminación registrada');closeModal();await onRefresh?.();}}));
    modal.wrap.querySelectorAll('[data-cancel-profile-request]').forEach(b=>b.addEventListener('click',()=>confirmDialog('Cancelar solicitud','Esta identidad dejará de estar pendiente de eliminación.',async()=>{
      await repos.accountDeletion.cancel(b.dataset.cancelProfileRequest);toast('Solicitud cancelada');closeModal();await onRefresh?.();},{confirmText:'Cancelar solicitud'})));
  }catch(error){setError(error);}
}

export async function loadWorkspaceSummary(profile,workspace){
  const base=[['Personas del equipo',Array.isArray(workspace.managers)?new Set(workspace.managers.map(x=>x.perfil_id)).size:null],[profile.tipo==='competidor'?PC(11):'Capacidades activas',Array.isArray(workspace.capabilities)?workspace.capabilities.length:null]];
  try{
    if(profile.tipo==='marca'){
      const data=brandWorkspaceProjection(profile.id,await repos.brandBusiness.workspace(profile.id)),s=data.analytics;
      if(!s)throw new Error('Resumen no disponible.');
      return {metrics:[['Campañas',s.campaigns_total],['Campañas activas',s.campaigns_active],['Colaboraciones',s.proposals_total],['Propuestas pendientes',s.proposals_pending]],caption:'Actividad de tu marca',pending:s.proposals_pending};
    }
    if(profile.tipo==='federacion'){
      const [data,access,finance]=await Promise.all([repos.federationLicenses.federationContext(profile.id).catch(()=>null),effectiveFederationAccess(profile.id,(name,args)=>backend.globalReadRpc(name,args),federationCapabilityKeys),repos.kombaxProfiles.operationsAccess(profile.id).catch(()=>null)]);
      const exact=String(data?.profile?.id||'')===String(profile.id);
      const effective=exact?access:new Set();
      const take=key=>federationKpi(exact?data:null,effective,key);
      const federationFinanceRead=finance?.read_finance===true&&String(finance.profile_id||'')===String(profile.id)&&finance.type==='federacion';
      return {metrics:[['Federados activos',take('federates_active'),effective.has('federation.federates.read')],['Solicitudes pendientes',take('licenses_pending'),effective.has('federation.licenses.read')],['Próximas a vencer',take('licenses_expiring'),effective.has('federation.licenses.read')],['Clubes relacionados',take('clubs_active'),effective.has('federation.clubs.read')]],caption:'Actividad de tu federación',pending:take('licenses_pending'),federationAccess:effective,federationContextAvailable:exact,federationFinanceRead,...(!exact?{unavailable:'No se pudo consultar el resumen de actividad.'}:{})};
    }
    if(profile.tipo==='profesional'){
      const data=await repos.kombaxProfiles.professionalWorkspace(profile.id);
      return {metrics:[['Clientes',Array.isArray(data.clients)?data.clients.length:null],['Sesiones',Array.isArray(data.sessions)?data.sessions.length:null],['Credenciales',Array.isArray(data.credentials)?data.credentials.length:null],base[0]],caption:'Actividad profesional disponible para tu rol'};
    }
    if(profile.tipo==='espectador')return {metrics:[],caption:'Mi actividad personal'};
    return {metrics:base,caption:'Tu identidad y su equipo'};
  }catch(error){return {metrics:base,caption:'Resumen de identidad',unavailable:humanError(error)||'No se pudo consultar el resumen de actividad.'};}
}

export function workspaceSummaryHtml(summary,profile,{compact=false}={}){
  const pending=summary.pending!=null&&Number.isFinite(Number(summary.pending))?Number(summary.pending):null;
  const status=String(profile.verificacion_estado||'').toLowerCase();
  const organization=['marca','federacion'].includes(profile.tipo);
  const action=profile.tipo==='marca'?'brand_collaborations':profile.tipo==='federacion'?'licenses':null;
  const label=profile.tipo==='marca'?'Colaboraciones':'Licencias';
  return `<section class="kx-workspace-summary" aria-label="Resumen de actividad"><h2>${esc(summary.caption)}</h2>${summary.metrics.length?`<div class="metrics kx-workspace-metrics">${summary.metrics.map(([label,value])=>metric(label,value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?value:'—')).join('')}</div>`:''}${summary.unavailable?`<p role="status">${esc(summary.unavailable)}</p>`:''}${profile.tipo==='espectador'?'':`<div class="kx-workspace-next"><strong>${esc(t('admin.dashboard.pendingActions'))}</strong><p>${status!=='verificado'?'Completa la verificación de tu identidad para habilitar sus capacidades.':pending===null?'Consulta tus servicios y prepara tu próxima actividad.':pending>0?`${esc(pending)} solicitudes o propuestas requieren tu revisión.`:'No hay solicitudes o propuestas pendientes.'}</p>${compact?'':organization?(pending>0?`<button class="btn btn-primary btn-sm" data-module="${esc(action)}">${esc(label)} · ${esc(t('admin.dashboard.open'))}</button> `:'')+'<button class="btn btn-ghost btn-sm" data-module="plans_services">Ver servicios y activaciones</button>':profile.tipo==='profesional'?'<button class="btn btn-ghost btn-sm" data-module="professional_operations">Ver mi actividad</button>':''}</div>`}</section>`;
}
