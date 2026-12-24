// Display-only projection of an authorized workspace response. Never a source of entitlement.
export function activationChecklist(profile,caps=[],modules=[]){
  if(!['marca','federacion','competidor'].includes(profile?.tipo))return [];
  const c=caps instanceof Set?caps:new Set(caps);
  const m=new Set(modules);
  const rows=[{label:4,done:profile.estado==='activo',route:'resources'},{label:5,done:profile.estado==='activo'&&profile.verificacion_estado==='verificado',route:'resources'},{label:6,done:profile.estado==='activo'&&Boolean(profile.social_profile_id),route:'public_profile'}];
  if(profile.tipo==='federacion'||profile.tipo==='marca')rows.push({label:7,done:profile.estado==='activo'&&c.has('profile.archive.owner_manage'),route:'profile_archive'});
  if(profile.tipo==='marca')rows.push({label:8,done:profile.estado==='activo'&&c.has('showcase.publish'),route:'seller_center'});
  if(profile.tipo==='competidor')rows.push({label:9,done:profile.estado==='activo'&&m.has('sport_card'),route:'sport_card'});
  return rows;
}
