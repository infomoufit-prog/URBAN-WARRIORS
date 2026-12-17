import {readPersonalStudentEntry,validateStudentEntryDetails,requireInvitationAccount,registerFutureStudentInvitation} from '/js/core/club-invite-entry.js';
const pane=document.querySelector('#pilot-alta'), status=document.querySelector('#pilot-alta-status');
const email='alumno@example.invalid',club='club-atlas-demo',id='club-qa';
const entry=readPersonalStudentEntry(new URL('?access_code=ALU-DEMO202601&club='+club,location.href));
let mode='',step=0,validated=false,fallback=false;
const copy=[
 'Elige el caso que quieres recorrer como dirección del club.',
 'Invitación preparada. Revisa el destinatario antes de enviarla al buzón simulado.',
 'Buzón de pruebas: Club Atlas te invita a entrar en Kombax.',
 'El alumno verifica el correo de la invitación. Una cuenta distinta no puede usar el enlace.',
 'Correo verificado. Ahora confirma qué acceso solicita el alumno o si va a activar una ficha existente.',
 'La solicitud del alumno nuevo queda pendiente de revisión. Dirección puede confirmar su alta en el ensayo.',
 'El alumno ya ve Club Atlas en Mi espacio. En este ensayo no se guardan datos de personas ni se modifica un club real.'
];
const b=(act,label)=>'<button data-op="'+act+'">'+label+'</button>';
function draw(){
 const controls=step===0?b('future','Invitar a un alumno nuevo')+b('bound','Invitar a un alumno con ficha existente'):step===1?b('send','Simular envío'):step===2?b('open','Abrir invitación'):step===3?b('register','Simular creación y confirmación de cuenta')+b('login','Simular entrada con cuenta existente')+b('mismatch','Probar con un correo distinto'):step===4?b('associate',mode==='bound'?'Activar mi ficha':'Enviar mi solicitud'):step===5?b('approve','Simular aprobación de dirección'):b('reset','Repetir con otro caso');
 pane.innerHTML='<h2 tabindex="-1">'+(step===6?'Acceso al club':'Paso '+(step+1))+'</h2><p>'+copy[step]+'</p>'+(step>=1&&step<=4?'<p>Correo de ejemplo: <code>'+email+'</code></p>':'')+controls;
 pane.querySelector('h2').focus();
}
pane.addEventListener('click',async e=>{
 const op=e.target.closest('button')?.dataset.op;if(!op)return;
 try{
  status.textContent='';
  if(op==='future'||op==='bound'){mode=op;step=1;}
  if(op==='send'&&step===1)step=2;
  if(op==='open'&&step===2)step=3;
  if(['login','register','mismatch'].includes(op)&&step===3){
   requireInvitationAccount({id:'student-qa',email:op==='mismatch'?'otra@example.invalid':email,email_confirmed_at:'confirmed-locally'},email);
   validated=true;step=4;
  }
  if(op==='associate'&&step===4&&validated){
   const bound=mode==='bound', type=validateStudentEntryDetails({valid:true,tipo:'alumno',club_slug:club,club_id:id,vincula_ficha:bound,socio_id:bound?'fixture-student':null},entry.slug);
   if(type==='future'){await registerFutureStudentInvitation(async(_rpc,{p_operation,p_request_id})=>({ok:true,operation:p_operation,request_id:p_request_id,data:{invitation:{tipo:'alumno'}}}),'sandbox-demo',{club_slug:entry.slug,invite_code:entry.code},crypto.randomUUID());step=5;}
   else{step=6;}
  }
  if(op==='approve'&&step===5)step=6;
  if(op==='reset'){mode='';step=0;validated=false;}
  draw();
 }catch{status.textContent='Ese correo no coincide con la invitación. Prueba con la cuenta del destinatario.';}
});
draw();