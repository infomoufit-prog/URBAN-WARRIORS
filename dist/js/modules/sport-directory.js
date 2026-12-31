import {summaryValidationHtml,boutValidationHtml} from '../core/sport-record-validation-view.js';
import {mergeFederationValidation} from '../core/sport-record-validation.js';
import {federationBoutCopy as B,federationBoutHistoryCount} from '../i18n/federation-bout-validation-copy.js';
import {sportRecordCopy as recordCopy} from '../i18n/sport-record-copy.js';
import {releaseReady} from '../core/release-readiness.js';
import {mountDirectoryPortrait} from './directory-web-portrait.js';
import {qrSvg} from './kombax-event-visuals.js';
import {sportPublicationCopy,sportPublicationReason,sportPublicationWebStatus,SPORT_WEB_NOTICE_VERSION} from '../i18n/sport-publication-copy.js';
import {sportCreationCopy} from '../i18n/sport-creation-copy.js';
import { sportOrgText } from '../i18n/sport-organization-copy.js';
import { workspaceCopy } from '../ui/workspace-overview.js';
import { countryOptions, DISCIPLINE_GROUPS, SPORT_DISCIPLINES, SPORT_POPULAR, foldSport, disciplineName, disciplineList } from '../core/sport-catalog-options.js';
import { getLocale, t } from '../i18n/index.js';
import { localizeSystemText } from '../i18n/legacy-runtime.js';
import { openCarnetMediaAndLinks, openCarnetFederationRequests, resolveCarnetPortrait } from './sport-card-links.js';
import { backend } from '../core/backend.js';
import {directoryCardScopedWrite} from '../core/directory-card-rpc.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {repos} from '../core/repositories.js';
import { state } from '../core/state.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {makeClubPortrait} from '../core/club-card-portrait.js';
import {sportPrintPhotoCopy as PP} from '../i18n/sport-print-photo-copy.js';
import {printDigitalSport} from './sport-digital-print.js';
import { esc, humanError } from '../core/utils.js';
import { setMainHtml, pageHeader, openDetail, openForm, confirmDialog, toast, empty } from '../ui/components.js';
import { KOMBAX_BRAND } from '../core/platform.js';

// Product label is configurable; no route or schema depends on the final commercial name.
export const sportDirectoryTitle=()=> 'Descubrir';
const rpc=(name,payload)=>backend.globalReadRpc(name,payload);
const write=(name,payload)=>backend.globalWriteRpc(name,payload);
const statuses={declared:'Declarada',pending:'Pendiente',verified:'Verificada por emisor',expired:'Caducada',revoked:'Revocada'};
const kinds={competitor:'Competición',coach:'Entrenador/a',other:'Otra modalidad'};
const number=v=>v===null||v===undefined||v===''?'—':esc(String(v));
const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v));
const levels={'':'Sin indicar',amateur:'Amateur',semi_pro:'Semiprofesional',professional:'Profesional',elite:'Élite'};
const outcomes={win:'Victoria',loss:'Derrota',draw:'Empate',no_contest:'Sin resultado'};
const asList=v=>Array.isArray(v)?v:[];

const displayDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?String(v).split('-').reverse().join('/'):'—';
const stateLabel=(l,demo)=>demo?'Simulada · '+(l.status==='expired'?'caducada':'vigente'):(statuses[l.status]||l.status);
const portrait=row=>(row.example&&row.portrait)||row.portraitUrl?row.portraitUrl||row.portrait:(KOMBAX_BRAND.symbolWhite||KOMBAX_BRAND.symbol);
const totals=row=>row.fights==null?'<p class="kx-card-muted">Récord no publicado</p>':'<div class="kx-card-record">'+[['Combates','fights'],['Ganados','wins'],['Perdidos','losses'],['Empates','draws'],...(row.no_contests==null?[]:[[recordCopy('no_contests'),'no_contests']])].map(([label,key])=>'<div><strong>'+number(row[key])+'</strong><span>'+label+'</span></div>').join('')+'</div>';
const countries=()=>countryOptions(getLocale()||'es');
const countryLabel=code=>countries().find(c=>c.value===code)?.label||'';
function countryCode(value){
 const key=foldSport(value);if(!key)return '';
 return countries().find(c=>foldSport(c.label)===key||c.value.toLowerCase()===key)?.value||null;
}

