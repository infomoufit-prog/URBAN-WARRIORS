import {state} from './state.js';
import {client} from './backend.js';
import {releaseReady} from './release-readiness.js';
import {getLocale} from '../i18n/index.js';
import {arenaRows} from '../ui/arena-board.js';
const version='arena-internal-staff-portrait-v1';
const notice='Autorizo voluntariamente que mi foto deportiva privada ya guardada se muestre solo al equipo de gestión autorizado (dirección y secretaría) de este club en la Arena de este evento interno, hasta que finalice, venza el permiso o lo retire. No se publica ni se comparte con otros participantes, familias, clubes o redes. Puedo retirar este permiso sin afectar a mi inscripción.';
const copy={
 es:['Foto en Arena privada',notice,'Autorizar en este evento','Retirar autorización','Autorización vigente','Sin autorización vigente','Revisar disponibilidad','No disponible. Tu inscripción no cambia.'],
 en:['Photo in private Arena','I voluntarily authorize my existing private sports photo to be shown only to the authorized management team (club direction and administration) in this internal event’s Arena, until the event ends, permission expires or I withdraw it. It is not published or shared with other participants, families, clubs or networks. Withdrawal does not affect my registration.','Authorize for this event','Withdraw authorization','Authorization active','No active authorization','Check availability','Unavailable. Your registration is unchanged.'],
 ca:['Foto a l’Arena privada','Autoritzo voluntàriament que la meva foto esportiva privada ja desada es mostri només a l’equip de gestió autoritzat (direcció i secretaria) del club a l’Arena d’aquest esdeveniment intern, fins que finalitzi, caduqui el permís o el retiri. No es publica ni es comparteix amb altres participants, famílies, clubs o xarxes. Puc retirar el permís sense afectar la inscripció.','Autoritza en aquest esdeveniment','Retira l’autorització','Autorització vigent','Sense autorització vigent','Comprova la disponibilitat','No disponible. La inscripció no canvia.'],
 fr:['Photo dans l’Arena privée','J’autorise volontairement l’affichage de ma photo sportive privée déjà enregistrée uniquement à l’équipe de gestion autorisée (direction et secrétariat) du club dans l’Arena de cet événement interne, jusqu’à sa fin, l’expiration de l’autorisation ou son retrait. Elle n’est ni publiée ni partagée avec les autres participants, familles, clubs ou réseaux. Le retrait n’affecte pas mon inscription.','Autoriser pour cet événement','Retirer l’autorisation','Autorisation en vigueur','Aucune autorisation en vigueur','Vérifier la disponibilité','Indisponible. Votre inscription ne change pas.'],
 pt:['Foto na Arena privada','Autorizo voluntariamente que a minha foto desportiva privada já guardada seja mostrada apenas à equipa de gestão autorizada (direção e secretaria) do clube na Arena deste evento interno, até ao fim do evento, ao termo da autorização ou à sua retirada. Não é publicada nem partilhada com outros participantes, famílias, clubes ou redes. A retirada não afeta a inscrição.','Autorizar neste evento','Retirar autorização','Autorização vigente','Sem autorização vigente','Verificar disponibilidade','Indisponível. A inscrição não muda.'],
 it:['Foto nell’Arena privata','Autorizzo volontariamente la visualizzazione della mia foto sportiva privata già salvata solo al personale gestionale autorizzato (direzione e segreteria) del club nell’Arena di questo evento interno, fino alla fine dell’evento, alla scadenza del permesso o al suo ritiro. Non viene pubblicata né condivisa con altri partecipanti, famiglie, club o reti. Il ritiro non incide sulla mia iscrizione.','Autorizza per questo evento','Ritira autorizzazione','Autorizzazione attiva','Nessuna autorizzazione attiva','Verifica disponibilità','Non disponibile. La tua iscrizione non cambia.'],
 de:['Foto in privater Arena','Ich erlaube freiwillig, dass mein bereits gespeichertes privates Sportfoto ausschließlich der autorisierten Vereinsleitung und Verwaltung in der Arena dieser internen Veranstaltung gezeigt wird, bis diese endet, die Erlaubnis abläuft oder ich sie widerrufe. Es wird nicht veröffentlicht oder mit anderen Teilnehmern, Familien, Vereinen oder Netzwerken geteilt. Ein Widerruf ändert meine Anmeldung nicht.','Für diese Veranstaltung erlauben','Erlaubnis widerrufen','Erlaubnis gültig','Keine gültige Erlaubnis','Verfügbarkeit prüfen','Nicht verfügbar. Deine Anmeldung bleibt unverändert.'],
 th:['รูปใน Arena ส่วนตัว','ฉันยินยอมโดยสมัครใจให้แสดงรูปกีฬาส่วนตัวที่บันทึกไว้แล้วต่อฝ่ายบริหารที่ได้รับอนุญาตของสโมสรเท่านั้นใน Arena ของกิจกรรมภายในนี้ จนกว่ากิจกรรมสิ้นสุด สิทธิ์หมดอายุ หรือฉันถอนสิทธิ์ ไม่มีการเผยแพร่หรือแบ่งปันกับผู้เข้าร่วมคนอื่น ครอบครัว สโมสร หรือเครือข่าย การถอนสิทธิ์ไม่กระทบการลงทะเบียน','อนุญาตในกิจกรรมนี้','ถอนสิทธิ์','มีสิทธิ์ใช้งาน','ไม่มีสิทธิ์ใช้งาน','ตรวจสอบความพร้อม','ไม่สามารถใช้งานได้ การลงทะเบียนไม่เปลี่ยนแปลง'],
 fil:['Larawan sa pribadong Arena','Kusang pinahihintulutan kong ipakita ang aking naka-save na pribadong sports photo sa awtorisadong management team lamang (direksyon at administrasyon) ng club sa Arena ng panloob na event na ito, hanggang matapos ang event, mag-expire ang pahintulot o bawiin ko ito. Hindi ito ilalathala o ibabahagi sa ibang kalahok, pamilya, club o network. Hindi maaapektuhan ang aking rehistrasyon kapag binawi.','Pahintulutan sa event na ito','Bawiin ang pahintulot','Aktibo ang pahintulot','Walang aktibong pahintulot','Suriin ang availability','Hindi available. Hindi magbabago ang rehistrasyon.']
};
const staffHints={
 es:'Fotos solo con permiso específico de este evento y retrato privado vigente del titular adulto vinculado. Solo dirección y secretaría; el resto muestra iniciales.',
 en:'Photos require specific permission for this event and an active private portrait of a linked adult member. Direction and administration only; otherwise initials.',
 ca:'Fotos només amb permís específic d’aquest esdeveniment i retrat privat vigent del titular adult vinculat. Només direcció i secretaria; la resta mostra inicials.',
 fr:'Photos uniquement avec autorisation propre à cet événement et portrait privé valide du membre adulte lié. Direction et secrétariat uniquement ; sinon initiales.',
 pt:'Fotos apenas com autorização específica deste evento e retrato privado vigente do adulto vinculado. Só direção e secretaria; os outros mostram iniciais.',
 it:'Foto solo con autorizzazione specifica per questo evento e ritratto privato valido del membro adulto collegato. Solo direzione e segreteria; altrimenti iniziali.',
 de:'Fotos nur mit veranstaltungsspezifischer Erlaubnis und gültigem privatem Foto des verknüpften erwachsenen Mitglieds. Nur Vereinsleitung und Verwaltung; sonst Initialen.',
 th:'แสดงรูปเฉพาะเมื่อมีสิทธิ์เฉพาะกิจกรรมนี้และรูปส่วนตัวที่ยังได้รับอนุญาตของสมาชิกผู้ใหญ่ที่เชื่อมโยง เฉพาะฝ่ายบริหาร มิฉะนั้นใช้อักษรย่อ',
 fil:'Mga larawan lamang na may pahintulot sa event na ito at aktibong pribadong portrait ng naka-link na adult member. Direksyon at administrasyon lamang; kung wala, inisyal.'
};
const labels=()=>copy[getLocale()]||copy.en;
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const actor=()=>state.session;
export const arenaPortraitGate=()=>releaseReady('arenaPrivatePortraitNext');
const holderGate=()=>arenaPortraitGate()||releaseReady('arenaPrivatePortraitWithdrawalsNext');
const staff=(s,c)=>Boolean(s?.id&&s.club_id===c&&!s.support_mode&&['direccion','secretaria'].includes(s.rol));
export const arenaPortraitStaffHint=c=>arenaPortraitGate()&&staff(actor(),c)?(staffHints[getLocale()]||staffHints.en):'';
const holder=(s,c)=>Boolean(s?.id&&s.club_id===c&&!s.support_mode&&s.rol==='alumno');
const call=(name,args,current)=>client.request('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(args),assertCurrent:current,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',timeoutMs:8000});
const jpeg=x=>{
 if(typeof x!=='string'||x.length<8||x.length>174764||!/^[A-Za-z0-9+/]+={0,2}$/.test(x))return '';
 try{const b=atob(x);return b.length>=4&&b.length<=131072&&b.charCodeAt(0)===255&&b.charCodeAt(1)===216&&b.charCodeAt(b.length-2)===255&&b.charCodeAt(b.length-1)===217?'data:image/jpeg;base64,'+x:'';}catch{return '';}
};
const events=['kombax-account-context-changed','kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate','pagehide'];
// No persistent URL, cache, storage or public fallback. Photos are held only in this view.
export function privateArenaPortraitProjection({host,club,event,isCurrent,read=call}){
 let cache=new Map(),seq=0,dead=false,expiry=null,renderEpoch=0;
 const valid=()=>!dead&&host?.isConnected&&isCurrent()&&arenaPortraitGate()&&staff(actor(),club)&&uuid(club)&&uuid(event)&&!document.hidden;
 const strip=()=>{renderEpoch++;cache.clear();clearTimeout(expiry);expiry=null;for(const img of host?.querySelectorAll('.arena-side img')||[]){img.removeAttribute('src');const n=document.createElement('div');n.className='arena-initial';n.textContent=(img.parentElement?.querySelector('b')?.textContent||'').slice(0,2).toUpperCase();img.replaceWith(n);}};
 const invalidate=()=>{seq++;strip();};
 const changed=()=>{if(!valid())invalidate();};
 const contextChanged=e=>{if(e?.type==='pagehide'||!host?.isConnected||!isCurrent())dispose();else invalidate();};
 const observer=new MutationObserver(()=>{if(!host?.isConnected)dispose();});
 const dispose=()=>{if(dead)return;dead=true;observer.disconnect();invalidate();for(const ev of events)window.removeEventListener(ev,contextChanged);document.removeEventListener('visibilitychange',changed);};
 observer.observe(document.body,{childList:true,subtree:true});for(const ev of events)window.addEventListener(ev,contextChanged);document.addEventListener('visibilitychange',changed);
 async function project(fights,participants){
  const rows=arenaRows(fights,participants,true), ticket=++seq,started=Date.now();
  if(!valid()){strip();return rows;}
  // Exact registration identifiers only, never names. Unconfirmed/external excluded twice.
  const allowed=new Set(participants.filter(p=>p?.club_id===club&&p.evento_id===event&&p.estado==='confirmado'&&p.externo===false&&uuid(p.id)&&uuid(p.socio_id)).map(p=>p.id));
  const fightMap=new Map(fights.filter(f=>f?.club_id===club&&f.evento_id===event&&f.estado!=='cancelado').map(f=>[String(f.id),f]));
  const wanted=[...new Set([...fightMap.values()].flatMap(f=>[f.participante_a_id,f.participante_b_id]).filter(id=>allowed.has(id)))];
  if(wanted.length>120){strip();return rows;} // sanity cap, never request unbounded photos.
  const next=new Map();
  try{
   const batches=[];for(let i=0;i<wanted.length;i+=12){batches.push(wanted.slice(i,i+12));}
   await Promise.all(batches.map(async ids=>{
    const known=Object.fromEntries(ids.filter(id=>cache.has(id)).map(id=>[id,cache.get(id).grant]));
    const out=await read('kx_arena_portraits_read_next',{p_club:club,p_event:event,p_registrations:ids,p_known:known},()=>valid()&&ticket===seq);
    if(!valid()||ticket!==seq)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
    if(out?.club!==club||out?.event!==event||!Array.isArray(out.rows)||out.rows.length>ids.length)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
    for(const x of out.rows){
     if(!ids.includes(x?.registration)||!uuid(x.grant)||next.has(x.registration))throw Error('ARENA_PORTRAIT_UNAVAILABLE');
     const prev=cache.get(x.registration),image=x.photo===null&&prev?.grant===x.grant?prev.image:jpeg(x.photo);
     if(!image)throw Error('ARENA_PORTRAIT_UNAVAILABLE');
     next.set(x.registration,{grant:x.grant,image});
    }
   }));
   if(!valid()||ticket!==seq)return rows;
   const remaining=12000-(Date.now()-started);if(remaining<=0){invalidate();return rows;}
   clearTimeout(expiry);
   // New generation after a timeout/context invalidation causes actual Arena redraw.
   cache=next;expiry=setTimeout(()=>{if(!dead)invalidate();},remaining);
   for(const r of rows){const f=fightMap.get(r.id);if(!f)continue;for(const k of ['a','b']){const id=f['participante_'+k+'_id'],v=cache.get(id);if(v)r[k].photo=renderEpoch+':'+id+':'+v.grant;}}
   return rows;
  }catch{if(ticket===seq)strip();return rows;}
 }
 const photoUrl=key=>{if(!valid()||typeof key!=='string')return '';const [epoch,id,grant]=key.split(':');const v=cache.get(id);return epoch===String(renderEpoch)&&v?.grant===grant?v.image:'';};
 return {project,photoUrl,dispose};
}
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
export function mountArenaPortraitChoice(host,{club,event,registration,isCurrent,read=call}){
 if(!host||!holderGate()||!holder(actor(),club)||![club,event,registration].every(uuid))return {dispose(){}};
 let dead=false,seq=0,busy=false;
 const valid=()=>!dead&&host.isConnected&&isCurrent()&&holder(actor(),club)&&holderGate();
 const dispose=()=>{dead=true;seq++;host.replaceChildren();};
 const L=labels(),status=el('p');status.setAttribute('role','status');
 const refresh=async()=>{
  if(!valid()||busy)return;const ticket=++seq;host.replaceChildren(status);status.textContent=L[6];
  let out;try{out=await read('kx_arena_portrait_choice_status_next',{p_club:club,p_event:event,p_registration:registration},()=>valid()&&ticket===seq);}catch{if(valid())status.textContent=L[7];return;}
  if(!valid()||ticket!==seq)return;
  if(out?.registration!==registration||out.version!==version||out.notice!==notice||![out.active,out.can_authorize,out.can_withdraw].every(v=>typeof v==='boolean')||(out.grant!==null&&!uuid(out.grant))){status.textContent=L[7];return;}
  if(!out.can_authorize&&!out.can_withdraw){host.replaceChildren();return;}
  const heading=el('strong',L[0]),description=el('p',L[1]),actions=el('div');actions.className='row-actions';
  status.textContent=out.active?L[4]:L[5];host.replaceChildren(heading,description,status,actions);
  const choice=(authorize)=>{
   const label=el('label'),check=el('input');check.type='checkbox';label.append(check,document.createTextNode(' '+L[authorize?2:3]));
   const button=el('button',L[authorize?2:3]);button.type='button';button.className='btn btn-ghost';button.disabled=true;
   check.onchange=()=>{button.disabled=!check.checked;};
   button.onclick=async()=>{if(!valid()||busy||!check.checked||(authorize&&!arenaPortraitGate()))return;busy=true;button.disabled=true;const writeTicket=++seq;
    try{const data=await read('kx_arena_portrait_choice_next',{p_club:club,p_event:event,p_registration:registration,p_expected:out.grant,p_revision:authorize?out.revision:null,p_authorize:authorize,p_confirm:true,p_notice_version:version,p_choice_revision:authorize?out.choice_revision:null},()=>valid()&&writeTicket===seq);if(!valid()||writeTicket!==seq)return;if(data?.registration!==registration||data.active!==authorize)throw Error();}catch{if(valid())status.textContent=L[7];}finally{busy=false;if(valid())void refresh();}
   };actions.append(label,button);
  };
  if(arenaPortraitGate()&&out.can_authorize&&!out.active&&uuid(out.revision)&&typeof out.choice_revision==='string'&&/^[a-f0-9]{64}$/.test(out.choice_revision))choice(true);
  if(out.can_withdraw&&uuid(out.grant))choice(false);
  const retry=el('button',L[6]);retry.type='button';retry.className='btn btn-ghost';retry.onclick=()=>void refresh();actions.append(retry);
 };
 void refresh();return {dispose};
}
