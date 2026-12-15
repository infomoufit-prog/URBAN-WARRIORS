import http from 'node:http';import {readFile,stat} from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../web/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const index=await readFile(new URL('../web/index.html',import.meta.url),'utf8');
const css=[...index.matchAll(/<link\s+rel="stylesheet"\s+href="\.\/(css\/[a-zA-Z0-9._-]+\.css)(?:\?[^"]*)?"/g)].map(([,href])=>'<link rel="stylesheet" href="/'+href+'">').join('');
const home='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kombax · Inicio local</title>'+css+'<body><div id="app"></div><script type="module" src="/fixture-inicio.js"></script></body></html>';
const startHome=`window.UW_CONFIG={supabase:{url:location.origin+'/auth-fixture',anonKey:'qa-only'}};const {renderKombaxGateway}=await import('/js/modules/gateway.js');const mockSigned=new URLSearchParams(location.search).get('sesion')==='1';if(mockSigned){const {state}=await import('/js/core/state.js');state.session={id:'fixture-account',scope:'kombax',rol:'kombax'};}const label=s=>{document.querySelector('#qa-open')?.remove();const p=document.createElement('p');p.id='qa-open';p.setAttribute('role','status');p.textContent=s;document.querySelector('.gateway-paths').after(p);};renderKombaxGateway({onAccountAccess:mockSigned?()=>label('Mi cuenta abierta · sesión de prueba'):undefined,onClubDirectory:()=>label('Acceso a clubes · simulación local'),onDirectProfiles:()=>label('Gestión de perfiles · simulación local')});`;
const clubPage='<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kombax · Invitaciones de prueba</title>'+css+'<body><main id="main-view"><div id="invite-slot"></div><button id="sample-tutor" type="button" class="btn btn-primary">Probar invitación al tutor</button><button id="sample-future" type="button" class="btn btn-ghost">Probar futuro miembro</button></main><script type="module" src="/fixture-invitaciones.js"></script></body></html>';
const startClub=`window.UW_CONFIG={supabase:{url:location.origin+'/auth-fixture',anonKey:'qa-only'}};const {state}=await import('/js/core/state.js');const {backend}=await import('/js/core/backend.js');const {repos}=await import('/js/core/repositories.js');const ui=await import('/js/modules/student-invites-admin.js');
state.session={id:'fixture-account',club_id:'club-fixture',rol:'direccion'};
const members=[{id:'bound-fixture',nombre:'Ficha',apellidos:'de prueba',email:'minor@example.invalid',fecha_nacimiento:'2015-03-05',estado:'activo'}];
const rows=[{id:'pending-fixture',socio_id:null,email:'alumno-futuro@example.invalid',status:'pending',expires_at:'2099-12-01'},{id:'accepted-fixture',email:'aceptada@example.invalid',status:'accepted',expires_at:'2099-12-01'},{id:'sent-fixture',email:'enviada@example.invalid',status:'sent',expires_at:'2099-12-01'},{id:'expired-fixture',email:'caducada@example.invalid',status:'expired',expires_at:'2020-12-01'},{id:'unknown-fixture',email:'sin-confirmar@example.invalid',status:'pending',delivery_status:'unconfirmed',expires_at:'2099-12-01'}];
backend.readRpc=async name=>{if(name==='app_kombax_student_invites_list_r280')return rows;throw Error('Solo simulación local');};
backend.writeRpc=async(name,args)=>{if(!name.startsWith('app_kombax_student_invite_get_or_create'))throw Error('Solo simulación local');const row={id:'new-synthetic',email:args.p_email,socio_id:args.p_socio_id||null,status:'pending',expires_at:'2099-12-01'};rows.unshift(row);return row;};
repos.users.sendStudentInvitation=async id=>{const r=rows.find(x=>x.id===id);r.status='sent';return {ok:true,status:'sent',provider_accepted:true,tracking_recorded:true};};
const show=async()=>{const m=await ui.listStudentInvites();document.getElementById('invite-slot').innerHTML=ui.studentInvitesPanel(m);ui.bindStudentInvitePanel(m,members,()=>11,show);};
document.getElementById('sample-tutor').onclick=async()=>ui.openBoundStudentInvite(members[0],true,await ui.listStudentInvites(),show);
document.getElementById('sample-future').onclick=async()=>ui.openFutureStudentInvite(await ui.listStudentInvites(),show);
await show();`;
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'");
 try {
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname.startsWith('/auth-fixture/auth/v1/')){
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>2048){res.writeHead(413).end();return}}
   let args;try{args=JSON.parse(raw||'{}')}catch{res.writeHead(400).end();return}
   const send=(b,status=200)=>{res.statusCode=status;res.setHeader('content-type','application/json');res.end(JSON.stringify(b));};
   const eligible=args.email==='qa@example.invalid';
   if(u.pathname.endsWith('/recover')&&req.method==='POST')return send({});
   if(u.pathname.endsWith('/verify')&&req.method==='POST'){
    if(eligible&&args.type==='recovery'&&args.token==='123456')return send({access_token:'local-recovery-qa',refresh_token:'fake-refresh'});
    return send({code:'otp_expired',msg:'Token has expired or is invalid'},403);
   }
   if(u.pathname.endsWith('/user')&&req.method==='PUT'&&req.headers.authorization==='Bearer local-recovery-qa'){
    if(args.password==='Demo-Recovery-1')return send({});
    return send({code:'weak_password',msg:'Invalid password: does not meet password policy'},422);
   }
   if(u.pathname.endsWith('/logout')&&req.method==='POST')return send({});
   if(u.pathname.endsWith('/token')&&req.method==='POST'){
    if(eligible&&args.password==='Pending-QA-1')return send({code:'email_not_confirmed',msg:'Email not confirmed'},400);
    return send({code:'invalid_credentials',msg:'Invalid login credentials'},400);
   }
   return send({message:'Not found'},404);
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405).end();return}
  if(u.pathname==='/invitaciones-prueba'||u.pathname==='/fixture-invitaciones.js'){
   res.setHeader('Content-Type',u.pathname==='/invitaciones-prueba'?mime['.html']:mime['.js']);
   res.end(req.method==='HEAD'?undefined:u.pathname==='/invitaciones-prueba'?clubPage:startClub);return;
  }
  if(u.pathname==='/inicio-prueba'||u.pathname==='/fixture-inicio.js'){
   res.setHeader('Content-Type',u.pathname==='/inicio-prueba'?mime['.html']:mime['.js']);
   res.end(req.method==='HEAD'?undefined:u.pathname==='/inicio-prueba'?home:startHome);return;
  }
  const target=u.pathname==='/'||u.pathname==='/directorio-deportivo'||u.pathname==='/directorio-deportivo/'?'directorio-deportivo.html':decodeURIComponent(u.pathname).slice(1);
  if(target==='qa/public-directory-fixture.json'){
   res.setHeader('Content-Type',mime['.json']);res.end(req.method==='HEAD'?undefined:await readFile(new URL('../qa/public-directory-fixture.json',import.meta.url)));return;
  }
  if(!/^(?:directorio-deportivo\.html|privacy\.html|(?:assets|css|js)\/[^\\]+)$/.test(target)){res.writeHead(404).end();return}
  const p=path.resolve(root,target);
  if(!p.startsWith(path.resolve(root)+path.sep)||!(await stat(p)).isFile()){res.writeHead(404).end();return}
  res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(req.method==='HEAD'?undefined:await readFile(p));
 }catch{res.writeHead(404).end()}
});
server.listen(Number(process.env.KX_INVITE_QA_PORT||5215),'127.0.0.1',()=>console.log('QA local http://127.0.0.1:'+server.address().port+'/directorio-deportivo?demo=1'));