export const sportLevelTone=level=>level==='professional'?'professional':level==='amateur'?'amateur':'neutral';
function sportCard(row){
 const ls=asList(row.licenses).filter(l=>l.kind==='competitor');const id=row.example?row.demoKey:row.id;
 return '<article class="kx-card-summary" data-sport-tone="'+sportLevelTone(row.level)+'"><div class="kx-card-cover"><img src="'+esc(portrait(row))+'" alt=""><span>'+ (row.example?'EJEMPLO · DATOS FICTICIOS':'CARNET DEPORTIVO')+'</span></div><div class="kx-card-summary-body"><h3>'+esc(row.name)+'</h3><p class="kx-card-muted">'+esc([levels[row.level]||'',countryLabel(row.country),row.zone||'Zona no publicada'].filter(Boolean).join(' · '))+'</p><p class="kx-card-issuer">'+esc(ls[0]?.issuer||'Sin licencias de competición publicadas')+'</p>'+totals(row)+'<button type="button" class="btn btn-ghost" '+(row.example?'data-sport-demo':'data-sport-detail')+'="'+esc(id)+'">Abrir carnet</button></div></article>';
}
function setCardScreen(html){setMainHtml(html); const h=document.querySelector('#kx-card-full h1');if(h){h.tabIndex=-1;h.focus({preventScroll:true});} }
function renderCredential(row,{onBack}={}){
 const ls=asList(row.licenses);const history=asList(row.history);const verifiedCount=history.filter(b=>!!b.verified_issuer).length;
 const social=row.social_id&&uuid(row.social_id)?'<button type="button" class="btn btn-ghost" data-sport-social="'+esc(row.social_id)+'">Ver perfil en Combat Social</button>':'';
 const licenses=ls.length?ls.map(l=>'<div class="kx-card-license"><div><strong>'+esc(l.issuer)+'</strong><small>'+esc([l.discipline,kinds[l.kind]||l.kind,l.category].filter(Boolean).join(' · '))+'</small></div><div><strong>'+esc(stateLabel(l,row.example))+'</strong><small>Hasta '+esc(displayDate(l.valid_until))+'</small></div></div>').join(''):'<p class="kx-card-muted">No hay licencias publicadas.</p>';
 const ledger=row.history_visible?(history.length?'<ol class="kx-card-history">'+history.map(b=>'<li><time datetime="'+esc(b.date)+'">'+esc(displayDate(b.date))+'</time><div><strong>'+esc(b.event)+'</strong><small>'+esc(b.discipline)+'</small>'+boutValidationHtml(b,getLocale(),row.example)+'</div><div>'+(b.opponent_id&&uuid(b.opponent_id)?'<button class="btn btn-ghost btn-sm" data-sport-opponent="'+esc(b.opponent_id)+'">'+esc(b.opponent||'Rival publicado')+'</button>':esc(b.opponent||'Rival no publicado'))+'</div><strong data-outcome="'+esc(b.outcome)+'">'+esc(outcomes[b.outcome]||'—')+'</strong></li>').join('')+'</ol>':'<p class="kx-card-muted">Aún no hay combates detallados.</p>'):'<p class="kx-card-muted">Historial no publicado. Esto no equivale a cero combates.</p>';
 const digitalLink=!row.example&&uuid(row.id)?'https://kombax.es/?sport_id='+encodeURIComponent(row.id)+'#discover':'';
 const digitalAccess=digitalLink?'<section class="kx-card-digital-access"><h2>'+esc(t('profile.sportId.digitalIdentity'))+'</h2><dl><div><dt>ID</dt><dd style="overflow-wrap:anywhere">'+esc(row.id)+'</dd></div><div><dt>'+esc(t('profile.sportId.digitalStatus'))+'</dt><dd>'+esc(t('profile.sportId.digitalVisible'))+'</dd></div><div><dt>'+esc(t('profile.sportId.validUntil'))+'</dt><dd>'+esc(t('profile.sportId.digitalValidity'))+'</dd></div></dl><a href="'+esc(digitalLink)+'" aria-label="'+esc(t('profile.sportId.digitalAccess'))+'">'+qrSvg(digitalLink,{size:112,margin:4})+'</a><p class="kx-card-muted">'+esc(t('profile.sportId.digitalAccess'))+'</p></section>':'';
 const meta=[['Edad',row.age!=null?row.age+' años':'No publicada'],['Club declarado',row.linked_club?.name||row.club||'No publicado'],['País de actividad',countryLabel(row.country)||'No publicado'],['Zona',row.zone||'No publicada'],['Nivel',levels[row.level]||'Sin indicar']];
 const historyNote=row.example?localizeSystemText('Rivales y combates ficticios.'):B('historyNote');
 setCardScreen('<section id="kx-card-full"><button type="button" id="kx-card-back" class="btn btn-ghost">Volver a Descubrir</button><article class="kx-card-credential" data-sport-tone="'+sportLevelTone(row.level)+'"><div class="kx-card-brand"><span class="kx-card-brand-lockup"><img src="'+esc(KOMBAX_BRAND.symbolWhite||KOMBAX_BRAND.symbol)+'" alt="Kombax"></span><span class="kx-card-brand-type">'+(row.example?'EJEMPLO FICTICIO':'IDENTIDAD DEPORTIVA')+'</span></div><div class="kx-card-identity"><div><span class="kx-card-eyebrow">CARNET DEPORTIVO</span>'+((row.level==='amateur'||row.level==='professional')?'<span class="kx-card-level-badge">'+esc(localizeSystemText(levels[row.level]))+'</span>':'')+'<h1>'+esc(row.name)+'</h1>'+(row.example?'':'<div data-kx-sid-athlete="'+esc(row.id)+'"></div>')+'<dl>'+meta.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+(asList(row.disciplines).length?'<p class="kx-card-declared">Disciplinas declaradas: '+esc(row.disciplines.join(' · '))+'</p>':'')+'</div><img class="kx-card-main-photo" src="'+esc(portrait(row))+'" alt=""></div>'+digitalAccess+'<section data-sport-organization-links></section><section><h2>Vinculación federativa</h2>'+licenses+'</section>'+totals(row)+summaryValidationHtml(row,{lang:getLocale(),marks:row.clubRecordMarks,demo:row.example})+'</article><div class="kx-card-actions">'+social+'</div><section class="kx-card-ledger"><h2>Historial de combates</h2><p class="kx-card-muted">'+esc(historyNote)+'</p>'+(row.history_visible&&row.fights!=null&&verifiedCount?'<p class="kx-card-muted">'+esc(federationBoutHistoryCount(verifiedCount))+'</p>':'')+ledger+'</section></section>');
 const wrap=document.getElementById('kx-card-full');if(!row.example&&wrap)void import('../ui/sport-id.js').then(m=>m.fillSportIdBadges(wrap)).catch(()=>{});
 if(row.organizations)void import('./sport-card-organizations.js').then(m=>{if(wrap?.isConnected)m.insertSportAffiliations(wrap.querySelector('[data-sport-organization-links]'),row.organizations);}).catch(()=>{});
 wrap.querySelector('#kx-card-back').onclick=onBack||(()=>renderSportDirectory({view:'catalog'}));
 wrap.querySelector('[data-sport-social]')?.addEventListener('click',()=>import('./public-profile.js').then(m=>m.openKombaxPublicProfile(row.social_id)));
 wrap.querySelectorAll('[data-sport-opponent]').forEach(x=>x.onclick=()=>openSportDetail(x.dataset.sportOpponent,{onBack:()=>releaseReady('federationBoutValidation20239')&&!row.example?openSportDetail(row.id,{onBack}):renderCredential(row,{onBack})}));
}
export async function openSportDetail(id,{onBack=null}={}){
 const viewer=state.session,space=readWorkspaceLocation();if(!uuid(id)||!viewer?.id||viewer.support_mode)return;
 const live=()=>state.session===viewer&&readWorkspaceLocation()===space&&!viewer.support_mode;
 try{const data=await rpc('kx_sport_card_extensions_r280',{p_athlete:id});if(!live())return;if(!data||data.id!==id){toast('Ficha no disponible.','warning');return;}const [portraitUrl,organizations,marks,clubRecordMarks]=await Promise.all([resolveCarnetPortrait(data.portrait_key),rpc('kx_sport_card_collaboration_r287',{p_athlete:id}).catch(()=>null),releaseReady('federationBoutValidation20239')&&data.history_visible===true?rpc('kx_sport_card_verified_history_20239',{p_athlete:id}).then(v=>Array.isArray(v)?v:null).catch(()=>null):[],releaseReady('sportRecordClubValidation20247')&&Number.isSafeInteger(data.fights)?rpc('kx_sport_card_club_record_validation_20247',{p_athlete:id}).then(v=>Array.isArray(v)?v:null).catch(()=>null):[]]);if(live()){const history=mergeFederationValidation(data.history,marks);renderCredential({...data,history,portraitUrl,organizations,clubRecordMarks},{onBack});}}catch{if(live())toast('No se pudo consultar la ficha deportiva.','warning');}
}
export async function renderSportDirectory(options={}){const {renderDiscoverPage}=await import('./kombax-discovery.js');return renderDiscoverPage({...options,view:options.view||(options.issuer||options.detail?'catalog':'opportunities')});}
const choice=(value,label)=>'<option value="'+esc(value)+'">'+esc(label)+'</option>';
export function mountSportsCatalog(host,{issuer,onBack}={}){
 if(!host||!state.session?.id)return;
 const issuerId=uuid(issuer)?issuer:null;
 const issuerPlaceholder=localizeSystemText(issuerId ? 'Federación seleccionada' : 'Cualquier federación');
 const issuerDisabled=issuerId ? ' disabled' : '';
 host.innerHTML='<header class="kx-card-section kx-discover-section"><span class="kx-card-eyebrow">KOMBAX · DESCUBRIR</span><h2>Directorio deportivo</h2><p class="kx-card-muted">Encuentra carnets por país y disciplina, sin depender de la disponibilidad para competir.</p></header><form class="kx-geo-search" data-sport-find> <div class="kx-geo-primary">  <label><span>Nombre deportivo</span><input name="query" type="search" maxlength="100" placeholder="Ej. Lucía Vega"></label>  <label><span>País de actividad</span><input name="country" list="kx-card-countries" maxlength="90" autocomplete="off" placeholder="Todos los países"><datalist id="kx-card-countries">'+countries().map(c=>'<option value="'+esc(c.label)+'" label="'+esc(c.value)+'"></option>').join('')+'</datalist></label>  <label><span>Disciplina</span><input name="discipline" list="kx-card-disciplines" maxlength="80" autocomplete="off" placeholder="Ej. MMA, boxeo, BJJ"><datalist id="kx-card-disciplines">'+Object.entries(DISCIPLINE_GROUPS).flatMap(([g,ds])=>ds.map(d=>'<option value="'+esc(d)+'" label="'+esc(g)+'"></option>')).join('')+'</datalist></label> </div> <div class="kx-geo-shortcuts" aria-label="Disciplinas frecuentes">'+SPORT_POPULAR.map(d=>'<button type="button" class="btn btn-ghost btn-sm" aria-pressed="false" data-sport-discipline="'+esc(d)+'">'+esc(d)+'</button>').join('')+'</div> <details class="kx-geo-advanced"><summary>Más filtros <span data-geo-advanced-count></span></summary>  <div class="kx-geo-primary">   <label><span>Nombre del club</span><input name="club" type="search" maxlength="100" placeholder="Cualquier club"></label>   <label><span>Zona o ciudad</span><input name="zone" maxlength="80" placeholder="Ej. Girona"></label>   <label><span>Federación</span><input name="issuer" maxlength="100" placeholder="'+esc(issuerPlaceholder)+'"'+issuerDisabled+'></label>   <label><span>Nivel</span><select name="level">'+Object.entries(levels).map(([v,l])=>choice(v,v?l:'Todos')).join('')+'</select></label>   <label><span>Vigencia de licencia</span><select name="validity">'+[['all','Todas'],['current','Vigente'],['expired','Caducada'],['pending','Pendiente'],['revoked','Revocada']].map(([v,l])=>choice(v,l)).join('')+'</select></label>  </div> </details> <div class="kx-card-actions"><button class="btn btn-primary" type="submit">Buscar fichas</button><button class="btn btn-ghost" type="reset">Limpiar</button></div></form><p data-sport-count aria-live="polite"></p><div class="kx-card-grid" data-sport-list></div><button hidden class="btn btn-ghost" type="button" data-sport-more>Cargar más</button>'+(state.session?.id&&!state.session.support_mode?'<details class="kx-card-examples" open><summary>Ver tres carnets de ejemplo</summary><div data-sport-examples></div></details>':'')+'';
 const form=host.querySelector('form'),list=host.querySelector('[data-sport-list]'),notice=host.querySelector('[data-sport-count]'),more=host.querySelector('[data-sport-more]');
 let serial=0,offset=0,snapshot={};
 const back=()=>renderSportDirectory({view:'catalog',issuer,onBack});
 async function load(append=false){
  const n=++serial;
  if(!append){const f=new FormData(form);const v=k=>String(f.get(k)||'').trim();snapshot={p_query:v('query'),p_issuer:issuerId,p_issuer_name:v('issuer'),p_discipline:disciplineName(v('discipline')),p_zone:v('zone'),p_country:countryCode(v('country'))||'',p_club:v('club'),p_validity:v('validity')||'all',p_level:v('level')};list.textContent='';offset=0;}
  notice.textContent='Buscando fichas…';more.hidden=true;
  try{
   const data=asList(await rpc('kx_sport_catalog_geo_r280',{...snapshot,p_offset:offset}));if(n!==serial||!host.isConnected)return;
   const page=data.slice(0,20);list.insertAdjacentHTML('beforeend',page.map(sportCard).join(''));offset+=page.length;more.hidden=data.length<=20;
   notice.textContent=offset?(offset===1?'1 ficha mostrada':offset+' fichas mostradas'):'No se encontraron fichas con esos filtros.';
  }catch{if(n===serial)notice.textContent='No se pudo consultar el directorio en este entorno. Los ejemplos no son resultados reales.';}
 }
 const input=form.elements.namedItem('country');const disc=form.elements.namedItem('discipline');
 const setActive=()=>host.querySelectorAll('[data-sport-discipline]').forEach(b=>b.setAttribute('aria-pressed',String(foldSport(b.dataset.sportDiscipline)===foldSport(disciplineName(disc.value)))));
 const moreCount=()=>{const f=new FormData(form);const n=['club','zone','issuer','level','validity'].filter(k=>f.get(k)&&f.get(k)!=='all').length;host.querySelector('[data-geo-advanced-count]').textContent=n?'· '+n+' activos':'';};
 form.addEventListener('input',()=>{input.setCustomValidity('');input.removeAttribute('aria-invalid');setActive();moreCount();});
 host.querySelectorAll('[data-sport-discipline]').forEach(b=>b.onclick=()=>{disc.value=b.getAttribute('aria-pressed')==='true'?'':b.dataset.sportDiscipline;setActive();form.requestSubmit();});
 form.addEventListener('submit',e=>{e.preventDefault();if(countryCode(input.value)===null){input.setCustomValidity('Elige un país del listado.');input.setAttribute('aria-invalid','true');input.reportValidity();return;}void load();});
 form.addEventListener('reset',e=>{e.preventDefault();for(const k of ['query','country','discipline','club','zone','issuer','level','validity']){const field=form.elements.namedItem(k);field.value=k==='validity'?'all':'';}input.setCustomValidity('');input.removeAttribute('aria-invalid');setActive();moreCount();void load();});

 list.addEventListener('click',e=>{const b=e.target.closest('[data-sport-detail]');if(b)void openSportDetail(b.dataset.sportDetail,{onBack:back});});
 more.onclick=()=>load(true);
 const creatorSession=state.session;
 if(creatorSession?.id&&!creatorSession.support_mode){
  const creation=document.createElement('button');creation.type='button';creation.className='btn btn-primary';creation.dataset.sportCreation='';creation.textContent=sportCreationCopy('title');
  creation.onclick=async()=>{const m=await import('./sport-card-creation.js');if(host.isConnected&&state.session===creatorSession)await m.openSportCreation();};
  host.querySelector(':scope > header')?.append(creation);
 }
 const examplesHost=host.querySelector('[data-sport-examples]');
 if(examplesHost)void renderSportExamples(examplesHost,{onBack:back});
 void load();
}
// The portrait is fetched only through the authenticated carnet Storage URL.
// Embed the small JPEG bytes in the print copy, never the temporary signed URL.
async function ownCarnetPortrait(path){
 if(!path)return '';
 try{const signed=await resolveCarnetPortrait(path);if(!signed)return '';const url=new URL(signed),base=new URL(window.UW_CONFIG?.supabase?.url);if(url.protocol!=='https:'||url.origin!==base.origin||!url.pathname.startsWith('/storage/v1/object/sign/kx-sport-carnet/'))return '';
 const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(6000)});if(!response.ok||!/^image\/jpeg(?:;|$)/i.test(response.headers.get('content-type')||''))return '';
 const bytes=await response.blob();if(bytes.size>524288)return '';
 return await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>resolve('');reader.readAsDataURL(bytes);});}catch{return '';}
}
async function ownCompetitiveWeight(profileId){
 try{const d=await repos.discovery.profile(profileId);if(d?.competitor_profile_id!==profileId)return '';
 const min=d.public_weight_min_kg,max=d.public_weight_max_kg;if(min==null||max==null||!Number.isFinite(Number(min))||!Number.isFinite(Number(max))||Number(min)>Number(max))return '';
 return Number(min)===Number(max)?Number(min)+' kg':Number(min)+'–'+Number(max)+' kg';}catch{return '';}
}
function pickName(r){return r&&r.name?r.name:'Competidor';}
export async function openSportEditor(profile,{openPublish=false}={}){
 const viewer=state.session,space=readWorkspaceLocation();if(!viewer?.id||viewer.support_mode)return;
 const currentContext=captureCommerceContext({anchor:null});const live=()=>state.session===viewer&&readWorkspaceLocation()===space&&!viewer.support_mode&&currentContext();
 const assert=()=>{if(!live())throw Error('NOT_AUTHORIZED');};
 try{
 const data=await rpc('kx_sport_mine_r280',{p_competitor:profile.id});if(!live())return;const pub=await rpc('kx_directory_self_status_v3',{p_competitor:profile.id});if(!live())return;const a=data?.athlete||{},P=sportPublicationCopy(getLocale());const field=(name,label)=>({name,label,type:'number',min:0,max:99999,value:a[name]??''});
 const recordEditor=releaseReady('sportRecordScope20236');
 const firstDiscipline=asList(a.declared_disciplines).find(d=>SPORT_DISCIPLINES.includes(d))||'';
 const rest=asList(a.declared_disciplines).filter(d=>d!==firstDiscipline).join(', ');

 const settings=(publish)=>{
 if(!live()||a.withdrawn_at||(publish&&!pub.can_publish)||(!publish&&pub.published))return;
 const draft=publish!==true, saved=pub.published?pub.saved||{}:{}, chosen=pub.published?pub.category||{}:{};
 const action=draft?P[3]:!a.id?P[0]:pub.published?P[1]:P[2];
 const {wrap:editor}=openForm({title:action,subtitle:draft?P[6]:P[4]+' '+P[15],fields:[
 {name:'name',label:'Nombre deportivo',required:true,maxLength:publish?90:100,value:a.display_name||profile.nombre_publico||''},
 {name:'zone',label:'Zona',maxLength:80,value:a.zone||''},
 {name:'country',label:'País donde entrenas o compites (opcional)',type:'select',value:a.country_code||'',options:[{value:'',label:'No publicar país'},...countries()]},
 {name:'discipline',label:'Disciplina principal (opcional)',type:'select',value:firstDiscipline,options:[{value:'',label:'Sin indicar'},...SPORT_DISCIPLINES.map(d=>({value:d,label:d}))]},
 {name:'other_disciplines',label:'Otras disciplinas',value:rest,maxLength:480,help:'Sepáralas por comas. Ejemplo: BJJ, Boxeo. No equivale a una licencia.'},
 {name:'club',label:'Club que deseas mostrar',maxLength:100,value:a.public_club||''},
 {name:'level',label:'Nivel competitivo',type:'select',required:publish,value:a.competition_level||'',options:Object.entries(levels).filter(([value])=>!publish||['','amateur','professional'].includes(value)).map(([value,label])=>({value,label}))},
 ...(recordEditor&&a.id?[]:[field('fights','Combates totales'),field('wins','Ganados'),field('losses','Perdidos'),field('draws','Empates')]),
 ...(publish?[{name:'social',label:'Enlazar a Combat Social',type:'checkbox',value:a.social_opt_in===true},
 {name:'age',label:'Mostrar mi edad, no mi fecha de nacimiento',type:'checkbox',value:pub.full_card===true&&a.show_age===true},
 {name:'history',label:'Mostrar mi historial de combates',type:'checkbox',value:pub.full_card===true&&a.show_history===true},
 {name:'opponent',label:'Permitir que otros enlacen mi carnet cuando anoten un combate conmigo',type:'checkbox',value:a.allow_opponent_link===true},
 {name:'web_country',label:P[7],type:'checkbox',value:Boolean(saved.country)},
 {name:'web_region',label:P[8],type:'checkbox',value:Boolean(saved.region)},
 {name:'web_club',label:P[9],type:'checkbox',value:Boolean(saved.club)},
 {name:'category_discipline',label:t('profile.sportId.directoryDiscipline'),maxLength:80,value:chosen.discipline||'',help:P[11]},
 {name:'category_weight',label:P[10],type:'number',min:'0.01',max:'400',step:'0.01',value:chosen.weight??''}]:[])
 ],submitText:action,closeOnlyOwned:true,onSubmit:async v=>{
 if(!live())throw Error('NOT_AUTHORIZED');
 const n=k=>v[k]===''||v[k]==null?null:Number(v[k]),summary=k=>recordEditor&&a.id?(a[k]??null):n(k),weight=publish?n('category_weight'):null;
 const category=weight!==null?String(v.category_discipline||v.discipline||'').trim():null;
 if(weight!==null&&(!category||!Number.isFinite(weight)||weight<=0||weight>400))throw Error(t('profile.sportId.directoryCategory'));
 const out=await directoryCardScopedWrite(recordEditor?'saveMetadata':'save',{p_competitor:profile.id,p_name:v.name,p_zone:v.zone,p_publish:publish===true,p_social:v.social===true,p_fights:summary('fights'),p_wins:summary('wins'),p_losses:summary('losses'),p_draws:summary('draws'),p_show_age:v.age===true,p_show_history:v.history===true,p_allow_opponent_link:v.opponent===true,p_level:v.level||'',p_club:v.club||'',p_country:v.country||'',p_disciplines:disciplineList([v.discipline,v.other_disciplines].filter(Boolean).join(',')),p_web_country:v.web_country===true,p_web_region:v.web_region===true,p_web_club:v.web_club===true,p_category_discipline:category,p_category_weight:weight,p_notice_version:publish?SPORT_WEB_NOTICE_VERSION:null},()=>{assert();if(!editor.isConnected)throw Error('NOT_AUTHORIZED');});
 if(!out?.id||out.published!==(publish===true))throw Error(t('profile.sportId.directoryUnavailable'));
 const [verified,visibility]=await Promise.all([rpc('kx_sport_mine_r280',{p_competitor:profile.id}),rpc('kx_directory_self_status_v3',{p_competitor:profile.id})]);assert();if(!editor.isConnected||verified?.athlete?.id!==out.id||verified.athlete.display_name!==String(v.name||'').trim()||visibility?.published!==(publish===true)||publish&&visibility.notice_confirmed!==true)throw Error(t('profile.sportId.directoryUnavailable'));
 if(live()){toast(publish?P[12]:P[13]);if(recordEditor&&!a.id&&uuid(out.id)&&wrap?.isConnected&&!wrap.querySelector('[data-card-bouts]')){const b=document.createElement('button');b.type='button';b.className='btn btn-primary';b.dataset.cardBouts='';b.textContent=recordCopy('title');wrap.querySelector('.row-actions')?.append(b);b.onclick=()=>{if(live())void import('./sport-record-editor.js').then(m=>live()&&m.openSportRecordEditor({athlete:out.id,kind:'holder',context:profile.id}));};}}
 }});
 if(publish){const privacy=document.createElement('a');privacy.href='/privacy.html';privacy.target='_blank';privacy.rel='noopener noreferrer';privacy.textContent=P[5];const actions=editor.querySelector('.modal-actions');actions?.before(privacy);}
 };

 const statusCopy=sportPublicationWebStatus(getLocale());
 const historyLabel=recordEditor?recordCopy('title'):'Gestionar historial';
 const publicLink=pub.published===true&&/^kx-[a-f0-9]{32}$/.test(pub.slug||'')?'<a class="btn btn-ghost" href="/directorio-deportivo?carnet='+esc(pub.slug)+'" target="_blank" rel="noopener noreferrer">'+esc(statusCopy[2])+'</a>':'';
 const {wrap}=openDetail({title:pickName({name:a.display_name})+' · Mi carnet',subtitle:'Gestiona tu visibilidad y tu historial declarado.',body:'<section class="card" data-sport-public-status><strong>'+esc(statusCopy[a.withdrawn_at||!pub.published?1:0])+'</strong>'+publicLink+'</section>'+(!a.withdrawn_at?'<p>'+esc(pub.can_publish?P[14]:sportPublicationReason(getLocale(),pub.reason)||P[6])+'</p>':'')+'<div class="row-actions">'+(a.withdrawn_at?'<p>'+esc(t('profile.sportId.digitalWithdrawn'))+'</p>':((pub.can_publish?'<button type="button" class="btn btn-primary" data-card-settings>'+esc(!a.id?P[0]:pub.published?P[1]:P[2])+'</button>':'')+(!pub.published?'<button type="button" class="btn btn-ghost" data-card-draft>'+esc(P[3])+'</button>':'')+(pub.published?'<button type="button" class="btn btn-ghost" data-kx-directory-consent>'+esc(P[16])+'</button>':'')))+(a.id&&!a.withdrawn_at?'<button type="button" class="btn btn-ghost" data-digital-print>'+esc(t('profile.sportId.print'))+'</button>':'')+(a.id?'<button type="button" class="btn btn-ghost" data-digital-lifecycle>'+esc((a.withdrawn_at?t('profile.sportId.digitalRestore'):t('profile.sportId.digitalWithdraw')))+'</button>':'')+''+(a.id?'<button class="btn btn-ghost" data-card-bouts>'+esc(historyLabel)+'</button>'+((recordEditor&&!a.withdrawn_at)?'<button class="btn btn-ghost" data-card-record-scope>'+esc(recordCopy('scope'))+'</button>':'')+'<button class="btn btn-ghost" data-card-links>Imagen, club y federación</button>':'')+'<button class="btn btn-ghost" data-card-organization-inbox>'+esc(sportOrgText(7))+'</button></div>'});
 wrap.querySelector('[data-card-settings]')?.addEventListener('click',()=>settings(true));wrap.querySelector('[data-card-draft]')?.addEventListener('click',()=>settings(false));wrap.querySelector('[data-digital-lifecycle]')?.addEventListener('click',()=>{if(!live())return;const restoring=!!a.withdrawn_at,label=restoring?t('profile.sportId.digitalRestore'):t('profile.sportId.digitalWithdraw');confirmDialog(label,restoring?t('profile.sportId.digitalRestoreConfirm'):t('profile.sportId.digitalWithdrawConfirm'),async()=>{if(!live())throw Error('NOT_AUTHORIZED');const result=await write('kx_sport_digital_lifecycle_v1',{p_competitor:profile.id,p_athlete:a.id,p_action:restoring?'restore':'withdraw'});if(result?.id!==a.id||result.withdrawn!==!restoring)throw Error('NOT_AUTHORIZED');toast((restoring?t('profile.sportId.digitalRestoreConfirm'):t('profile.sportId.digitalWithdrawn')));},{danger:!restoring,confirmText:label});});wrap.querySelector('[data-kx-directory-consent]')?.addEventListener('click',()=>{if(!live())return;confirmDialog(P[16],t('profile.sportId.directoryWithdrawNote'),async()=>{if(!live())throw Error('NOT_AUTHORIZED');await directoryCardScopedWrite('withdraw',{p_competitor:profile.id},assert);const verified=await rpc('kx_directory_self_status_v3',{p_competitor:profile.id});assert();if(verified?.published!==false)throw Error(t('profile.sportId.directoryUnavailable'));if(live())toast(t('profile.sportId.directoryInactive'));},{danger:true,confirmText:P[16]});});
 void mountDirectoryPortrait({wrap,profileId:profile.id,live});
 if(releaseReady('federationDirectoryDelegationWithdrawals20234')){
  const {federationDirectoryCopy}=await import('../i18n/federation-directory-publication-copy.js');
  if(live()&&wrap.isConnected){const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.dataset.fedDirectoryMine='';b.textContent=federationDirectoryCopy('mine');wrap.querySelector('.row-actions')?.append(b);
  b.onclick=async()=>{if(!live()||!wrap.isConnected)return;const m=await import('./federation-directory-publication.js');if(live()&&wrap.isConnected)await m.openFederationDirectoryGrants();};}
 }

 const digitalPrintButton=wrap.querySelector('[data-digital-print]');
 if(digitalPrintButton){
  const photoBox=document.createElement('section');photoBox.className='card';photoBox.innerHTML='<h3>'+esc(PP(0))+'</h3><p>'+esc(PP(2))+'</p><input data-digital-print-photo type="file" accept="image/jpeg,image/png,image/webp" aria-label="'+esc(PP(0))+'"><img alt="" hidden style="width:100px;max-width:100%;height:auto"><button data-digital-print-clear type="button" class="btn btn-ghost">'+esc(PP(1))+'</button><p role="status" aria-live="polite"></p>';
  digitalPrintButton.parentElement.after(photoBox);
  const input=photoBox.querySelector('input'),img=photoBox.querySelector('img'),clear=photoBox.querySelector('button'),msg=photoBox.querySelector('[aria-live=polite]');let chosen=null,seq=0,decoding=false;
  const active=()=>live()&&wrap.isConnected;
  const draw=()=>{digitalPrintButton.disabled=decoding;clear.disabled=chosen===''&&!decoding;img.hidden=!chosen;if(chosen)img.src=chosen;else img.removeAttribute('src');};
  const dispose=()=>{++seq;chosen='';decoding=false;input.value='';img.removeAttribute('src');img.hidden=true;};
  const observer=new MutationObserver(()=>{if(!active()){dispose();observer.disconnect();window.removeEventListener('pagehide',dispose);}});observer.observe(document.body,{childList:true,subtree:true});window.addEventListener('pagehide',dispose,{once:true});
  clear.onclick=()=>{if(!active())return;dispose();msg.textContent='';draw();};
  input.onchange=async()=>{if(!active())return;const version=++seq;chosen='';decoding=true;msg.textContent=PP(5);draw();try{const next=await makeClubPortrait(input.files[0],()=>active()&&seq===version);if(!active()||seq!==version)return;chosen=next;msg.textContent=PP(3);}catch{if(active()&&seq===version){input.value='';msg.textContent=t('profile.sportId.photoError');}}finally{if(active()&&seq===version){decoding=false;draw();}}};
  digitalPrintButton.addEventListener('click',()=>{if(!active()||decoding)return;const version=seq,photo=chosen;void printDigitalSport({
   isCurrent:()=>active()&&!decoding&&seq===version&&chosen===photo,
   options:{title:t('profile.sportId.digitalIdentity'),lang:getLocale()},
   load:async()=>{const out=await rpc('kx_sport_mine_r280',{p_competitor:profile.id});const athlete=out?.athlete;if(!athlete||athlete.id!==a.id||athlete.withdrawn_at)throw Error(t('profile.sportId.invalid'));let publicSlug='';if(athlete.visible===true){try{const status=await rpc('kx_directory_self_status_v3',{p_competitor:profile.id});if(status?.published===true&&/^kx-[a-f0-9]{32}$/.test(status.slug)){const published=await backend.publicRpc('kx_directory_profile_v2',{p_slug:status.slug});if(published?.slug===status.slug)publicSlug=status.slug;}}catch{/* A private copy has no public QR. */}}const [portrait,weightLabel]=await Promise.all([photo===null?ownCarnetPortrait(athlete.portrait_storage_key):photo,ownCompetitiveWeight(profile.id)]);return {athlete,levelLabel:levels[athlete.competition_level]||'',publicSlug,portrait,weightLabel};},
   onError:e=>{if(active())toast(humanError(e)||t('profile.sportId.invalid'),'error');}
  });});draw();
 }
 wrap.querySelector('[data-card-bouts]')?.addEventListener('click',()=>{if(!live())return;if(recordEditor&&!a.withdrawn_at)void import('./sport-record-editor.js').then(m=>live()&&m.openSportRecordEditor({athlete:a.id,kind:'holder',context:profile.id}));else if(!recordEditor)void openMyBouts(profile);});
 wrap.querySelector('[data-card-record-scope]')?.addEventListener('click',()=>{if(live())void import('./sport-record-editor.js').then(m=>live()&&m.openSportRecordPermissions({athlete:a.id,competitor:profile.id}));});
 wrap.querySelector('[data-card-links]')?.addEventListener('click',()=>openCarnetMediaAndLinks({athlete:a,profile}));
 wrap.querySelector('[data-card-organization-inbox]')?.addEventListener('click',()=>import('./sport-card-organizations.js').then(m=>m.openSportAthleteOrganizationInbox()));
 if(openPublish&&pub.can_publish&&!a.withdrawn_at&&live())settings(true);
 }catch(error){toast(humanError(error),'error');}
}
async function openMyBouts(profile){
 try{
 const data=asList(await rpc('kx_sport_my_bouts_r280',{p_competitor:profile.id}));
 const edit=(b={})=>openForm({title:b.id?'Editar combate':'Añadir combate',subtitle:b.rivalName?'Rival enlazado: '+b.rivalName:'Historial declarado. Si no has enlazado rival, su identidad no será pública.',fields:[{name:'date',label:'Fecha',type:'date',required:true,value:b.bout_date||''},{name:'event',label:'Evento',required:true,maxLength:120,value:b.event_name||''},{name:'discipline',label:'Disciplina',required:true,maxLength:80,value:b.discipline||''},{name:'outcome',label:'Resultado',type:'select',required:true,value:b.outcome||'win',options:Object.entries(outcomes).map(([value,label])=>({value,label}))}],submitText:'Guardar combate',onSubmit:async v=>{const oid=String(b.opponent_athlete_id||'').trim();if(oid&&!uuid(oid))throw new Error('El identificador del carnet no es válido.');await write('kx_sport_save_bout_r280',{p_competitor:profile.id,p_id:b.id||null,p_date:v.date,p_event:v.event,p_discipline:v.discipline,p_outcome:v.outcome,p_opponent:oid||null,p_remove:false});toast('Combate guardado.');}});
 const choose=(b={})=>{
  const {wrap}=openDetail({title:'Buscar rival opcional',subtitle:'Solo verás carnets visibles que permiten ser enlazados en historiales.',body:'<form data-rival-form><label>Nombre del rival <input name="name" type="search" minlength="2" maxlength="100" required></label><div class="row-actions"><button class="btn btn-primary" type="submit">Buscar rival</button><button class="btn btn-ghost" type="button" data-rival-skip>Continuar sin vincular</button></div></form><div data-rival-results aria-live="polite"></div>'});
  const form=wrap.querySelector('form'),results=wrap.querySelector('[data-rival-results]');let serial=0;
  wrap.querySelector('[data-rival-skip]').onclick=()=>edit({...b,opponent_athlete_id:null,rivalName:null});
  form.onsubmit=async e=>{e.preventDefault();const n=++serial,value=String(new FormData(form).get('name')||'').trim();if(value.length<2)return;results.textContent='Buscando…';
   try{const rows=asList(await rpc('kx_sport_find_opponents_r280',{p_query:value}));if(n!==serial||!wrap.isConnected)return;results.innerHTML=rows.length?rows.map(r=>'<button type="button" class="btn btn-ghost" data-rival-choice="'+esc(r.id)+'">'+esc(r.name)+(r.zone?' · '+esc(r.zone):'')+'</button>').join(' '):'No hay carnets enlazables con ese nombre.';
    results.querySelectorAll('[data-rival-choice]').forEach(x=>x.onclick=()=>{const r=rows.find(y=>y.id===x.dataset.rivalChoice);if(r)edit({...b,opponent_athlete_id:r.id,rivalName:r.name});});
   }catch{if(n===serial)results.textContent='No se pudo buscar. Puedes continuar sin vincular.';}
  };
 };

 const {wrap}=openDetail({title:'Mi historial de combates',subtitle:'Solo aparece en el carnet si lo has activado.',body:'<button type="button" class="btn btn-primary" data-bout-add>Añadir combate</button><ul class="kx-card-history">'+data.map(b=>'<li><time>'+esc(displayDate(b.bout_date))+'</time><strong>'+esc(b.event_name)+'</strong><span>'+esc(outcomes[b.outcome])+'</span><div><button class="btn btn-ghost btn-sm" data-bout-edit="'+esc(b.id)+'">Editar</button><button class="btn btn-ghost btn-sm" data-bout-remove="'+esc(b.id)+'">Quitar</button></div></li>').join('')+'</ul>'});
 wrap.querySelector('[data-bout-add]').onclick=()=>choose();
 wrap.querySelectorAll('[data-bout-edit]').forEach(b=>b.onclick=()=>choose(data.find(d=>d.id===b.dataset.boutEdit)));
 wrap.querySelectorAll('[data-bout-remove]').forEach(b=>b.onclick=()=>openForm({title:'Quitar este combate del historial',fields:[{name:'confirm',type:'checkbox',label:'Confirmar que quiero quitar este combate'}],submitText:'Quitar combate',onSubmit:async v=>{if(!v.confirm)throw new Error('Confirma que quieres quitarlo.');await write('kx_sport_save_bout_r280',{p_competitor:profile.id,p_id:b.dataset.boutRemove,p_date:null,p_event:null,p_discipline:null,p_outcome:null,p_opponent:null,p_remove:true});toast('Combate retirado.');}}));
 }catch(e){toast(humanError(e),'error');}
}

