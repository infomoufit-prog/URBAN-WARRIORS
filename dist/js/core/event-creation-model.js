// Canonical choice. Internal records stay in Mi Club; public Events use existing
// authority and audience controls. A UI choice must never create a second record.
export const clubInternalEventAllowed=session=>!!session?.id&&!!session?.club_id&&!session?.support_mode&&['direccion','coordinacion','secretaria','monitor'].includes(session.rol)&&(!session.active_club_role||session.active_club_role===session.rol);
export const eventOrganizerScope=(session,workspace)=>session?.id&&!session.support_mode?(session.club_id&&['direccion','coordinacion','secretaria','comunicacion'].includes(session.rol)&&(!session.active_club_role||session.active_club_role===session.rol)?{type:'club',id:session.club_id}:!session.club_id&&workspace?.profileId?{type:'perfil_directo',id:workspace.profileId}:null):null;
export function eventAudience(event,internal=false){
 if(internal)return 'internal';
 const mode=event?.visibility_mode;
 if(['club','selected_clubs','federation'].includes(mode))return 'club_network';
 if(mode==='public'||(!mode&&event?.visibilidad==='publico'))return 'public';
 // Existing 'network', 'kombax' and 'invitation' must not be reclassified as
 // club network; the legacy mode remains visible in the existing editor.
 return null;
}
