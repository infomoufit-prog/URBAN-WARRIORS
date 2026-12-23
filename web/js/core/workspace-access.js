// Account access is independent from the active tenant or Social publishing identity.
// Only server-returned, authorized targets are passed here. This model never grants a role.
const list=value=>Array.isArray(value)?value:[];
const text=value=>String(value??'').trim();
const closed=new Set(['suspendido','cerrado','archivado','suspended','closed','archived']);
export function workspaceContextKind(target){
  if(target?.kind==='club'){
    if(target.role==='familia')return 'family';
    if(target.role==='alumno')return 'member';
    return 'club_management';
  }
  if(target?.kind==='profile')return ['club','marca','federacion'].includes(target.type)?'organization_profile':'personal_profile';
  return 'account';
}
export function accountWorkspaceTargets({profiles=[],clubs=[],settings=[]}={}){
  const archived=new Set(list(settings).filter(x=>x?.archived===true).map(x=>text(x.profile_id)));
  const unique=new Map();
  // Never merge a private club workspace with the public identity of that club.
  // Records with missing IDs, archived/suspended state or inactive links cannot be selected.
  for(const p of list(profiles)){
    const id=text(p?.id);
    if(!id||archived.has(id)||closed.has(text(p.estado))||closed.has(text(p.workflow_estado)))continue;
    const key=`profile:${id}`;
    if(!unique.has(key))unique.set(key,{key,kind:'profile',id:p.id,type:p.tipo,name:p.nombre_publico,profile:p});
  }
  for(const c of list(clubs)){
    if(!c||c.activo===false)continue;
    const id=c.club_id||c.id,club=c.club||c,slug=club.slug||c.club_slug;
    if(!id||!slug||club.activo===false)continue;
    const roles=[...new Set(list(c.roles).map(text).filter(Boolean))];
    for(const role of roles.length?roles:['']){
      const key=`club:${id}:${role}`;
      if(!unique.has(key))unique.set(key,{key,kind:'club',id,type:'club',role,name:club.nombre||c.club_nombre,slug});
    }
  }
  // Prefer known roles over legacy records without role (which would prompt automatic selection).
  const explicitClubs=new Set([...unique.values()].filter(x=>x.kind==='club'&&x.role).map(x=>text(x.id)));
  return [...unique.values()].filter(x=>x.kind!=='club'||x.role||!explicitClubs.has(text(x.id)));
}
export function automaticWorkspaceTarget(targets,{pendingType='',applications=[],legalRequired=false,supportMode=false}={}){
  if(pendingType||legalRequired||supportMode||applications.some(a=>['submitted','under_review','needs_information'].includes(a.estado)))return null;
  return targets.length===1?targets[0]:null;
}
export function accountEntryDestination(targets,{destination='direct',...guards}={}){
  if(destination==='account')return {kind:'account'};
  if(guards.pendingType||guards.legalRequired||guards.supportMode||guards.applications?.some(a=>['submitted','under_review','needs_information'].includes(a.estado)))return {kind:'account'};
  if(destination==='explore')return {kind:'explore'};
  const target=automaticWorkspaceTarget(targets,guards);
  if(target)return {kind:'workspace',target};
  return {kind:targets.length?'select':'explore'};
}