export async function openSportIssuer(profileId){
 try{
  const licenses=await rpc('kx_sport_issuer_list_r280',{p_issuer:profileId});
  const {wrap}=openDetail({title:'Licencias del directorio',subtitle:'Registro y verificación desactivados en el piloto.',body:`<div class="row-actions"><button type="button" class="btn btn-primary" data-sport-federation-card>${esc(sportOrgText(0))}</button><button type="button" class="btn btn-ghost" data-sport-requests>Solicitudes de deportistas</button></div><div class="kx-fed-table">${licenses.map(l=>`<article><div><strong>${esc(l.name)}</strong><p>${esc(l.discipline)} · ${esc(kinds[l.kind]||l.kind)} · ${esc(l.season)} · ${esc(statuses[l.status]||l.status)}</p></div></article>`).join('')}</div>`});
  wrap.querySelector('[data-sport-federation-card]')?.addEventListener('click',()=>import('./sport-card-organizations.js').then(m=>m.openSportsOrganizationDrafts(profileId,'federacion')));
  wrap.querySelector('[data-sport-requests]')?.addEventListener('click',async()=>{const {openCarnetFederationRequests}=await import('./sport-card-links.js');return openCarnetFederationRequests(profileId);});
 }catch{toast('El listado requiere acceso de federación.','warning');}
}

