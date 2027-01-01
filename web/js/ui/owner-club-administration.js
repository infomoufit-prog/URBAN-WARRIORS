import {esc} from '../core/utils.js';
import {getLocale} from '../i18n/index.js';
import {formatDateTime} from '../i18n/formatters.js';
import {ownerAdministrationCopy as A} from '../i18n/owner-administration-copy.js';
const plans={club:'Base / Club',premium:'Premium',enterprise:'Enterprise'};
const plan=v=>plans[v]||v||'Sin plan acreditado';
const verification=v=>({verified:'Verificado',under_review:'En revisión',submitted:'Pendiente de revisión',needs_information:'Falta información',limited:'Limitado',suspended:'Suspendido',rejected:'Rechazado',withdrawn:'Retirado',draft:'Borrador'}[v]||'No acreditada');
const date=v=>v&&Number.isFinite(Date.parse(v))?formatDateTime(v,{locale:getLocale(),dateStyle:'medium',timeStyle:'short'}):'—';
const localDate=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
const source={owner_manual_founder:'Concesión fundador · no acredita elegibilidad piloto',owner_manual_courtesy:'Cortesía · beneficio manual',pilot_founder:'Fundador piloto',official_activation:'Activación oficial'};
const active=(b,at=Date.now())=>Date.parse(b.starts_at)<=at&&Date.parse(b.ends_at)>at;
const future=b=>Date.parse(b.starts_at)>Date.now();
export function mountOwnerClubAdministration(slot,{clubId,valid,read,write,jump,review,capabilityReady=()=>false}){
 let data=null, busy=false, preview=null;
 const current=()=>slot.isConnected&&valid();
 const render=()=>{
  if(!current())return;
  const benefits=Array.isArray(data?.benefits)?data.benefits:[],subs=Array.isArray(data?.subscriptions)?data.subscriptions:[];
  const pending=benefits.filter(x=>active(x)||future(x));
  const fields='<label>'+esc(A('plan'))+'<select name="plan"><option value="club">Base / Club</option><option value="premium" selected>Premium</option><option value="enterprise">Enterprise</option></select></label><label>'+esc(A('program'))+'<select name="program"><option value="courtesy">'+esc(A('courtesy'))+'</option><option value="founder">'+esc(A('founder'))+'</option></select></label><label>'+esc(A('start'))+'<input type="datetime-local" name="start" required></label><label>'+esc(A('end'))+'<input type="datetime-local" name="end" required></label><label>'+esc(A('reason'))+'<input name="reason" minlength="10" maxlength="500" required></label>';
  slot.innerHTML='<section class="kx-platform-section"><div class="section-title"><h3>'+esc(A('dossier'))+'</h3></div><div class="kx-admin-club-stats"><span>Servicio efectivo <strong>'+esc(plan(data.effective_plan))+'</strong></span><span>Verificación <strong>'+esc(verification(data.verification?.status))+'</strong></span><span>Pago / factura <strong>'+esc(A('unconfirmed'))+'</strong></span></div><p class="muted">'+esc(A('separation'))+'</p><div class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-club-jump="owner-verifications">'+esc(A('identity'))+'</button><button type="button" class="btn btn-ghost btn-sm" data-club-jump="owner-plan-requests">'+esc(A('billing'))+'</button><button type="button" class="btn btn-ghost btn-sm" data-club-jump="owner-sport-id">'+esc(A('sportid'))+'</button></div><h4>'+esc(A('subscriptions'))+'</h4><div class="kx-platform-review-list">'+(subs.map(s=>'<article><div><strong>'+esc(plan(s.plan))+'</strong><small>'+esc(s.status)+' · '+esc(s.provider||'Sin proveedor')+' · '+(s.has_reference?'Referencia registrada':'Sin referencia')+'</small><p>'+esc(date(s.starts_at))+' — '+esc(date(s.ends_at))+'</p></div></article>').join('')||'<p class="muted">'+esc(A('noSubs'))+'</p>')+'</div><h4>'+esc(A('benefits'))+'</h4><div class="kx-platform-review-list">'+(benefits.map(b=>'<article><div><strong>'+esc(plan(b.plan_code))+' · '+(active(b)?'Vigente':future(b)?'Programado':'Finalizado')+'</strong><small>'+esc(source[b.source]||b.source)+' · '+esc(date(b.starts_at))+' — '+esc(date(b.ends_at))+'</small></div>'+((active(b)||future(b))&&['owner_manual_founder','owner_manual_courtesy'].includes(b.source)?'<button type="button" class="btn btn-ghost btn-sm" data-benefit-revoke="'+esc(b.id)+'">'+esc(A('revoke'))+'</button>':'')+'</article>').join('')||'<p class="muted">'+esc(A('noBenefits'))+'</p>')+'</div><details><summary>'+esc(A('grant'))+'</summary><form data-benefit-form class="kx-owner-list-tools">'+fields+(pending.length?'<label>Reemplazar beneficio vigente (si se solapa)<select name="replace"><option value="">No reemplazar</option>'+pending.filter(b=>active(b)).map(b=>'<option value="'+esc(b.id)+'">'+esc(plan(b.plan_code))+' hasta '+esc(date(b.ends_at))+'</option>').join('')+'</select></label>':'')+'<button type="submit" class="btn btn-primary">'+esc(A('prepare'))+'</button></form></details><div data-benefit-preview></div><p role="status" data-benefit-status></p></section>';
  if(data.verification?.id){const button=document.createElement('button');button.type='button';button.className='btn btn-ghost btn-sm';button.textContent=A('review');button.onclick=()=>{if(current())review?.(data.verification.id);};slot.querySelector('.row-actions').prepend(button);}
  if(Number(data.subscription_count)>subs.length||Number(data.benefit_count)>benefits.length){const p=document.createElement('p');p.className='muted';p.textContent='Historial limitado: '+subs.length+' de '+data.subscription_count+' suscripciones; '+benefits.length+' de '+data.benefit_count+' beneficios.';slot.querySelector('section').append(p);}
  const matrix=document.createElement('details'),matrixTitle=document.createElement('summary');matrixTitle.textContent=A('matrix');matrix.append(matrixTitle);const pricing=data.pricing||{},gate=k=>capabilityReady(k)?'Contrato disponible; comprobar rol y ámbito':'Disponibilidad no acreditada en esta versión';const funcs=[
  ['Events · internos','Validar rol del club y evento'],
  ['Events · publicación pública',pricing.events_monthly_limit==null?'Límite no acreditado':String(pricing.events_monthly_limit)+' publicaciones mensuales; revisar cuota, verificación y requisitos'],
  ['Events · mesa de competidores',gate('eventFightDesk')],
  ['Events · ticketing',pricing.ticketing_mode==='included'?'Incluido en plan; requiere evento y medio de pago aptos':pricing.ticketing_mode==='temporary'?'Activación puntual; revisar solicitud':'Inclusión no acreditada'],
  ['Showcase · catálogo',pricing.showcase_model_limit==null?'Límite no acreditado':String(pricing.showcase_model_limit)+' modelos; verificar vendedor y publicación'],
  ['Showcase · Commerce',pricing.commerce_mode==='included'?'Incluido en plan; requiere vendedor y Stripe':pricing.commerce_mode==='temporary'?'Activación puntual; requisitos comerciales':pricing.commerce_mode==='none'?'No incluido':'Inclusión no acreditada'],
  ['Club · ficha deportiva',gate('memberSportRecord20237')],
  ['Descubrir · publicación deportiva',gate('memberSportPublication20237')+'; exige edad, autorización y titularidad'],
  ['Carnet privado de club',gate('privateClubCards')]
  ];for(const [name,value] of funcs){const row=document.createElement('p'),strong=document.createElement('strong');strong.textContent=name;row.append(strong,document.createElement('br'),document.createTextNode(value));matrix.append(row);}slot.querySelector('section').append(matrix);
  const history=document.createElement('details'),head=document.createElement('summary');head.textContent=A('history');history.append(head);for(const h of (data.history||[])){const row=document.createElement('p');row.textContent=h.action+' · '+date(h.created_at)+' · '+h.reason;history.append(row);}if(!(data.history||[]).length){const p=document.createElement('p');p.textContent='Sin decisiones manuales registradas.';history.append(p);}slot.querySelector('section').append(history);
  const form=slot.querySelector('[data-benefit-form]'),now=new Date(),end=new Date(now);end.setFullYear(end.getFullYear()+1);form.elements.start.value=localDate(now);form.elements.end.value=localDate(end);
  slot.querySelectorAll('[data-club-jump]').forEach(b=>b.onclick=()=>{if(current())jump(b.dataset.clubJump);});
  form.onsubmit=e=>{e.preventDefault();if(!current()||busy)return; const x=new FormData(form),start=new Date(x.get('start')),end=new Date(x.get('end'));if(!Number.isFinite(+start)||!Number.isFinite(+end)||end<=start){status(A('invalidDates'));return;}const replace=x.get('replace')||null;showPreview({p_action:'grant',p_plan:x.get('plan'),p_program:x.get('program'),p_start:start.toISOString(),p_end:end.toISOString(),p_reason:x.get('reason'),p_replace:!!replace,p_benefit:replace},'Asignar '+plan(x.get('plan'))+' · '+date(start)+' — '+date(end)+(replace?' · Reemplaza el beneficio elegido':'')+' · '+(x.get('program')==='founder'?'Fundador':'Cortesía'));};
  slot.querySelectorAll('[data-benefit-revoke]').forEach(b=>b.onclick=()=>{if(!current()||busy)return; const id=b.dataset.benefitRevoke,benefit=benefits.find(x=>x.id===id);if(!benefit)return;showPreview({p_action:'revoke',p_plan:null,p_program:null,p_start:null,p_end:null,p_reason:null,p_replace:false,p_benefit:id},'Revocar '+plan(benefit.plan_code),true);});
 };
 const status=t=>{if(current())slot.querySelector('[data-benefit-status]').textContent=t;};
 const showPreview=(args,title,askReason=false)=>{
  preview=args;
  const el=slot.querySelector('[data-benefit-preview]');
  el.innerHTML='<div class="alert" role="group"><strong>'+esc(title)+'</strong><span>Se mantiene la suscripción y la verificación. No se registra ningún pago. El servidor comprueba la vigencia y los conflictos.</span>'+(askReason?'<label>Motivo de revocación<input data-revoke-reason minlength="10" maxlength="500"></label>':'')+'<div class="row-actions"><button type="button" class="btn btn-primary btn-sm" data-benefit-confirm>'+esc(A('confirm'))+'</button><button type="button" class="btn btn-ghost btn-sm" data-benefit-cancel>'+esc(A('cancel'))+'</button></div></div>';
  el.querySelector('[data-benefit-cancel]').onclick=()=>{if(busy)return;preview=null;el.replaceChildren();};
  el.querySelector('[data-benefit-confirm]').onclick=async()=>{
   if(!current()||busy||preview!==args)return;
   if(askReason)args.p_reason=el.querySelector('[data-revoke-reason]').value.trim();
   if(String(args.p_reason||'').trim().length<10){status(A('invalidReason'));return;}
   busy=true;el.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{const r=await write({p_club:clubId,p_revision:data.revision,...args},current);if(!current())return;if(r?.ok!==true||r.billing_activation_performed!==false||String(r.club_id)!==String(clubId))throw Error('Resultado sin confirmar');const fresh=await read(clubId);if(!current())return;if(fresh?.ok!==true||fresh.revision!==r.revision||String(fresh.club_id)!==String(clubId))throw Error('La lectura posterior no confirma el cambio');data=fresh;render();status(A('success'));}
   catch(e){if(current()){el.replaceChildren();status(A('error'));}}
   finally{busy=false;preview=null;}
  };
 };
 slot.textContent=A('status');
 void read(clubId).then(r=>{if(!current())return;if(r?.ok!==true||String(r.club_id)!==String(clubId)||typeof r.revision!=='string')throw Error('unconfirmed');data=r;render();}).catch(()=>{if(current())slot.textContent=A('unavailable')});
}
