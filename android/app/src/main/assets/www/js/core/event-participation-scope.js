import {eventOrganizerScope} from './event-creation-model.js';
export function eventParticipationScope(session,workspace){
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required)return null;
 if(session.club_id){const club=eventOrganizerScope(session,workspace);return club?.type==='club'?club:null;}
 if(workspace?.profileId&&['competidor','profesional','federacion','marca'].includes(workspace.type))return {type:workspace.type,id:workspace.profileId};
 return null;
}