export async function renderSportExamples(host,{onBack=null}={}){
 const viewer=state.session;
 if(!viewer?.id||viewer.support_mode||!host?.isConnected)return;
 const {SPORT_CARD_GUIDE}=await import('./sport-card-guide-model.js');if(!host.isConnected||state.session!==viewer)return;
 const rivals=['Marta Blanco','Valeria Gil','Laia Serra','Celia Ruiz','Irene Ramos','Diana Soler','Emma Valls','Elena Mas','Helena Vidal','Clara Roca','Bruno Moya','Iván Pons','Hugo Peris','Adrià Serra','Marcos Durán','Youssef Kadri','Darío Moreno','Leo Serrano'];
 const examples=SPORT_CARD_GUIDE.map((r,i)=>{
  const seq=[...Array(r.wins||0).fill('win'),...Array(r.losses||0).fill('loss'),...Array(r.draws||0).fill('draw')];
  return {...r,zone:['Girona','Barcelona','Tarragona'][i],country:'ES',disciplines:[['Muay Thai','Kickboxing'],['MMA','Kickboxing'],['Muay Thai']][i],demoKey:String(i),portrait:r.portrait,level:['amateur','professional','amateur'][i],age:i===2?null:26+i*3,club:'Club de demostración',history_visible:i<2,history:seq.map((outcome,k)=>({date:new Date(Date.UTC(2026,10-k,21-k%6)).toISOString().slice(0,10),event:['Copa Demo del Litoral','Open Demo Mediterráneo','Trofeo Demo Pirineos'][k%3],opponent:rivals[(k+i*5)%rivals.length],discipline:i===1?'MMA':i===0?'Muay Thai':'Kickboxing',outcome}))};
 });
 host.innerHTML='<p class="kx-card-muted">Ejemplos ficticios; no forman parte del directorio real ni son acreditaciones oficiales.</p><div class="kx-card-grid">'+examples.map(sportCard).join('')+'</div>';
 host.querySelectorAll('[data-sport-demo]').forEach(b=>b.onclick=()=>{if(state.session===viewer&&host.isConnected)renderCredential(examples[Number(b.dataset.sportDemo)],{onBack});});
}

