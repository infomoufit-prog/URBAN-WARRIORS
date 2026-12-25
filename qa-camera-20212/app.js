import {createSportQrCamera} from './js/core/event-sport-qr-camera.js';
const $=id=>document.getElementById(id);
const demo={sport_id:'00000000-0000-4000-8000-000000000000',club_card:'0'.repeat(64)};
const messages={cameraOpening:'Solicitando permiso para la cámara…',cameraActive:'Cámara activa. Enfoca el QR DEMO.',cameraRead:'Código leído localmente. La cámara está cerrada.',cameraStopped:'Cámara cerrada.',cameraDenied:'Permiso de cámara denegado o bloqueado.',cameraTimeout:'Tiempo agotado; vuelve a abrir la cámara.',cameraMultiple:'Enfoca solo un código.',cameraUnavailable:'Cámara no disponible. Comprueba los permisos y la conexión.'};
let scanner=null,read=false;
function clear(){read=false;$('result').hidden=true;$('verify').disabled=true;$('verification').textContent='';}
function status(code){$('status').textContent=messages[code]||code;const active=['cameraOpening','cameraActive','cameraMultiple'].includes(code);$('start').disabled=active;$('stop').disabled=!active;$('kind').disabled=active;}
function reset(){scanner?.stop();scanner=null;clear();$('start').disabled=false;$('stop').disabled=true;$('kind').disabled=false;$('status').textContent='Cámara lista para iniciar.';}
$('start').onclick=()=>{reset();const method=$('kind').value;const instance=createSportQrCamera({video:$('video'),method,isCurrent:()=>scanner===instance,onState:status,onCandidate:token=>{if(token!==demo[method]){$('status').textContent='Este código no es el QR DEMO. No se conserva ni se verifica.';return;}read=true;$('result').hidden=false;$('verify').disabled=false;}});scanner=instance;void instance.start();};
$('stop').onclick=()=>{scanner?.stop();clear();};$('kind').onchange=()=>{reset();$('qr').src=$('kind').value==='sport_id'?'./sport-demo.svg':'./club-demo.svg';};
$('verify').onclick=()=>{if(!read)return;clear();$('verification').textContent='Resultado DEMO: credencial de prueba rechazada. Simulación local; no se ha consultado ni modificado Supabase.';};
$('reset').onclick=reset;document.addEventListener('visibilitychange',()=>{if(document.hidden){scanner?.stop();clear();}});window.addEventListener('offline',()=>{scanner?.stop();clear();});
$('mode').textContent=matchMedia('(display-mode: standalone)').matches?'Modo detectado: aplicación instalada.':'Modo detectado: navegador.';
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
