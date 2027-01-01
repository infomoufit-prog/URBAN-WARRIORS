// Existing event publication and participant consent are independent. Never infer
// a new public decision from a metadata edit or a previously uploaded image.
export const eventParticipantPublicScope=event=>event?.visibilidad==='publico'&&(!event.visibility_mode||event.visibility_mode==='public');
export const participantVisibilityChange=(event,values,{editing=false}={})=>{
 const authorized=eventParticipantPublicScope(event)&&values.publish_participant===true;
 return editing?(authorized?{visible_publico:true}:{}):{visible_publico:authorized};
};
export function fightVisibilityChange(event,values,participants,{editing=false}={}){
 if(editing)return {};
 const eligible=id=>participants.some(p=>String(p.id)===String(id)&&p.estado_inscripcion==='aceptada'&&p.visible_publico===true);
 return {visible_publico:eventParticipantPublicScope(event)&&values.publish_fight===true&&String(values.participante_a_id)!==String(values.participante_b_id)&&eligible(values.participante_a_id)&&eligible(values.participante_b_id)};
}
export const participantPhotoAllowed=({event,participant,values,editing=false,publicVerified=false,isSelf=false})=>{
 const visible=editing?(participant?.visible_publico===true||values.publish_participant===true):values.publish_participant===true;
 return eventParticipantPublicScope(event)&&publicVerified===true&&visible&&values.authorized_photo===true&&(!values.foto_file||(!isSelf&&event.can_manage===true));
};
export function participantPublicPhotoUrl(value){
 if(!value)return null;try{const u=new URL(String(value));if(u.protocol!=='https:'||u.username||u.password||/\/(?:storage\/v1\/(?:object|render\/image)\/(?:sign|authenticated)|(?:kx-club-event-covers|kombax-events-media)\/)/i.test(u.pathname)||Array.from(u.searchParams.keys()).some(k=>/^(token|access_token|authorization|signature|x-amz-signature|x-goog-signature)$/i.test(k)))return null;return u.href;}catch{return null;}
}
const definite=new Set(['EVENT_PARTICIPATION_DENIED','EVENT_COMPETITOR_PROFILE_INVALID','EVENT_COMPETITOR_SELF_ONLY','EVENT_EXTERNAL_PARTICIPANT_ACTOR_INVALID','EVENT_PARTICIPANT_NAME_REQUIRED','EVENT_PARTICIPANT_CLUB_INVALID','EVENT_WORKSPACE_MANAGEMENT_FORBIDDEN','EVENT_PARTICIPANT_NOT_FOUND']);
export const definiteParticipantRejection=error=>error?.code==='P0001'&&definite.has(String(error.message||'').trim());
export const newParticipantPhotoPath=(path,actor,event)=>typeof path==='string'&&typeof actor==='string'&&typeof event==='string'&&path.startsWith(`${actor}/events/${event}/fighters/`)&&/^[0-9]+-[0-9a-zA-Z-]+[.](jpg|png|webp)$/.test(path.slice(`${actor}/events/${event}/fighters/`.length));
export async function saveParticipantPhoto({valid,actor,event,upload,write,remove}){
 if(!valid())throw Error('KX_CONTEXT_CHANGED');let asset=null;
 try{if(upload){asset=await upload();if(!valid())throw Error('KX_CONTEXT_CHANGED');if(!newParticipantPhotoPath(asset?.path,actor,event))throw Error('KX_EVENT_PARTICIPANT_ASSET_INVALID');}
 return await write(asset?.url||null);
 }catch(error){if(asset&&valid()&&newParticipantPhotoPath(asset.path,actor,event)&&definiteParticipantRejection(error)){try{await remove(asset.path)}catch{/* Protected cleanup can be deferred; never delete existing/shared resources. */}}throw error;}
}
