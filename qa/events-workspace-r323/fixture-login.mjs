const profiles={organizador:1,equipo:2,competidor:3,externo:4,invitado:5,sin_verificar:6};
const key='uw2_supabase_session',label=document.getElementById('fixture-state'),select=document.getElementById('account');
document.getElementById('activate').onclick=()=>{
 const actor=select.value,n=profiles[actor];if(!Object.hasOwn(profiles,actor))return;
 localStorage.setItem(key,JSON.stringify({access_token:"kx_fixture_token_"+actor,expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0')}}));
 label.textContent='Cuenta de prueba activa. Si venías de una invitación, vuelve a su pestaña para aceptarla.';
};
document.getElementById('clear').onclick=()=>{localStorage.removeItem(key);label.textContent='Sesión de prueba cerrada.';};
