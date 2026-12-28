import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {state} from '../core/state.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {getLocale} from '../i18n/index.js';
import {giveawayCopy} from '../i18n/event-giveaway-lifecycle-copy.js';
import {qrSvg} from '../modules/kombax-event-visuals.js';

const RPC='app_kx_event_giveaway_v1', PUBLIC='app_kx_event_giveaway_public_v1';
const U=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const P=/^[a-f0-9]{32}$/i;
const unpack=s=>P.test(s||'')?s.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5'):null;
const liveHosts=new Set(['kombax.es','www.kombax.es','poggsobhtutbuagjiydc.supabase.co']);
export function giveawayPreviewReady(){
 return releaseReady('eventPromotions2027')&&releaseReady('eventGiveawayLifecyclePreview')&&!liveHosts.has(location.hostname)&&!String(window.UW_CONFIG?.supabase?.url||'').includes('poggsobhtutbuagjiydc');
}
export function readGiveawayLink(url=location.href){
 const p=new URL(url).searchParams,e=unpack(p.get('e')),g=unpack(p.get('g'));return e&&g?{eventId:e,campaignId:g}:null;
}
export function giveawayPublicLink(eventId,campaignId){
 if(!giveawayPreviewReady()||!U.test(eventId)||!U.test(campaignId))return '';
 const u=new URL('/sorteo.html',location.origin);u.searchParams.set('e',eventId.replaceAll('-',''));u.searchParams.set('g',campaignId.replaceAll('-',''));return u.href;
}
const el=(tag,text,klass)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(klass)n.className=klass;return n};
const states=['review','approved','rejected','published','open','closed','drawn','delivered','cancelled'];
export function mountEventGiveaway(host,{eventId,campaignId=null,drafts=[],subject=null,reviewer=false,readonly=false,transport=backend,sessionSource=()=>state.session,locale=getLocale(),isCurrent=()=>true}={}){
 const L=k=>giveawayCopy(k,locale);let disposed=false,busy=false;
 const account=sessionSource(),scopeKey=accountContextKey(account),actor=account?.id||null;
 const valid=()=>!disposed&&host.isConnected&&giveawayPreviewReady()&&isCurrent()&&!sessionSource()?.support_mode&&accountContextKey(sessionSource())===scopeKey&&(sessionSource()?.id||null)===actor;
 const organizer=subject&&['club','perfil_directo'].includes(subject.type)&&U.test(subject.id),manager=organizer||reviewer;
 const scoped=organizer?{subject_type:subject.type,subject_id:subject.id}:{};
 const args=(action,p={})=>({p_event:eventId,p_action:action,p:{...scoped,...p}});
 const invalid=()=>{disposed=true;host.replaceChildren()};
 const changed=()=>{if(!valid())invalid()};
 window.addEventListener(accountContextChanged,changed);
 const dispose=()=>{invalid();window.removeEventListener(accountContextChanged,changed)};
 if(!valid()||!U.test(eventId)||(campaignId&&!U.test(campaignId))){dispose();return {dispose,refresh:async()=>{}}}
 const panel=el('section',null,'kx-giveaway-panel');panel.style.cssText='display:grid;gap:12px;min-width:0;overflow-wrap:anywhere;padding:12px;border:1px solid #676072;border-radius:12px';host.replaceChildren(panel);
 const title=el('h3',L('title')),notice=el('p',L('preview')),status=el('p','');status.setAttribute('role','status');
 const button=(label,fn)=>{const b=el('button',label,'btn btn-ghost');b.type='button';b.style.cssText='max-width:100%;white-space:normal;min-height:44px;margin:4px';b.onclick=fn;return b};
 const actions=el('div');actions.style.cssText='display:flex;flex-wrap:wrap;gap:5px';
 const content=el('div');content.style.cssText='display:grid;gap:10px;min-width:0';
 panel.append(title,notice,button(L('refresh'),()=>void refresh()),status,actions,content);
 const execute=async(action,p,after)=>{
  if(!actor||!valid()||busy||readonly)return false;
  busy=true;status.textContent='';try{
   const r=await transport.globalWriteRpc(RPC,args(action,p),valid);
   if(!valid())return false;
   if(r?.event_id!==eventId||!U.test(r.id)||(p.id&&r.id!==p.id))throw Error('response_scope');
   if(after)await after(r);else if(valid())await refresh();return true;
  }catch{if(valid())status.textContent=L('uncertain');return false}finally{busy=false}
 };
 const confirmAction=(action,row,p={})=>()=>{if(valid()&&!busy&&window.confirm(L('confirm')+' · '+L(action)))void execute(action,{id:row.id,revision:row.revision,...p})};
 const check=(text)=>{const label=el('label',null),input=el('input');input.type='checkbox';label.append(input,document.createTextNode(' '+text));return {label,input}};
 function renderSubmit(rows,policies){
  actions.replaceChildren();
  if(!organizer||readonly)return;
  const used=new Set(rows.map(r=>r.draft_id)),available=drafts.filter(d=>d.event_id===eventId&&d.kind==='giveaway'&&d.status==='draft'&&U.test(d.id)&&Number.isInteger(d.revision)&&!used.has(d.id));
  if(!available.length||!Array.isArray(policies)||!policies.length)return;
  const form=el('form');form.style.cssText='display:grid;gap:8px;max-width:100%';
  const select=el('select');select.setAttribute('aria-label',L('title'));for(const d of available){const o=el('option',d.title);o.value=d.id;select.append(o)}
  const policyLabel=el('label',L('policy'));const policy=el('select');policy.required=true;for(const p of policies.filter(x=>Number.isInteger(x.version)&&x.version>0&&typeof x.body==='string')){const o=el('option',L('policy')+' '+p.version);o.value=String(p.version);policy.append(o)}const policyText=el('p',policies.find(x=>x.version===+policy.value)?.body||'');policy.onchange=()=>{policyText.textContent=policies.find(x=>x.version===+policy.value)?.body||''};policyLabel.append(policy,policyText);
  const category=el('select');category.setAttribute('aria-label',L('category'));for(const k of ['physical_goods','noncash_experience']){const o=el('option',L(k));o.value=k;category.append(o)}
  const attest=check(L('attest'));const submit=el('button',L('submit'),'btn btn-primary');submit.type='submit';submit.style.minHeight='44px';
  form.append(select,policyLabel,category,attest.label,submit);form.onsubmit=e=>{e.preventDefault();const d=available.find(r=>r.id===select.value);if(!d||!attest.input.checked||!Number.isInteger(+policy.value)||+policy.value<1||!valid()||busy)return;if(window.confirm(L('confirm')+' · '+L('submit')))void execute('submit',{draft_id:d.id,draft_revision:d.revision,policy_version:+policy.value,free_entry:true,noncash:true,prize_category:category.value})};actions.append(form);
 }
 function card(row){
  const n=el('article',null,'card');n.style.cssText='padding:12px;min-width:0;display:grid;gap:8px;overflow-wrap:anywhere';
  n.append(el('strong',row.title),el('p',L(row.status)),el('p',row.description),el('p',L('prize')+': '+row.prize+' × '+row.prize_count),el('p',row.instructions));
  for(const [k,v] of [['start',row.starts_at],['end',row.ends_at],['draw_at',row.draw_at]])if(v)n.append(el('small',L(k)+': '+new Date(v).toLocaleString(locale)));
  const rules=el('details');rules.append(el('summary',L('policy')+' '+row.policy_version),el('p',row.policy_text));n.append(rules);
  for(const [k,v] of [['entries',row.entry_count],['eligible',row.eligible_count],['winners',row.winner_count],['seed',row.seed_commit],['snapshot',row.snapshot_commit]])if(v!=null)n.append(el('small',L(k)+': '+v));
  if(['published','open','closed','drawn','delivered','cancelled'].includes(row.status)){
   const link=giveawayPublicLink(eventId,row.id);if(link){const a=el('a',L('public_link'));a.href=link;a.rel='noopener noreferrer';n.append(a);if(new TextEncoder().encode(link).length<=106){const q=el('div');q.style.cssText='width:130px;max-width:100%';q.innerHTML=qrSvg(link,{size:130,margin:4});n.append(q)}}
  }
  if(manager&&!readonly){
   if(row.status==='review'&&reviewer){const attest=check(L('accepted'));n.append(attest.label,button(L('approve'),()=>{if(attest.input.checked)confirmAction('approve',row,{reviewed_non_cash:true,reviewed_policy:true})()}),button(L('reject'),confirmAction('reject',row)))}
   if(organizer){
    const next={approved:'publish',published:'open',open:'close',closed:'draw'}[row.status];
    if(next)n.append(button(L(next),confirmAction(next,row)));
    if(['review','approved','published','open','closed'].includes(row.status))n.append(button(L('cancel'),confirmAction('cancel',row)));
    if(row.status==='drawn'){const input=el('input');input.setAttribute('aria-label',L('claim_code'));input.autocomplete='off';n.append(input,button(L('deliver'),()=>{if(U.test(input.value.trim()))confirmAction('deliver',row,{entry_id:input.value.trim()})()}))}
   }
  }else if(actor&&!readonly){
   const display=el('p'),privateCode=el('code');
   const show=r=>{if(valid()){display.textContent=r.delivered?L('delivered'):r.winner?L('winner'):r.joined&&!r.withdrawn?L('joined'):r.withdrawn?L('withdraw'):'';privateCode.textContent=r.claim_code?L('claim_code')+': '+r.claim_code:''}};
   if(row.status==='open'){const accept=check(L('attest'));n.append(accept.label,button(L('join'),()=>{if(accept.input.checked&&window.confirm(L('confirm')))void execute('join',{id:row.id,policy_version:row.policy_version,free_entry:true},show)}),button(L('withdraw'),()=>{if(window.confirm(L('confirm')))void execute('withdraw',{id:row.id},show)}))}
   n.append(button(L('mine'),async()=>{if(!valid()||busy)return;try{const r=await transport.globalReadRpc(RPC,args('mine',{id:row.id}));if(r?.event_id===eventId&&r.id===row.id)show(r)}catch{if(valid())status.textContent=L('unavailable')}}));
   if(row.status==='drawn'||row.status==='delivered')n.append(button(L('claim'),()=>{if(window.confirm(L('confirm')))void execute('claim',{id:row.id},show)}));
   n.append(display,privateCode);
  }else n.append(el('p',L('sign_in')));
  return n;
 }
 async function refresh(){
  if(!valid())return;
  try{
   const r=manager&&!readonly?await transport.globalReadRpc(RPC,args('manage_list')):await transport.publicRpc(PUBLIC,{p_event:eventId,p_campaign:campaignId});
   if(!valid())return;
   if(r?.event_id!==eventId||!Array.isArray(r.campaigns)||r.campaigns.some(x=>x.event_id!==eventId||!U.test(x.id)||!states.includes(x.status)||(campaignId&&x.id!==campaignId)))throw Error('scope');
   content.replaceChildren();if(manager&&!readonly)renderSubmit(r.campaigns,r.policies);
   if(!r.campaigns.length)content.append(el('p',L('empty')));
   for(const row of r.campaigns)content.append(card(row));
  }catch{if(valid())status.textContent=L('unavailable')}
 }
 void refresh();return {dispose,refresh};
}
