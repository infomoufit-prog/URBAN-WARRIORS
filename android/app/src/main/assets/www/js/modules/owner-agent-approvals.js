import { backend } from '../core/backend.js';
import { esc } from '../core/utils.js';
import { openDetail } from '../ui/components.js';

const labels={draft:'Borrador',approved:'Autorizado · sin enviar',revoked:'Revocado',expired:'Caducado'};
const names={dot:'Dot',chus:'Chus',codex:'Codex'};
const scopes={planificacion:'Planificación',borrador:'Borrador de contenido',revision:'Revisión'};
const rpc=(p_action,args={})=>backend.globalWriteRpc('kx_hq_owner_queue_r280',{p_action,...args});
export async function openOwnerAgentApprovals(){
 const {wrap}=openDetail({title:'Autorizaciones de agentes',subtitle:'Solo Owner. Una autorización no envía mensajes ni activa agentes.',width:'920px',body:'<form data-hq-approval-form><label>Agente responsable<select name="target"><option value="dot">Dot</option><option value="chus">Chus</option><option value="codex">Codex</option></select></label><label>Alcance<select name="scope"><option value="planificacion">Planificación</option><option value="borrador">Borrador de contenido</option><option value="revision">Revisión</option></select></label><label>Encargo<textarea name="brief" maxlength="2000" required></textarea></label><p>No incluyas contraseñas ni datos privados. No se autoriza publicar.</p><button class="btn btn-primary" type="submit">Guardar borrador</button></form><p data-hq-status aria-live="polite"></p><div data-hq-list></div>'});
 const form=wrap.querySelector('form'),list=wrap.querySelector('[data-hq-list]'),notice=wrap.querySelector('[data-hq-status]');
 const busy=on=>wrap.querySelectorAll('button').forEach(b=>{b.disabled=on;});
 async function load(){
  const rows=await rpc('list');
  list.innerHTML=Array.isArray(rows)&&rows.length?rows.map(t=>'<article class="card"><strong>'+esc(names[t.target]||'')+' · '+esc(scopes[t.scope]||'')+'</strong><p>'+esc(t.brief)+'</p><p>'+esc(labels[t.state]||'')+(t.state==='approved'&&t.approved_until?' · hasta '+esc(new Date(t.approved_until).toLocaleString()):'')+'</p>'+
    (t.state==='draft'?'<button type="button" class="btn btn-primary" data-act="approve" data-id="'+esc(t.id)+'">Autorizar por 24 h</button>':'')+
    (['draft','approved'].includes(t.state)?'<button type="button" class="btn btn-ghost" data-act="revoke" data-id="'+esc(t.id)+'">Revocar</button>':'')+
    '<details><summary>Registro</summary><ul>'+t.audit.map(x=>'<li>'+esc(({draft:'Borrador creado',approve:'Autorizado',revoke:'Revocado'})[x.action]||'')+' · '+esc(new Date(x.at).toLocaleString())+'</li>').join('')+'</ul></details></article>').join(''):'<p>No hay encargos.</p>';
 }
 async function act(run,message){busy(true);notice.textContent='Procesando…';try{await run();await load();notice.textContent=message;}catch{notice.textContent='Operación no disponible. Comprueba que tienes acceso Owner y que las migraciones están aplicadas en este entorno.';}finally{busy(false);}}
 form.onsubmit=e=>{e.preventDefault();const f=new FormData(form);const brief=String(f.get('brief')||'').trim();if(!brief)return;
  void act(async()=>{await rpc('draft',{p_target:f.get('target'),p_scope:f.get('scope'),p_brief:brief});form.reset();},'Borrador guardado; no autorizado.');
 };
 list.onclick=e=>{const b=e.target.closest('button[data-act]');if(!b)return;const op=b.dataset.act;
  if(op==='approve'&&!window.confirm('¿Autorizar este encargo concreto durante 24 horas? No se enviará ni se publicará nada.'))return;
  void act(()=>rpc(op,{p_id:b.dataset.id}),op==='approve'?'Autorización registrada; sin enviar.':'Encargo revocado.');
 };
 await act(async()=>{},'');
}

