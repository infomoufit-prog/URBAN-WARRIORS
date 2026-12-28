const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fail=()=>{throw Error('ASSIST_TEAM_EDIT_UNVERIFIED')};
const field=(key,type,required,labelKey=key,options)=>({key,type,required,labelKey,...(options?{options}:{})});
const roles=['coordinacion','secretaria','economia','comunicacion','monitor'];
export const clubTeamEditSpecs=[
{id:'club.team.role.change',labelKey:'changeRole',contexts:['club'],roles:['direccion'],route:'users',fields:[field('teamId','entity',true,'teamMember'),field('role','choice',true,'role',roles)]},
{id:'club.team.student.edit',labelKey:'editStudent',contexts:['club'],roles:['direccion','secretaria','coordinacion'],route:'members',fields:[field('studentId','entity',true,'student'),field('editField','choice',true,'editField',['nombre','apellidos','telefono']),field('value','text',true,'newValue')]},
{id:'club.team.scope.assign',labelKey:'assignScope',contexts:['club'],roles:['direccion','coordinacion'],route:'scopes',fields:[field('studentId','entity',true,'student'),field('scopeId','entity',true,'scope'),field('principal','choice',true,'principal',['shared','primary'])]}
];
const specs=new Set(clubTeamEditSpecs.map(x=>x.id));
export const isClubTeamEdit=id=>specs.has(id);
const read=async(rpc,club,kind,id=null)=>{const d=await rpc('app_kx_assist_team_read_v1',{p_club_id:club,p_kind:kind,p_id:id});if(d?.club_id!==club||d.kind!==kind||!Array.isArray(d.rows)||d.rows.length>200||d.rows.some(x=>!UUID.test(x.id)||typeof x.name!=='string'))fail();return d.rows;};
const one=async(rpc,club,kind,id)=>{if(!UUID.test(id||''))fail();const a=await read(rpc,club,kind,id);if(a.length!==1||a[0].id!==id)fail();return a[0];};
export async function clubTeamEditOptions(key,scope,rpc){const k={teamId:'team',studentId:'student',scopeId:'scope'}[key];if(!k)return [];const rows=await read(rpc,scope.id,k),keyOf=x=>x.name.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase(),counts=new Map();for(const x of rows)counts.set(keyOf(x),(counts.get(keyOf(x))||0)+1);return rows.map((x,i)=>({id:x.id,label:counts.get(keyOf(x))>1?x.name+' · #'+(i+1):x.name}));}
export async function prepareClubTeamEdit(spec,s,f,rpc){
 const operation=spec.id.endsWith('.change')?'role':spec.id.endsWith('.edit')?'student':'assign';
 let id,expected,payload,preview;
 if(operation==='role'){
  id=f.teamId;expected=await one(rpc,s.id,'team',id);if(!roles.includes(f.role)||!Array.isArray(expected.roles))fail();
  payload={role:f.role};preview={person:expected.name,previousRole:expected.coordination?'coordinacion':expected.roles.join(', '),role:f.role};
 }else if(operation==='student'){
  id=f.studentId;expected=await one(rpc,s.id,'student',id);const field=f.editField,value=String(f.value||'').trim();
  if(!['nombre','apellidos','telefono'].includes(field)||typeof expected.nombre!=='string'||typeof expected.apellidos!=='string'||!value||value.length>160||/[\x00-\x1f\x7f]/.test(value)||field==='telefono'&&(value.length>50||!/^\+?[0-9][0-9 ()-]{5,49}$/.test(value)))fail();
  payload={field,value};preview={person:expected.name,editField:field,previousValue:expected[field]||'',newValue:value};
 }else{
  id=f.studentId;const student=await one(rpc,s.id,'student',id),scope=await one(rpc,s.id,'scope',f.scopeId),assignments=await read(rpc,s.id,'assignment',id);
  if(!['primary','shared'].includes(f.principal))fail();expected={student,scope,assignments};payload={scope_id:scope.id,principal:f.principal==='primary'};
  preview={person:student.name,scope:scope.name,principal:f.principal,previousScope:assignments.map(a=>a.name+(a.principal?' (principal)':'')).join(', ')};
 }
 return {normalized:{operation,id,expected,payload},preview};
}
export async function refreshClubTeamEdit(spec,s,n,rpc){
 const f=n.operation==='role'?{teamId:n.id,role:n.payload.role}:n.operation==='student'?{studentId:n.id,editField:n.payload.field,value:n.payload.value}:{studentId:n.id,scopeId:n.payload.scope_id,principal:n.payload.principal?'primary':'shared'};
 const fresh=await prepareClubTeamEdit(spec,s,f,rpc);if(JSON.stringify(fresh.normalized)!==JSON.stringify(n))fail();
}
export async function performClubTeamEdit(s,n,key,rpc){
 const d=await rpc('app_kx_assist_team_change_v1',{p_club_id:s.id,p_operation:n.operation,p_id:n.id,p_expected:n.expected,p_payload:n.payload,p_request_id:key,p_confirm:true});
 if(d?.ok!==true||d.club_id!==s.id||d.id!==n.id||d.operation!==n.operation||d.request_id!==key)fail();
 const fresh=n.operation==='assign'?await read(rpc,s.id,'assignment',n.id):await one(rpc,s.id,n.operation==='role'?'team':'student',n.id);
 if(JSON.stringify(fresh)!==JSON.stringify(d.data))fail();
 if(n.operation==='role'){const expected=n.payload.role==='coordinacion'?['comunicacion','economia','secretaria']:[n.payload.role];if(fresh.coordination!==(n.payload.role==='coordinacion')||JSON.stringify(fresh.roles)!==JSON.stringify(expected))fail();}
 if(n.operation==='student'&&fresh[n.payload.field]!==n.payload.value)fail();
 if(n.operation==='assign'&&(!fresh.some(x=>x.id===n.payload.scope_id&&x.principal===n.payload.principal)||n.payload.principal&&fresh.filter(x=>x.principal).length!==1))fail();
 return {verified:true,actionId:'club.team.'+(n.operation==='role'?'role.change':n.operation==='student'?'student.edit':'scope.assign'),status:'editVerified'};
}
export function clubTeamEditIntent(text){
 const t=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 if(/\b(?:no|nunca|elimina|borra|revoca|cancela)\b/.test(t))return '';
 if(/\b(?:cambia|cambiar|edita|editar|modifica|modificar)\b.*\brol\b/.test(t))return 'club.team.role.change';
 if(/\b(?:asigna|asignar|reasigna|reasignar|mueve|mover)\b.*\b(?:alumno|socio)\b.*\bambito\b/.test(t))return 'club.team.scope.assign';
 if(/\b(?:cambia|cambiar|edita|editar|modifica|modificar|corrige|corregir)\b.*\b(?:alumno|socio)\b/.test(t)&&!/\b(?:fecha|nacimiento|email|correo|contrasena|cuenta|tutor|rol|baja)\b/.test(t))return 'club.team.student.edit';
 return '';
}
export function clubTeamReadIntent(text){
 const t=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/^[¿¡]+|[?!]+$/g,'').trim();
 if(/^(?:que alumnos (?:tengo|tenemos|hay)|(?:muestra(?:me)?|consulta|ver|lista|dime) (?:los |mis )?(?:alumnos|socios)(?: del club)?)$/.test(t))return 'student';
 if(/^(?:(?:muestra(?:me)?|consulta|ver|lista|dime) (?:los |las |mis )?)?(?:ambitos(?: y privacidad)?|ambitos de trabajo)(?: del club)?$/.test(t))return 'scope';
 if(/^(?:(?:muestra(?:me)?|consulta|ver|lista|dime) (?:los |las |mis )?)?(?:roles(?: del equipo)?|equipo y roles|miembros del equipo)(?: del club)?$/.test(t))return 'roles';
 return '';
}
export async function readClubTeamOverview({backend,scope,kind,isCurrent}){
 if(!scope||!['scope','roles','student'].includes(kind)||typeof isCurrent!=='function'||!isCurrent()||kind==='scope'&&!['direccion','coordinacion'].includes(scope.role)||kind==='roles'&&scope.role!=='direccion'||kind==='student'&&!['direccion','secretaria','coordinacion'].includes(scope.role))fail();
 const rows=await read(async(n,a)=>{if(!isCurrent())fail();const d=await backend.globalReadRpc(n,a);if(!isCurrent())fail();return d;},scope.id,kind);
 return rows.map(x=>({name:x.name,...(kind==='roles'?{roles:x.coordination?['coordinacion']:x.roles}:{} )}));
}
