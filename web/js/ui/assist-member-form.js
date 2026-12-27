import {assistMemberCopy} from '../i18n/assist-member-form-copy.js';
export {assistMemberCopy};
// Inline Assist: private club records or native pre-enrollment. No model, auto-invite,
// auto-approval, auto-charge, storage or telemetry. Exact actor + club bound per request.
const U=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const roles=['direccion','coordinacion','secretaria'];
const fail=(key='scope')=>{throw Error(key)};
const str=(v,max=160,min=0)=>{if(typeof v!=='string')fail('invalid');const t=v.trim();if(t.length>max||t.length<min)fail('invalid');return t};
const email=v=>{const t=str(v,254).toLowerCase();if(t&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t))fail('invalid');return t;};
const iso=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail('invalid');return v;};
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
export function assistMemberAge(dob,now=today()){const b=iso(dob),d=iso(now);if(b>d)fail('invalid');const years=Number(d.slice(0,4))-Number(b.slice(0,4))-(d.slice(5)<b.slice(5)?1:0);if(years<0||years>120)fail('invalid');return years;}
export function assistMemberScope(context){const s=context?.session;if(!s||!U.test(s.id||'')||!U.test(s.club_id||'')||context.tenantRef!=='club:'+s.club_id||s.scope==='kombax'||['platform-admin','owner-support'].includes(s.scope)||s.support_mode||s.platform_legal_required||s.birth_date_required||!roles.includes(s.rol)||s.active_club_role&&s.active_club_role!==s.rol)return null;return {actor:s.id,club:s.club_id,role:s.rol,tenantRef:context.tenantRef,name:String(s.club?.nombre||'Club')};}
const same=(a,b)=>a&&b&&['actor','club','role','tenantRef'].every(k=>a[k]===b[k]);
const optionsMatch=(rows,club)=>Array.isArray(rows)&&rows.every(r=>U.test(r?.id||'')&&r.club_id===club);
const catalogSpec={disciplines:['disciplinas','activa'],groups:['grupos','activo'],tariffs:['tarifas','activa']};
const choose=(v,rows,club)=>{if(!v)return null;if(!U.test(v)||!rows.some(r=>r.id===v&&r.club_id===club))fail('invalid');return v};
export function normalizeAssistMember({values,mode,scope,catalog,enrollments=[],consented,now=today()}){
 if(consented!==true||!scope||!U.test(scope.club)||!['new','existing'].includes(mode))fail('consent');
 const v=values||{},club=scope.club, dob=str(v.fecha_nacimiento||'',10),age=dob?assistMemberAge(dob,now):null;
 if(mode==='new'&&age===null)fail('invalid');
 const nombre=str(v.nombre,120,1),apellidos=str(v.apellidos,160,1),mail=email(v.email||''),phone=str(v.telefono||'',50),tutor=str(v.tutor_nombre||'',160),tarifa_id=choose(v.tarifa_id,catalog.tariffs,club);
 if(mode==='new'&&age!==null&&age<16&&(!tutor||!mail))fail('tutor');
 if(mode==='new'){
   if(age>=16&&!mail)fail('invalid');
   const grupo_id=choose(v.grupo_id,catalog.groups,club),discipline=choose(v.disciplina_id,catalog.disciplines,club),disciplina_id=discipline||(grupo_id?catalog.groups.find(g=>g.id===grupo_id)?.disciplina_id:null);
   if(grupo_id&&(!disciplina_id||catalog.groups.find(g=>g.id===grupo_id)?.disciplina_id!==disciplina_id)||disciplina_id&&!catalog.disciplines.some(d=>d.id===disciplina_id))fail('invalid');
   return {type:'preenrollment',club,operation:'preinscripcion.crear',payload:{club_id:club,tipo_solicitud:age<16?'menor':'adulto',nombre,apellidos,fecha_nacimiento:dob,tutor_nombre:age<16?tutor:'',tutor_email:mail,telefono:phone,disciplina_id,grupo_id,tarifa_id,parentesco:age<16?str(v.parentesco||'',80):'',observaciones:str(v.observaciones||'',1000)}};
 }
 const joined=iso(v.fecha_alta||now);if(joined>now||dob&&joined<dob)fail('invalid');if(age===null||age<16)fail('handoff'); // Existing minor/unknown DOB: canonical staff record, never bypass tutor.
 if(!['activo','prealta'].includes(v.estado))fail('invalid');
 const links=[],seen=new Set();for(const e of enrollments){const d=choose(e.disciplina_id,catalog.disciplines,club),g=choose(e.grupo_id,catalog.groups,club);if(!d||g&&catalog.groups.find(x=>x.id===g)?.disciplina_id!==d)fail('invalid');const key=d+':'+g;if(seen.has(key))continue;seen.add(key);links.push({disciplina_id:d,grupo_id:g});}
 if(links.length>100)fail('invalid');
 return {type:'member',club,operation:'member.save.batch',payload:{club_id:club,member:{id:null,nombre,apellidos,fecha_nacimiento:dob,fecha_alta:joined,telefono:phone,email:mail,tutor_nombre:'',tarifa_id,estado:v.estado,contacto_emergencia:str(v.contacto_emergencia||'',160),telefono_emergencia:str(v.telefono_emergencia||'',50),notas_internas:str(v.notas_internas||'',1000)},enrollments:links}};
}
const frozen=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(frozen);Object.freeze(x)}return x};
// No shared generic mutate trace includes PII. Fixed RPC and read-only DTOs; pinned authenticated fetch.
async function defaultTransport(scope,assertCurrent){
 const {client}=await import('../core/backend.js');assertCurrent();if(client.session?.user?.id!==scope.actor)fail();await client.fresh();assertCurrent();if(client.session?.user?.id!==scope.actor||!client.session.access_token)fail();
 const url=client.url,headers={apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':'application/json'};
 const send=async(path,body)=>{assertCurrent();if(client.session?.user?.id!==scope.actor)fail();const res=await fetch(url+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});assertCurrent();if(!res.ok)fail('server');const result=await res.json();assertCurrent();return result};
 const query=(table,columns,filters,limit,order)=>table+'?'+new URLSearchParams({select:columns.join(','),...filters,limit:String(limit),...(order?{order}:{})}).toString();
 return {role:()=>send('rpc/tiene_rol_club',{p_club_id:scope.club,p_roles:['direccion','secretaria']}),catalog:async()=>Object.fromEntries(await Promise.all(Object.entries(catalogSpec).map(async([k,[table,status]])=>[k,await send(query(table,['id','club_id','nombre',status,...(k==='groups'?['disciplina_id']:[])],{club_id:'eq.'+scope.club,[status]:'eq.true'},1000,'nombre'))]))),save:(draft,requestId)=>send('rpc/'+(draft.type==='member'?'app_kombax_member_batch_mutate_r120':'app_mutate_v160'),{p_operation:draft.operation,p_payload:draft.payload,p_request_id:requestId}),
 verify:(draft,id)=>send(query(draft.type==='member'?'socios':'preinscripciones',['id','club_id','nombre','apellidos','fecha_nacimiento','estado',...(draft.type==='member'?['fecha_alta','tarifa_id']:['tipo_solicitud','disciplina_id','grupo_id','tarifa_id'])],{club_id:'eq.'+scope.club,id:'eq.'+id},2)),
 verifyLinks:id=>send('socio_disciplinas?select=socio_id,club_id,disciplina_id,grupo_id,activa&club_id=eq.'+scope.club+'&socio_id=eq.'+id+'&activa=eq.true&limit=101')};
}
export function verifyAssistMemberReceipt(draft,requestId,response,rows,links=[]){
 if(!response?.ok||response.operation!==draft.operation||response.request_id!==requestId||draft.type==='preenrollment'&&response.backend_version!=='1.6.0')fail('unverified');
 const id=draft.type==='member'?response.data?.socio_id:response.data?.id;if(!U.test(id||'')||!Array.isArray(rows)||rows.length!==1)fail('unverified');
 const r=rows[0],p=draft.type==='member'?draft.payload.member:draft.payload;
 if(r.id!==id||r.club_id!==draft.club||r.nombre!==p.nombre||r.apellidos!==p.apellidos||r.fecha_nacimiento!==p.fecha_nacimiento||r.tarifa_id!==(p.tarifa_id||null)||r.estado!==(draft.type==='member'?p.estado:'enviada'))fail('unverified');
 if(draft.type==='member'){if(r.fecha_alta!==p.fecha_alta||response.data.selected!==draft.payload.enrollments.length||draft.payload.enrollments.some(e=>!links.some(l=>l.club_id===draft.club&&l.socio_id===id&&l.disciplina_id===e.disciplina_id&&(l.grupo_id||null)===(e.grupo_id||null)&&l.activa===true)))fail('unverified');}
 else if(r.tipo_solicitud!==p.tipo_solicitud||r.disciplina_id!==(p.disciplina_id||null)||r.grupo_id!==(p.grupo_id||null))fail('unverified');
 return {id,type:draft.type,verified:true};
}
export async function mountAssistMemberForm(host,{getContext,isCurrent,repos,backend,onSaved,onHandoff,locale='es',transportFactory=defaultTransport}={}){
 const L=k=>assistMemberCopy(k,locale);let disposed=false,busy=false,pending=null,draft=null;
 const scope=assistMemberScope(getContext?.());const current=()=>!disposed&&host?.isConnected&&isCurrent?.()===true&&same(scope,assistMemberScope(getContext?.()));const assertCurrent=()=>{if(!current())fail()};
 const changed=()=>{if(!current())dispose()};
 const events=['kombax-account-context-changed','kx-workspace-identity-changed','kx:account-context-changed','kx:workspace-identity-changed','kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','uw-account-context-changed','kx:session-context-changed'];
 const dispose=()=>{if(disposed)return;disposed=true;draft=pending=null;host?.replaceChildren();events.forEach(e=>window.removeEventListener(e,changed));observer?.disconnect()};
 const observer=typeof MutationObserver==='function'?new MutationObserver(changed):null;observer?.observe(document.body,{childList:true,subtree:true});events.forEach(e=>window.addEventListener(e,changed));
 const node=(tag,value,attrs={})=>{const x=document.createElement(tag);if(value!==null)x.textContent=value;for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);return x};
 const say=(key)=>{const a=node('p',L(key),{role:'status'});host.replaceChildren(a);};
 if(!current()){say('scope');return dispose;}say('loading');
 let transport,catalog;
 try{transport=await transportFactory(scope,assertCurrent);assertCurrent();if(await transport.role()!==true)fail();assertCurrent();catalog=await transport.catalog();assertCurrent();if(!Object.keys(catalogSpec).every(k=>optionsMatch(catalog[k],scope.club)))fail();}
 catch{if(current())say('scope');return dispose;}
 const form=node('form',null,{'class':'kx-assist-member-form'}),fields=node('div',null,{'class':'form-grid'}),notice=node('p','',{role:'alert'}),actions=node('div',null,{'class':'row-actions'}),heading=node('h3',L('heading')+' · '+scope.name);
 let mode='new',inputs={},enrollmentBox;
 const input=(key,label,type='text',required=false,rows=null)=>{const wrap=node('label',L(label),{'class':'field'}),x=node(rows?'select':type==='textarea'?'textarea':'input',null,{name:key});if(!rows&&type!=='textarea')x.type=type;if(required)x.required=true;if(rows){for(const [v,t] of rows){const o=node('option',t);o.value=v;x.append(o)}}wrap.append(x);fields.append(wrap);inputs[key]=x;return x};
 const rows=k=>[['',L('none')],...catalog[k].map(x=>[x.id,x.nombre])];
 const btn=(label,fn)=>{const b=node('button',L(label),{type:'button','class':'btn btn-ghost'});b.addEventListener('click',fn);return b};
 const values=()=>Object.fromEntries(Object.entries(inputs).map(([k,x])=>[k,x.value]));
 const enrollmentValues=()=>enrollmentBox?[...enrollmentBox.querySelectorAll('input:checked')].map(x=>({disciplina_id:x.dataset.discipline,grupo_id:x.dataset.group||null})):[];
 function edit(previous=null){if(!current())return;draft=null;pending=null;fields.replaceChildren();actions.replaceChildren();inputs={};notice.textContent='';
   const picker=input('mode','heading','text',true,[['new',L('new')],['existing',L('existing')]]);picker.value=mode;picker.onchange=()=>{mode=picker.value;edit()};
   input('nombre','name','text',true);input('apellidos','surname','text',true);input('fecha_nacimiento','dob','date',true).max=today();if(mode==='existing')input('fecha_alta','join','date',true).value=today();input('telefono','phone','tel');input('email','email','email',mode==='new');
   if(mode==='new'){input('tutor_nombre','tutor');input('parentesco','relationship');const d=input('disciplina_id','discipline','text',false,rows('disciplines')),g=input('grupo_id','group','text',false,rows('groups'));d.onchange=()=>{g.replaceChildren();for(const [v,t] of rows('groups').filter(([v])=>!v||!d.value||catalog.groups.some(x=>x.id===v&&x.disciplina_id===d.value))){const o=node('option',t);o.value=v;g.append(o)}};input('observaciones','notes','textarea');enrollmentBox=null;}
   else{input('estado','state','text',true,[['activo',L('active')],['prealta',L('preactive')]]);input('contacto_emergencia','emergency');input('telefono_emergencia','emergencyPhone','tel');input('notas_internas','notes','textarea');enrollmentBox=node('fieldset',null,{'class':'field full'});enrollmentBox.append(node('legend',L('enrollment')));for(const d of catalog.disciplines){for(const g of [{id:'',nombre:L('none')},...catalog.groups.filter(x=>x.disciplina_id===d.id)]){const label=node('label',null),x=node('input',null,{type:'checkbox'});x.dataset.discipline=d.id;x.dataset.group=g.id;label.append(x,document.createTextNode(d.nombre+' · '+g.nombre));enrollmentBox.append(label)}}fields.append(enrollmentBox);}
   input('tarifa_id','tariff','text',false,rows('tariffs'));if(previous){for(const [k,v] of Object.entries(previous.values))if(inputs[k])inputs[k].value=v;if(enrollmentBox)for(const x of enrollmentBox.querySelectorAll('input'))x.checked=previous.links.some(e=>e.disciplina_id===x.dataset.discipline&&(e.grupo_id||'')===x.dataset.group);}
   const consent=node('label',null,{'class':'field full'}),checkbox=node('input',null,{type:'checkbox',required:''});consent.append(checkbox,document.createTextNode(L('consent')));fields.append(consent);const review=node('button',L('review'),{type:'submit','class':'btn btn-primary'});actions.append(review,btn('cancel',dispose));form.replaceChildren(heading,notice,fields,actions);host.replaceChildren(form);
   form.onsubmit=e=>{e.preventDefault();if(!current()||busy||!form.reportValidity())return;try{const prior={values:values(),links:enrollmentValues()};draft=frozen(normalizeAssistMember({values:prior.values,mode,scope,catalog,enrollments:prior.links,consented:checkbox.checked}));preview(prior);}catch(err){notice.textContent=L(err.message==='tutor'?'tutorError':err.message==='handoff'?'handoff':'invalid');if(err.message==='handoff'&&typeof onHandoff==='function')actions.append(btn('back',()=>{if(current())onHandoff('members');dispose()}));}};
 }
 function preview(prior){if(!current()||!draft)return;const p=draft.type==='member'?draft.payload.member:draft.payload;const panel=node('section',null),dl=node('dl',null);const add=(k,v)=>{if(v===null||v===undefined||v==='')return;dl.append(node('dt',L(k)),node('dd',String(v)))};
  add('name',p.nombre);add('surname',p.apellidos);add('dob',p.fecha_nacimiento);add('join',p.fecha_alta);add('phone',p.telefono);add('email',p.email||p.tutor_email);add('tutor',p.tutor_nombre);add('relationship',p.parentesco);add('notes',p.observaciones||p.notas_internas);add('emergency',p.contacto_emergencia);add('emergencyPhone',p.telefono_emergencia);add('state',p.estado?L(p.estado==='activo'?'active':'preactive'):'');add('discipline',catalog.disciplines.find(x=>x.id===p.disciplina_id)?.nombre);add('group',catalog.groups.find(x=>x.id===p.grupo_id)?.nombre);add('tariff',catalog.tariffs.find(x=>x.id===p.tarifa_id)?.nombre);for(const e of draft.payload.enrollments||[])add('enrollment',catalog.disciplines.find(x=>x.id===e.disciplina_id)?.nombre+' · '+(catalog.groups.find(x=>x.id===e.grupo_id)?.nombre||L('none')));
  panel.append(node('h3',L('review')+' · '+scope.name),node('p',L(draft.type==='member'?'historyNotice':'newNotice')),dl,notice);
  const save=btn('save',async()=>{if(!current()||busy||pending||!draft)return;pending={draft,requestId:crypto.randomUUID()};save.disabled=true;await submit(panel,save);});save.className='btn btn-primary';panel.append(save,btn('back',()=>{if(!busy&&!pending)edit(prior)}),btn('cancel',()=>{if(!busy)dispose()}));host.replaceChildren(panel);form.onsubmit=null;
 }
 async function submit(panel,save){if(!pending||busy||!current())return;busy=true;const record=pending;try{assertCurrent();transport=await transportFactory(scope,assertCurrent);if(await transport.role()!==true)fail();assertCurrent();
   const fresh=await transport.catalog();assertCurrent();if(!Object.keys(catalogSpec).every(k=>optionsMatch(fresh[k],scope.club)))fail();const p=record.draft.type==='member'?record.draft.payload.member:record.draft.payload;if(p.tarifa_id&&!fresh.tariffs.some(x=>x.id===p.tarifa_id))fail('invalid');if(record.draft.type==='preenrollment'&&(p.disciplina_id&&!fresh.disciplines.some(x=>x.id===p.disciplina_id)||p.grupo_id&&!fresh.groups.some(x=>x.id===p.grupo_id&&x.disciplina_id===p.disciplina_id)))fail('invalid');for(const e of record.draft.payload.enrollments||[])if(!fresh.disciplines.some(x=>x.id===e.disciplina_id)||e.grupo_id&&!fresh.groups.some(x=>x.id===e.grupo_id&&x.disciplina_id===e.disciplina_id))fail('invalid');
   assertCurrent();const response=await transport.save(record.draft,record.requestId);assertCurrent();const id=record.draft.type==='member'?response?.data?.socio_id:response?.data?.id;if(!U.test(id||'')||response?.request_id!==record.requestId||response.operation!==record.draft.operation||!response.ok)fail('unverified');const rows=await transport.verify(record.draft,id);assertCurrent();const links=record.draft.type==='member'?await transport.verifyLinks(id):[];assertCurrent();const result=verifyAssistMemberReceipt(record.draft,record.requestId,response,rows,links);pending=draft=null;
   try{const m=await import('../core/query-cache.js');m.invalidateCache(scope.club+':'+scope.actor+':')}catch{}if(!current())return;say('success');onSaved?.(result);
  }catch(err){if(current()){notice.textContent=L(err.message==='unverified'?'unverified':'server');save.disabled=true;const retry=btn('pending',()=>{retry.remove();void submit(panel,save)});panel.append(retry);}}finally{busy=false;}}
 edit();return dispose;
}
