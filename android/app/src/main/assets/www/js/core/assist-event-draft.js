import {creationScope,sameCreationScope} from './assist-actions.js';
import {eventModelRpc,savePublicEventScoped} from './event-model-rpc.js';
import {releaseReady} from './release-readiness.js';
const U=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const fail=()=>{throw Error('KX_ASSIST_EVENT_DRAFT');};
const norm=x=>String(x||'').trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function assistEventDraftIntent(text){
 const q=norm(text);if(!q||q.length>500||/\b(?:no|nunca|y luego|despues|tambien|publica\w*|paga\w*|cobr\w*|vend\w*|activ\w*|envia\w*|solicita\w*|inscrib\w*)\b/.test(q))return '';
 if(!/^(?:(?:quiero|necesito)\s+|por favor\s+)?(?:crea\w*|prepara\w*|nuevo|organiza\w*|create|prepare|new|organise|organize|creer|nouveau|criar|nuovo|creare|erstell\w*)\b/.test(q)||! /\b(?:evento\w*|event\w*|veranstaltung\w*)\b/.test(q))return '';
 if(/\b(?:intern\w*|privad\w*)\b/.test(q))return 'internal';
 if(/\b(?:federad\w*|federation|federat\w*|verbands\w*)\b/.test(q))return 'federated';
 if(/\b(?:extern\w*|abiert\w*|public\w*|open|publico|ouvert|aperto)\b/.test(q))return 'open';
 return 'choose';
}
const text=(v,max,required=false)=>{const s=String(v??'').trim();if(s.length>max||required&&!s||/[\u0000-\u001f\u007f]/.test(s))fail();return s;};
const localInstant=(date,time)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time))fail();const d=new Date(date+'T'+time+':00');if(!Number.isFinite(d.getTime())||[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')!==date||String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')!==time)fail();return d.toISOString();};
export function createAssistEventDraft({getContext,isCurrent,repos,rpc=eventModelRpc,save=savePublicEventScoped,ready=()=>releaseReady('eventModel20211'),legacyReady=()=>releaseReady('eventWorkspace')}){
 const get=()=>{const c=getContext();return creationScope(c.session,c.tenantRef,'event',c.workspace);},scope=get();
 const live=()=>!!scope&&isCurrent()&&sameCreationScope(scope,get());
 const model=ready()===true,legacy=!model&&legacyReady()===true;
 const guard=()=>{if(!live()||model&&!ready()||legacy&&!legacyReady()||!model&&!legacy)fail();};
 const authority=async()=>{guard();const rows=await repos.kombaxEvents.organizerContexts();guard();if(!Array.isArray(rows)||!rows.some(r=>r.sujeto_tipo===scope.type&&String(r.sujeto_id)===scope.id&&r.puede_organizar===true))fail();};
 const call=(eventId,action,payload)=>rpc({p_event_id:eventId,p_subject_type:scope.type,p_subject_id:scope.id,p_action:action,p_payload:payload},scope.actor,live);
 let prepared=null,used=false;
 return {
  live,authority,model,async prepare(fields){
   await authority();if(used||!['open','federated'].includes(fields.eventClass)||model&&!['public','selected_clubs'].includes(fields.audience)||legacy&&fields.eventClass!=='open')fail();
   const start=localInstant(fields.date,fields.start),end=fields.end?localInstant(fields.date,fields.end):null;
   if(Date.parse(start)<Date.now()-60_000||end&&end<=start)fail();
   const details={nombre:text(fields.title,180,true),tipo:fields.eventClass==='federated'?'federativo':'open',resumen:text(fields.summary,500),descripcion:text(fields.description,4000),fecha_inicio:start,fecha_fin:end,lugar_nombre:text(fields.location,220,true),municipio:text(fields.city,120),pais:text(fields.country,120),tema_visual:'fight'};
   const p={event_class:fields.eventClass,audience:model?fields.audience:null,details};prepared={p,key:crypto.randomUUID()};return Object.freeze({...details,eventClass:fields.eventClass,audience:model?fields.audience:null,zone:Intl.DateTimeFormat().resolvedOptions().timeZone});
  },
  async confirm(confirmed){
   if(confirmed!==true||used||!prepared)fail();await authority();guard();used=true;const {p,key}=prepared;
   if(legacy){
    const {details}=p;const out=await save({...details,id:null,sujeto_tipo:scope.type,sujeto_id:scope.id,estado:'borrador',visibilidad:'invitacion',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone},{clubId:scope.type==='club'?scope.id:null,actorId:scope.actor,requestId:key,valid:live});guard();
    if(!U.test(out?.id||'')||out.creador_tipo!==scope.type||(scope.type==='club'?out.creador_club_id:out.creador_perfil_directo_id)!==scope.id||out.nombre!==details.nombre||out.estado!=='borrador'||out.visibilidad!=='invitacion'||out.publicado_en!=null)fail();
    const rows=await repos.kombaxEvents.myManagedEventsLifecycle(200,{type:scope.type,id:scope.id});guard();if(!Array.isArray(rows)||!rows.some(r=>r.id===out.id&&r.nombre===details.nombre&&r.estado==='borrador'&&r.visibilidad==='invitacion'&&r.publicado_en==null&&r.ticketing_enabled===false&&r.ticketing_mode==='none'&&r.discover_visible===false))fail();
    return {id:out.id,verified:true,ok:true};
   }
   const out=await call(null,'create',{...p,request_key:key});guard();
   const valid=r=>U.test(r?.event_id||'')&&r.organizer_type===scope.type&&r.organizer_id===scope.id&&r.event_class===p.event_class&&r.audience===p.audience&&r.estado==='borrador'&&r.visibilidad==='invitacion';
   if(!valid(out)||out.request_key!==key)fail();const state=await call(out.event_id,'state',{});guard();if(!valid(state)||state.event_id!==out.event_id)fail();
   // Only the canonical model verifies the exact draft; no publication, tickets or messages here.
   return {id:out.event_id,verified:true,ok:true};
  }
 };
}
