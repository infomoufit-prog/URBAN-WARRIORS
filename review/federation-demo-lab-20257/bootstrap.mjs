// Persistent visual warning and explicit fixture-only navigation.
document.addEventListener('click',event=>{const a=event.target.closest('a[href]');if(a){const u=new URL(a.href,location.href);if(u.origin!==location.origin){event.preventDefault();document.getElementById('lab-status').textContent='Enlaces externos bloqueados en el laboratorio.';}}},true);
window.open=()=>null;
await import('/lab-fixture.mjs');
const qa=window.qa,I=window.sharedFixture.ids,F=window.sharedFixture;
const controls=document.getElementById('lab-actions'),status=document.getElementById('lab-status');
const {state}=await import('/js/core/state.js'),{repos}=await import('/js/core/repositories.js'),{backend}=await import('/js/core/backend.js');
const priorRead=backend.globalReadRpc;
const readCaps=new Set(['federation.federates.read','federation.licenses.read','federation.clubs.read']);
backend.globalReadRpc=async(name,args)=>{
 if(name==='app_kombax_federation_team_has_capability_v200')return state.session?.id===I.federation_user&&args.p_federation_profile_id===I.federation_profile&&readCaps.has(args.p_capability);
 return priorRead(name,args);
};
repos.federationLicenses.federationContext=async id=>state.session?.id===I.federation_user&&id===I.federation_profile?{profile:{id,name:'Federación DEMO · simulación local',verification:'verificado'},kpis:{federates_active:2,licenses_pending:0,licenses_expiring:0,clubs_active:2},licenses:F.athletes.map((a,i)=>({id:I[a.ref+'_license'],holder_name:a.name,club_name:i?'Club Sur DEMO':'Club Norte DEMO',discipline:F.discipline,category:F.category,license_number:'DEMO-'+(i+1),season:'2027',expires_at:'2027-12-31',status:'active'})),federates:F.athletes.map((a,i)=>({holder_name:a.name,club_names:[i?'Club Sur DEMO':'Club Norte DEMO'],active_licenses:1,total_licenses:1,next_expiry:'2027-12-31'})),clubs:[{club_id:I.club_north,club_name:'Club Norte DEMO',relationship_label:'Afiliado DEMO',status:'active',federates:1},{club_id:I.club_south,club_name:'Club Sur DEMO',relationship_label:'Afiliado DEMO',status:'active',federates:1}]}:null;
const dashboard=async()=>{qa.actor('fed');const {renderFederationAdmin}=await import('/js/modules/federation-licenses.js');return renderFederationAdmin(I.federation_profile,{onBack:()=>qa.create(),focus:'overview'})};
const routes=[
 ['admin','Mi Federación · consulta',dashboard],['create','Federación · Mis Eventos',()=>qa.create()],['coord-fed','Coordinar clubes',()=>qa.coord('fed')],['coord-north','Club Norte · aceptar',()=>qa.coord('north')],['coord-south','Club Sur · aceptar',()=>qa.coord('south')],
 ['prepare','Preparar publicación (sim.)',()=>qa.publication('fed')],['owner','Owner simulado · revisión',()=>qa.publication('owner')],['official','Árbitro simulado · aceptación',()=>qa.publication('official')],['preview-ready','Continuar tras pruebas SQL',()=>{qa.seedReviewedPublication();return qa.organizer()}],['preview','Vista pública ficticia',()=>qa.preview()],
 ['registration-north','Club Norte · inscripción',()=>qa.registration('north')],['registration-south','Club Sur · inscripción',()=>qa.registration('south')],['holder-a','Titular A · confirmar',()=>qa.registration('athlete_a')],['holder-b','Titular B · confirmar',()=>qa.registration('athlete_b')],
 ['licenses-a','Titular A · licencia',()=>qa.holder('athlete_a')],['licenses-b','Titular B · licencia',()=>qa.holder('athlete_b')],['organizer','Organizador · participantes',()=>qa.organizer()],['qr-a','Titular A · QR simulado',()=>qa.qr('athlete_a')],['qr-b','Titular B · QR simulado',()=>qa.qr('athlete_b')],
 ['sport','Control deportivo',()=>qa.sports()],['matching','Emparejamiento privado',()=>qa.matchmaking()],['comms','Comunicaciones simuladas',()=>qa.comms('event')],['report','Informe agregado local',()=>qa.compReport()],['migration','Migración DEMO',()=>qa.migration()],['outsider','Club ajeno · verificar bloqueo',()=>qa.coord('outsider')]
];
let busy=false;
for(const [id,label,run] of routes){
 const b=document.createElement('button');b.type='button';b.dataset.labAction=id;b.textContent=label;b.className='btn btn-ghost';
 b.addEventListener('click',async()=>{if(busy)return;busy=true;status.textContent='Abriendo '+label+'…';try{await run();status.textContent='Vista local: '+label+' · sin operación real.';document.getElementById('lab-panel').querySelector('details').open=false;}catch{status.textContent='Paso bloqueado en el laboratorio. Revisa primero los requisitos de la secuencia.';}finally{busy=false}});controls.append(b);
}
const reset=document.createElement('button');reset.type='button';reset.className='btn btn-ghost';reset.textContent='Reiniciar DEMO local';reset.addEventListener('click',()=>location.reload());controls.append(reset);
status.textContent='14 verificaciones SQL locales correctas · pruebas de interfaz en memoria · selecciona el recorrido.';
window.labReady=true;
