// Approved membership is a private relation, not a public identity or a management role.
const arr=v=>Array.isArray(v)?v:[];
const id=v=>String(v??'');
export function activeMembershipRows(value){
 const seen=new Set();return arr(value).filter(m=>{
  if(!m||m.estado!=='activo'||!m.club_id||!m.socio_id||!['alumno','tutor'].includes(m.modo))return false;
  const key=JSON.stringify([m.club_id,m.socio_id,m.modo]);if(seen.has(key))return false;seen.add(key);return true;
 });
}
export function approvedPortalIds(session,links){
 if(!session?.id||!session?.club_id||!['familia','alumno'].includes(session.rol))return [];
 const mode=session.rol==='familia'?'tutor':'alumno';
 return [...new Set(activeMembershipRows(links).filter(m=>id(m.club_id)===id(session.club_id)&&m.modo===mode).map(m=>id(m.socio_id)))];
}
export function scopedPortalMembers(session,approved,records){
 const allowed=new Set(approved.map(id)),seen=new Set();return arr(records).filter(m=>{
  if(!m||!allowed.has(id(m.id))||id(m.club_id)!==id(session.club_id)||m.estado!=='activo'||m.kombax_acceso_estado!=='activo'||(session.rol==='alumno'&&id(m.perfil_id)!==id(session.id))||seen.has(id(m.id)))return false;
  seen.add(id(m.id));return true;
 });
}
export function selectApprovedMember(members,selectedId,{explicit=false}={}){
 const selected=arr(members).find(m=>id(m.id)===id(selectedId));
 return selected||(explicit?null:arr(members)[0]||null);
}
export function isOwnStudent(session,member){return session?.rol==='alumno'&&Boolean(member?.perfil_id)&&id(member.perfil_id)===id(session.id);}
