// Presentation actions only; canonical navigation and the existing forms recheck permissions.
export const CLUB_QUICK_ACTIONS=Object.freeze([
  Object.freeze({id:'new-student',route:'members',roles:['direccion','coordinacion','secretaria'],button:'new-member',glyph:'userPlus',copy:'newStudent'}),
  Object.freeze({id:'take-attendance',route:'attendance',roles:['direccion','coordinacion','secretaria','monitor'],glyph:'clipboard',copy:'takeAttendance'}),
  Object.freeze({id:'create-charge',route:'finance',roles:['direccion','secretaria','economia'],glyph:'wallet',copy:'createCharge'}),
  Object.freeze({id:'validate-payments',route:'finance',roles:['direccion','coordinacion','secretaria','economia'],glyph:'checkCircle',copy:'validatePayments'}),
  Object.freeze({id:'new-communication',route:'communications',roles:['direccion','coordinacion','secretaria','comunicacion'],button:'new-comm',glyph:'megaphone',copy:'newCommunication'})
]);
export function clubQuickActions(session,allowedRoutes=[]){
  if(!session?.club_id||session.support_mode||session.platform_legal_required||session.birth_date_required||session.scope==='platform-admin'||session.scope==='owner-support'||(session.active_club_role&&session.active_club_role!==session.rol))return [];
  const allowed=new Set(allowedRoutes);
  return CLUB_QUICK_ACTIONS.filter(a=>a.roles.includes(session.rol)&&allowed.has(a.route));
}
export function clubQuickRoutes(session,allowedRoutes=[]){return clubQuickActions(session,allowedRoutes).map(a=>a.id);}
export const canUseClubChargeShortcut=session=>Boolean(session?.club_id&&!session.support_mode&&['direccion','secretaria','economia'].includes(session.rol));
export const canonicalKombaxRoute=id=>['discovery','sport-directory'].includes(id)?'discover':id;

// No financial operation or communication is executed here. Only existing UI entry points are opened.
export async function openClubQuickAction(actionId,{getSession,getRoutes,getContext,getRoute,navigate,document,events}){
  const actor=getSession(),key=getContext(actor);
  const available=()=>clubQuickActions(getSession(),getRoutes());
  const action=available().find(a=>a.id===actionId);if(!action)return false;
  let changed=false;const onChange=()=>{changed=true;};events.addEventListener('change',onChange);
  const live=()=>!changed&&getSession()===actor&&getContext(getSession())===key&&getRoute()===action.route&&available().some(a=>a.id===actionId);
  try{
    await navigate(action.route);if(!live())return false;
    if(action.button){const button=document.getElementById(action.button);if(!button||button.disabled||!live())return false;button.click();return true;}
    if(actionId==='create-charge'){
      const register=document.getElementById('finance-register');
      if(!register||!register.querySelector('#new-charge,#finance-register-oneoff'))return false;
      register.open=true;register.querySelector('summary')?.focus();register.scrollIntoView({block:'nearest'});return true;
    }
    if(actionId==='validate-payments'){
      const pending=document.getElementById('pending')||document.getElementById('fv2-tab-payments');
      if(!pending||pending.disabled||!live())return false;pending.click();return true;
    }
    return true;
  }finally{events.removeEventListener('change',onChange);}
}
