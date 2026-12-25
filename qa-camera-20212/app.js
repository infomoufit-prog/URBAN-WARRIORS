import {createSportQrCamera} from './js/core/event-sport-qr-camera.js';
import {ticketCheckinRequest} from './js/core/event-ticket-camera-model.js';
const $=id=>document.getElementById(id);
const uuid='00000000-0000-4000-8000-000000000000';
const demo={sport_id:uuid,club_card:'0'.repeat(64),paid_ticket:'KXEVT:'+uuid,free_ticket:'KXFREE:'+uuid};
const qrFiles={sport_id:'sport-demo.svg',club_card:'club-demo.svg',paid_ticket:'ticket-paid-demo.svg',free_ticket:'ticket-free-demo.svg'};
const messages={cameraOpening:'Solicitando permiso para la cámara…',cameraActive:'Cámara activa. Enfoca el QR DEMO.',cameraRead:'Código leído localmente. La cámara está cerrada.',cameraStopped:'Cámara cerrada.',cameraDenied:'Permiso de cámara denegado o bloqueado.',cameraTimeout:'Tiempo agotado; vuelve a abrir la cámara.',cameraMultiple:'Enfoca solo un código.',cameraUnavailable:'Cámara no disponible. Comprueba los permisos y la conexión.'};
let scanner=null,read=false,kindRead=null;
const used=new Set();
function clear(){read=false;kindRead=null;$('result').hidden=true;$('verify').disabled=true;$('verification').textContent='';}
function status(code){$('status').textContent=messages[code]||code;const active=['cameraOpening','cameraActive','cameraMultiple'].includes(code);$('start').disabled=active;$('stop').disabled=!active;$('kind').disabled=active;}
function reset(){scanner?.stop();scanner=null;clear();$('start').disabled=false;$('stop').disabled=true;$('kind').disabled=false;$('status').textContent='Cámara lista para iniciar.';}
$('start').onclick=()=>{reset();const kind=$('kind').value,method=kind.endsWith('_ticket')?'event_ticket':kind;const instance=createSportQrCamera({video:$('video'),method,isCurrent:()=>scanner===instance,onState:status,onCandidate:token=>{if(token!==demo[kind]){$('status').textContent='Este código no es el QR DEMO seleccionado. No se conserva ni se verifica.';return;}if(kind.endsWith('_ticket')&&!ticketCheckinRequest(uuid,token))return;read=true;kindRead=kind;$('result').hidden=false;$('verify').disabled=false;}});scanner=instance;void instance.start();};
$('stop').onclick=()=>{scanner?.stop();clear();};$('kind').onchange=()=>{reset();$('qr').src='./'+qrFiles[$('kind').value];};
$('verify').onclick=()=>{if(!read||!kindRead)return;const kind=kindRead;clear();if(kind.endsWith('_ticket')){const duplicate=used.has(kind);used.add(kind);$('verification').textContent=duplicate?'DEMO · ENTRADA YA UTILIZADA. Segundo acceso bloqueado en simulación local.':'DEMO · ENTRADA VÁLIDA. Acceso simulado una sola vez. Vuelve a leer el mismo QR para probar el bloqueo.';}else $('verification').textContent='Resultado DEMO: credencial de prueba rechazada. Simulación local; no se ha consultado ni modificado Supabase.';};
$('reset').onclick=reset;document.addEventListener('visibilitychange',()=>{if(document.hidden){scanner?.stop();clear();}});window.addEventListener('offline',()=>{scanner?.stop();clear();});
$('mode').textContent=matchMedia('(display-mode: standalone)').matches?'Modo detectado: aplicación instalada.':'Modo detectado: navegador.';
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
