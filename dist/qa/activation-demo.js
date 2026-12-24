import {activationDemoCopy} from '../js/i18n/activation-checklist-copy.js';
import {activationChecklistHtml} from '../js/ui/activation-checklist.js';
const result=document.getElementById('demo-result');
function show(tipo){
 const mock={tipo,estado:'activo',verificacion_estado:'verificado',social_profile_id:'local-fixture'};
 const caps=tipo==='marca'?['profile.archive.owner_manage','showcase.publish']:tipo==='federacion'?['profile.archive.owner_manage']:[];
 result.innerHTML=activationChecklistHtml(mock,caps,tipo==='competidor'?['sport_card']:[],{demo:true});
}
const copy=activationDemoCopy();for(const [id,index] of [['demo-label',0],['demo-heading',1],['demo-description',2],['qa-federation',3],['qa-brand',4],['qa-competitor',5],['demo-reset',6]])document.getElementById(id).textContent=copy[index];
for(const [id,type] of [['qa-federation','federacion'],['qa-brand','marca'],['qa-competitor','competidor']])document.getElementById(id).addEventListener('click',()=>show(type));
document.getElementById('demo-reset').addEventListener('click',()=>{result.replaceChildren()});
