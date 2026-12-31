import os
from pathlib import Path
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
import re,tempfile

def fixture_html(repo):
 copy=(repo/'web/js/i18n/fight-desk-review-copy.js').read_text()
 copy=re.sub(r'^import .*;\n','',copy,flags=re.M).replace('export const deskCopy','const deskCopy').replace('getLocale()',"'es'")
 module=(repo/'web/js/modules/fight-desk-review.js').read_text()
 module=re.sub(r'^import .*;\n','',module,flags=re.M).replace('export async function','async function').replace("const m=await import('../ui/round-timer.js');","const m={openRoundTimer:async o=>{window.lastTimer=o;}};")
 fixture="""const C=deskCopy;const state={session:{id:'10000000-0000-4000-8000-000000000001',club_id:'10000000-0000-4000-8000-000000000002'}};const sourceId='10000000-0000-4000-8000-000000000003',club=state.session.club_id;let valid=true;\nconst releaseReady=name=>name!=='eventFightDeskHistory20250'||window.historyGate!==false,captureCommerceContext=()=>()=>valid,bindCommerceViewGuard=()=>{},discardModalLayer=x=>x.remove();\nconst openDetail=o=>{const host=document.createElement('main');host.innerHTML=o.body;document.body.append(host);return {wrap:host}};\nconst row=(i)=>({id:'10000000-0000-4000-8000-00000000000'+i,orden:i-3,category:'Exhibición',ring:'Ring A',red:'Alias Rojo',blue:'Alias Azul',state:'wait',revision:0,decision:null});\nconst data={events:[row(4),row(5)],interclub:[row(4),row(5)]};\nconst histories={events:new Map(),interclub:new Map()};window.historyCalls=0;
const requests=new Map();const backend={globalWriteRpc:async(name,args,current)=>{if(!current()||window.denied)throw Error();const {p_source:source,p_event:event,p_club:club,p_action:op,p}=args;
 if(name==='app_kx_fight_desk_history_review'){window.historyCalls++;if(window.staff||window.historyGate===false)throw Error();const h=histories[source];if(op==='list')return {source,event,club,official:false,record_written:false,rows:data[source].map(r=>{const x=h.get(r.id)||{event_revision:0,event_status:'unconfirmed',pair_status:'none'};return {fight:r.id,...x,can_confirm:r.state==='done'&&x.event_revision===0,can_prepare:x.event_status==='confirmed'&&x.pair_status!=='pending_review',can_correct:r.state==='done'&&x.event_status==='confirmed',can_revoke:x.event_status==='confirmed'}})};
  const x=h.get(p.fight)||{event_revision:0,event_status:'unconfirmed',pair_status:'none'};if(x.event_revision!==p.revision||!p.confirm||!p.request)throw Error();
  if(op==='confirm_prepare'){x.event_revision++;x.event_status='confirmed';x.pair_status='pending_review'}
  else if(op==='correct'){x.event_revision++;x.pair_status='revoked';const r=data[source].find(x=>x.id===p.fight);r.revision++;r.decision=p.decision}
  else if(op==='propose'){x.pair_status='pending_review'}
  else if(op==='revoke'){x.event_revision++;x.event_status='revoked';x.pair_status='revoked'}
  h.set(p.fight,x);return {official:false,record_written:false,event_revision:x.event_revision,event_status:x.event_status,history_preparation:op==='confirm_prepare'||op==='propose'?'pending_review':'not_requested'};
 }\n if(op==='index')return {events:[{id:sourceId,club:state.session.club_id,title:'Jornada'}]}; const list=()=>({official:false,source,event,club,title:'Jornada',can_present:!window.staff,rows:structuredClone(data[source])});if(op==='list')return list();const r=data[source].find(x=>x.id===p.fight);if(r.revision!==p.revision)throw Error();if(op==='start'){r.state='live'}else{r.state='done';r.decision=p.decision;}r.revision++;return {confirmed:{official:false,operation:op,revision:r.revision},sheet:list()};}};\nwindow.external=()=>openFightDeskReview();window.internal=()=>openFightDeskReview({source:'interclub',event:sourceId,club});"""
 return "<!doctype html><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>*{box-sizing:border-box}body{margin:0;padding:16px;background:#141519;color:#fff;font:16px system-ui}main{max-width:1050px;margin:auto}button,select{font:inherit;max-width:100%;margin:6px;padding:8px}</style><button onclick=\"external()\">Entrada Events</button><button onclick=\"internal()\">Entrada Interclub</button>"+'<script>'+copy+'\n'+fixture+'\n'+module+'</script>'

repo=here.parent.parent
# Verify exact entry-point bindings and mirrors; browser supplies only their environment and mock RPC.
for prefix in ['dist','android/app/src/main/assets/www']:
 for rel in ['js/modules/fight-desk-review.js','js/modules/kombax-events.js','js/modules/events.js','js/i18n/fight-desk-review-copy.js']:
  assert (repo/prefix/rel).read_bytes()==(repo/'web'/rel).read_bytes()
assert "id=\"kx-events-fight-desk\"" in (repo/'web/js/modules/kombax-events.js').read_text()
assert "querySelector('#event-combat-desk')" in (repo/'web/js/modules/events.js').read_text()
tmp=tempfile.TemporaryDirectory(); html=Path(tmp.name)/'fixture.html'; html.write_text(fixture_html(repo))
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('KX_CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 for w,h in [(360,800),(390,844),(844,390),(768,1024),(1280,800)]:
  p=b.new_page(viewport={'width':w,'height':h});p.on('dialog',lambda d:d.accept());p.goto(html.as_uri())
  p.get_by_role('button',name='Entrada Events').click();p.get_by_role('button',name='Jornada',exact=True).click()
  p.get_by_role('heading',name='Jornada').wait_for()
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
  p.get_by_label('Elegir resultado').first.select_option('blue')
  p.get_by_role('button',name='Guardar resultado').first.click()
  p.get_by_text('Resultado provisional: Esquina azul').wait_for()
  p.get_by_role('button',name='Confirmar resultado y preparar ambas fichas').click()
  p.get_by_text('Dos propuestas pendientes de revisión',exact=False).wait_for()
  if w in [390,1280] and os.environ.get('KX_CAPTURE'):
   p.screenshot(path=str(Path(os.environ['KX_CAPTURE'])/f'mesa-history-real-{w}.png'),full_page=True)
  p.get_by_label('Corregir resultado privado').select_option('draw')
  p.get_by_role('button',name='Corregir resultado privado').click()
  p.get_by_text('Propuestas revocadas',exact=False).wait_for()
  p.get_by_role('button',name='Preparar ambas propuestas').click()
  p.get_by_text('Dos propuestas pendientes de revisión',exact=False).wait_for()
  p.get_by_role('button',name='Revocar confirmación privada').click()
  p.get_by_text('Confirmación revocada',exact=False).wait_for()
  p.reload();p.evaluate('window.historyGate=false');p.get_by_role('button',name='Entrada Interclub').click()
  p.get_by_role('heading',name='Jornada').wait_for();assert p.evaluate('window.historyCalls')==0
  p.reload();p.evaluate('window.staff=true');p.get_by_role('button',name='Entrada Events').click();p.get_by_role('button',name='Jornada',exact=True).click()
  p.get_by_role('heading',name='Jornada').wait_for();assert p.evaluate('window.historyCalls')==0
  assert p.evaluate('document.documentElement.scrollWidth <= innerWidth');p.close();print(f'PASS {w}×{h}: manual no timer, private confirmation/pair, correction/revoke, gate and role denial')
 b.close()
