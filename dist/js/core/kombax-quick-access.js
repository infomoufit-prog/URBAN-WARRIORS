// Presentation only: canonical app navigation independently rechecks allowed routes.
const CLUB_SHORTCUTS=Object.freeze({
  direccion:['enrollments','groups','sessions','create-charge'],
  coordinacion:['enrollments','groups','sessions','finance'],
  secretaria:['enrollments','groups','documents','create-charge'],
  monitor:['groups','sessions','progress'],
  economia:['material','events','community','create-charge'],
  comunicacion:['events','community']
});
export function clubQuickRoutes(session,allowedRoutes=[]){
  if(!session?.club_id||session.support_mode)return [];
  const allowed=new Set(allowedRoutes);
  const routes=Object.hasOwn(CLUB_SHORTCUTS,session.rol)?CLUB_SHORTCUTS[session.rol]:[];
  return routes.filter(id=>allowed.has(id==='create-charge'?'finance':id));
}
export const canUseClubChargeShortcut=session=>Boolean(session?.club_id&&!session.support_mode&&['direccion','secretaria','economia'].includes(session.rol));
export const canonicalKombaxRoute=id=>['discovery','sport-directory'].includes(id)?'discover':id;
