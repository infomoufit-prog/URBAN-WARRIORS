import {releaseReady} from '../core/release-readiness.js';
import {sponsorPreviewReady} from '../core/event-sponsor-preview.js';
import {sponsorWorkspaceCopy} from '../i18n/event-sponsor-workspace-copy.js';
import {backend} from '../core/backend.js';
import {repos} from '../core/repositories.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {promotionsDraftReady} from './event-promotions-owner.js';
import {esc} from '../core/utils.js';
import {promotionCopy as C} from '../i18n/event-promotions-copy.js';
import {openDetail,toast} from './components.js';

const RPC='app_kx_event_promotions_draft_v1';
const sponsorRoles=new Set(['patrocinador_principal','patrocinador_oficial','patrocinador']);
const roleNames={patrocinador_principal:C("principal"),patrocinador_oficial:C("oficial"),patrocinador:C("patrocinador")};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const label=s=>String(s?.nombre||s?.nombre_externo||s?.nombre_publico||C("patrocinador"));
const safeHttps=v=>{try{const u=new URL(String(v||''));return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
export const acceptedSponsors=event=>(event?.entities||[]).filter(s=>uuid.test(s.id)&&s.estado==='aceptada'&&sponsorRoles.has(s.rol));
export const eligibleImages=event=>(event?.media||[]).filter(m=>uuid.test(m.id)&&m.estado==='visible'&&['foto','foto_referencia'].includes(m.tipo)&&(!m.expires_at||Date.parse(m.expires_at)>Date.now()));
const trim=(v,n)=>{const s=String(v??'').trim();if(s.length>n)throw Error(C("texto_demasiado_largo"));return s};
const iso=v=>{if(!v)return null;const d=new Date(v);if(!Number.isFinite(d.getTime()))throw Error(C("fecha_no_valida"));return d.toISOString()};
const localDate=v=>{if(!v)return '';const d=new Date(v);if(!Number.isFinite(d.getTime()))return '';return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
export function eventPromotionPayload(kind,values,event,current=null){
 if(!['giveaway','sponsor'].includes(kind))throw Error(C("tipo_de_campana_no_valido"));
 const title=trim(values.title,160),sponsor_id=values.sponsor_id||null,media_id=values.media_id||null;
 if(title.length<3)throw Error(C("escribe_un_titulo_de_al_menos_tres_caracte"));
 if((kind==='sponsor'||sponsor_id)&&!acceptedSponsors(event).some(s=>s.id===sponsor_id))throw Error(C("selecciona_un_patrocinador_aceptado_de_est"));
 if(media_id&&!eligibleImages(event).some(m=>m.id===media_id))throw Error(C("selecciona_una_foto_visible_de_este_evento"));
 const starts_at=iso(values.starts_at),ends_at=iso(values.ends_at),draw_at=kind==='giveaway'?iso(values.draw_at):null;
 if(starts_at&&ends_at&&Date.parse(ends_at)<=Date.parse(starts_at))throw Error(C("el_cierre_debe_ser_posterior_al_inicio"));
 if(draw_at&&ends_at&&Date.parse(draw_at)<Date.parse(ends_at))throw Error(C("el_sorteo_debe_realizarse_despues_del_cier"));
 const prize_count=kind==='giveaway'?Number(values.prize_count||1):1;
 if(!Number.isInteger(prize_count)||prize_count<1||prize_count>100)throw Error(C("introduce_entre_1_y_100_premios"));
 return {...(current?{id:current.id,revision:current.revision}:{}),kind,title,sponsor_id,media_id,description:trim(values.description,3000),instructions:trim(values.instructions,6000),prize:kind==='giveaway'?trim(values.prize,1200):'',prize_count,starts_at,ends_at,draw_at};
}
export async function openEventPromotions(event,{kind='giveaway',subject=null,onMedia,onPartners,onSponsorship}={}){
 if(!promotionsDraftReady()||state.session?.support_mode||!state.session?.id||!uuid.test(event?.id)||!event?.can_manage||!['giveaway','sponsor'].includes(kind))return;
 if(!document.getElementById('kx-event-promotions-css')){const link=document.createElement('link');link.id='kx-event-promotions-css';link.rel='stylesheet';link.href=new URL('../../css/event-promotions-studio.css',import.meta.url).href;document.head.appendChild(link);}
 const eventId=event.id,context=captureCommerceContext({anchor:null});
 const sameScope=()=>context()&&promotionsDraftReady();
 const title=kind==='giveaway'?C("sorteos_premium"):C("patrocinadores_premium");
 const modal=openDetail({title,subtitle:String(event.nombre||'KOMBAX Events'),body:'<div class="loading-card" role="status">'+esc(C("cargando_espacio"))+'</div>',width:'820px',closeMode:'back',className:'kx-event-promotions-modal'});
 const wrap=modal.wrap,host=wrap.querySelector('.detail-modal-body');
 let closed=false,busy=false,uncertain=false,fresh=event,items=[],editing=null,giveawayMount=null;
 const valid=()=>!closed&&wrap.isConnected&&sameScope();
 bindCommerceViewGuard(sameScope,modal);
 wrap.addEventListener('kx:modal-before-close',()=>{closed=true;giveawayMount?.dispose();giveawayMount=null;},{once:true});
 const args=(action,payload={})=>({p_event_id:eventId,p_action:action,p_payload:payload});
 const field=(name,title,type='text',extra='')=>'<label class="field"><span>'+esc(title)+'</span><input name="'+name+'" type="'+type+'" '+extra+' value="'+esc(type==='datetime-local'?localDate(editing?.[name]):editing?.[name]??(name==='prize_count'?1:''))+'"></label>';
 const area=(name,title,max)=>'<label class="field"><span>'+esc(title)+'</span><textarea name="'+name+'" maxlength="'+max+'" rows="3">'+esc(editing?.[name]||'')+'</textarea></label>';
 const sponsorOptions=()=>'<option value="">'+(kind==='sponsor'?C("seleccionar_marca"):C("organizador_del_evento"))+'</option>'+acceptedSponsors(fresh).map(s=>'<option value="'+esc(s.id)+'" '+(editing?.sponsor_id===s.id?'selected':'')+'>'+esc(label(s))+'</option>').join('');
 const mediaOptions=()=>'<option value="">'+esc(C("sin_fotografia"))+'</option>'+eligibleImages(fresh).map(m=>'<option value="'+esc(m.id)+'" '+(editing?.media_id===m.id?'selected':'')+'>'+esc(m.titulo||C("foto_del_evento"))+'</option>').join('');
 function error(message){const el=host.querySelector('[data-promo-error]');if(el){el.textContent=message;if(message)el.focus();}}
 const errorCopy=e=>{const m=String(e?.message||'');if(m.includes('PROMOTION_CONFLICT'))return C('el_borrador_cambio_reabre_el_espacio_y_rev');if(m.includes('PROMOTION_LIMIT'))return C('se_alcanzo_el_limite_de_borradores_archiva');if(m.includes('SPONSOR_INVALID')||m.includes('SPONSOR_REQUIRED'))return C('selecciona_un_patrocinador_aceptado_de_est');if(m.includes('MEDIA_INVALID'))return C('selecciona_una_foto_visible_de_este_evento');if(m.includes('NOT_ENABLED')||m.includes('MANAGE_REQUIRED'))return C('revisa_los_permisos_del_organizador_o_soli');return null;};
 function setBusy(v){busy=v;host.querySelectorAll('button,input,textarea,select').forEach(el=>{el.disabled=v});host.querySelector('form')?.setAttribute('aria-busy',String(v));}
 function render(){
  if(!valid())return;giveawayMount?.dispose();giveawayMount=null;
  const sponsors=acceptedSponsors(fresh);
  const own=items.filter(x=>x.kind===kind);
  const sponsorCards=sponsors.map(s=>{const logo=safeHttps(s.logo_url||s.logo_url_externo);const count=items.filter(x=>x.kind==='sponsor'&&x.sponsor_id===s.id).length;const draws=items.filter(x=>x.kind==='giveaway'&&x.sponsor_id===s.id).length;return '<article class="card"><div class="kx-promo-sponsor-head">'+(logo?'<img loading="lazy" width="56" height="56" style="object-fit:contain" src="'+esc(logo)+'" alt="">':'')+'<div><strong>'+esc(label(s))+'</strong><p>'+esc(roleNames[s.rol])+' · '+count+' '+esc(C('activaciones'))+' · '+draws+' '+esc(C('sorteos'))+'</p></div></div><button type="button" class="btn btn-ghost btn-sm" data-new-sponsor="'+esc(s.id)+'">'+esc(C("crear_activacion"))+'</button></article>'}).join('');
  host.innerHTML='<section class="card"><h3>'+esc(title)+'</h3><p>'+esc(kind==='giveaway'?C("campanas_promocionales_gratuitas_los_borra"):C("espacio_comercial_de_las_marcas_aceptadas_"))+'</p><div class="kx-promo-actions"><button type="button" class="btn btn-ghost" data-promo-partners>'+esc(C("gestionar_patrocinadores_vinculados"))+'</button><button type="button" class="btn btn-ghost" data-promo-proposals>'+esc(C("propuestas_de_marcas"))+'</button></div></section>'+
   (kind==='sponsor'?'<section class="kx-promo-sponsor-grid">'+(sponsorCards||'<p>'+esc(C("no_hay_patrocinadores_aceptados_vincula_pr"))+'</p>')+'</section>':'')+
   '<section class="card"><h3>'+esc(editing?.id?C("editar_borrador"):kind==='giveaway'?C("nuevo_sorteo"):C("nueva_activacion"))+'</h3><form data-promo-form><div class="form-grid">'+field('title',C("titulo"),'text','required minlength="3" maxlength="160"')+
   '<label class="field"><span>'+esc(C("patrocinador"))+'</span><select name="sponsor_id" '+(kind==='sponsor'?'required':'')+'>'+sponsorOptions()+'</select></label>'+
   '<label class="field"><span>'+esc(C("foto_cartel_del_album"))+'</span><select name="media_id">'+mediaOptions()+'</select></label><div class="field"><span>'+esc(C("multimedia"))+'</span><button type="button" class="btn btn-ghost" data-promo-media>'+esc(C("subir_foto_al_album"))+'</button><button type="button" class="btn btn-ghost" data-promo-refresh>'+esc(C("actualizar_fotos"))+'</button></div>'+
   area('description',C("descripcion"),3000)+area('instructions',kind==='giveaway'?C("indicaciones_y_bases"):C("indicaciones_y_entregables"),6000)+
   (kind==='giveaway'?area('prize',C("premio"),1200)+field('prize_count',C("numero_de_premios"),'number','min="1" max="100" step="1"'):'')+
   field('starts_at',C("inicio"),'datetime-local')+field('ends_at',C("cierre"),'datetime-local')+(kind==='giveaway'?field('draw_at',C("fecha_del_sorteo"),'datetime-local'):'')+
   '</div><p><small>'+esc(C("horas_en_la_zona_del_dispositivo_guardar_n"))+'</small></p><p role="alert" tabindex="-1" data-promo-error></p><div class="kx-promo-actions"><button class="btn btn-primary" type="submit">'+esc(C("guardar_borrador"))+'</button><button class="btn btn-ghost" type="button" data-promo-new>'+esc(C("nuevo_borrador"))+'</button></div></form></section>'+
   '<section class="card"><h3>'+esc(C('borradores'))+' ('+own.length+')</h3>'+(own.map(x=>'<article class="kx-promo-row"><div><strong>'+esc(x.title)+'</strong><p>'+esc(C('borrador'))+' · '+esc(sponsors.find(s=>s.id===x.sponsor_id)?label(sponsors.find(s=>s.id===x.sponsor_id)):C("organizador_marca_no_disponible"))+'</p></div><div class="kx-promo-actions"><button type="button" class="btn btn-ghost btn-sm" data-edit="'+esc(x.id)+'">'+esc(C("p_edit"))+'</button><button type="button" class="btn btn-ghost btn-sm" data-archive="'+esc(x.id)+'">'+esc(C("archivar"))+'</button></div></article>').join('')||'<p>'+esc(C("todavia_no_hay_borradores"))+'</p>')+'</section>';
  if(kind==='giveaway'&&subject&&releaseReady('eventGiveawayLifecyclePreview')){
   const lifecycleHost=document.createElement('section');host.appendChild(lifecycleHost);
   void import('./event-giveaway-lifecycle.js').then(m=>{if(valid()&&lifecycleHost.isConnected&&m.giveawayPreviewReady())giveawayMount=m.mountEventGiveaway(lifecycleHost,{eventId,drafts:items,subject,isCurrent:valid});}).catch(()=>{});
  }
  host.querySelector('[data-promo-partners]').onclick=()=>{if(valid())onPartners?.(fresh)};
  host.querySelector('[data-promo-proposals]').onclick=()=>{if(valid())onSponsorship?.(fresh)};
  if(kind==='sponsor'&&sponsorPreviewReady()){const b=document.createElement('button');b.type='button';b.className='btn btn-primary';b.dataset.sponsorWorkspace='';b.textContent=sponsorWorkspaceCopy('title');host.querySelector('[data-promo-proposals]').parentElement.appendChild(b);b.onclick=async()=>{if(!valid())return;try{const m=await import('./event-sponsor-workspace.js');if(valid())await m.openEventSponsorWorkspace({event:fresh});}catch{if(valid())toast(sponsorWorkspaceCopy('unavailable'),'error');}};}
  host.querySelector('[data-promo-media]').onclick=()=>{if(valid())onMedia?.(fresh)};
  host.querySelector('[data-promo-refresh]').onclick=async()=>{if(busy||!valid())return;try{const next=await repos.kombaxEvents.detail(eventId);if(!valid())return;if(!next?.can_manage||next.id!==eventId){closed=true;host.replaceChildren();toast(C('revisa_los_permisos_del_organizador_o_soli'),'error');return;}fresh=next;const select=host.querySelector('[name="media_id"]'),value=select.value;editing={...(editing||{}),media_id:value};select.innerHTML=mediaOptions();}catch{if(valid())error(C("no_se_pudieron_actualizar_las_fotos"));}};
  host.querySelector('[data-promo-new]').onclick=()=>{editing=null;render()};
  host.querySelectorAll('[data-new-sponsor]').forEach(b=>b.onclick=()=>{editing={sponsor_id:b.dataset.newSponsor};render()});
  host.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{editing=items.find(x=>x.id===b.dataset.edit)||null;render()});
  host.querySelectorAll('[data-archive]').forEach(b=>b.onclick=()=>{const item=items.find(x=>x.id===b.dataset.archive);if(item&&!busy&&valid()&&window.confirm(C("archivar_este_borrador")))void write('archive',{id:item.id,revision:item.revision})});
  host.querySelector('form').onsubmit=e=>{e.preventDefault();if(busy||!valid())return;try{const payload=eventPromotionPayload(kind,Object.fromEntries(new FormData(e.target)),fresh,editing?.id?editing:null);void write('save',payload);}catch(err){error(err.message)}};
 }
 async function write(action,payload){
  if(!valid()||busy||uncertain)return;
  setBusy(true);error('');
  try{
   const row=await backend.globalWriteRpc(RPC,args(action,payload),valid);
   if(!valid())return;
   if(row?.event_id!==eventId||!uuid.test(row.id)||row.kind!==kind||(payload.id&&row.id!==payload.id)||(payload.id&&row.revision!==payload.revision+1)||(!payload.id&&row.revision!==1)||row.status!==(action==='archive'?'archived':'draft'))throw Error('Readback invalid');
   items=items.filter(x=>x.id!==row.id);if(action==='save')items.unshift(row);
   editing=null;render();toast(action==='save'?C("borrador_guardado_no_publicado"):C("borrador_archivado"));
  }catch(e){if(valid()){const known=errorCopy(e);uncertain=!known;if(uncertain)error(C('operacion_no_confirmada_reabre_el_espacio_'));else error(known);}}
  finally{if(valid()&&!uncertain)setBusy(false);}
 }
 try{
  const [detail,data]=await Promise.all([repos.kombaxEvents.detail(eventId),backend.globalReadRpc(RPC,args('list'))]);
  if(!valid())return;
  if(!detail?.can_manage||detail.id!==eventId||data?.event_id!==eventId||!Array.isArray(data.drafts))throw Error();
  fresh=detail;items=data.drafts.filter(x=>x.event_id===eventId);render();
 }catch(e){if(valid())host.innerHTML='<section class="card" role="alert"><h3>'+esc(C("espacio_no_disponible"))+'</h3><p>'+esc(errorCopy(e)||C("el_complemento_premium_debe_estar_autoriza"))+'</p></section>';}
}
