// Display capability only: RPC checks exact actor, actual membership and permissions.
export function resolveClubFeedScope(session,profile){
 const club=session?.club_id, role=String(session?.active_club_role||session?.rol||'');
 if(!session?.id||session.support_mode||!club||!profile?.id||!profile.club_id||profile.network_enabled!==true||
   !['club','miembro'].includes(profile.sujeto_tipo)||String(club)!==String(profile.club_id)||
   (profile.sujeto_tipo==='club'&&['alumno','socio','miembro','familia','tutor'].includes(role)))return null;
 return {clubId:profile.club_id,socialId:profile.id};
}
export function resolveSocialFeedScope(session,profile,onlyClub=false){
 const club=resolveClubFeedScope(session,profile);
 if(onlyClub)return club;
 if(club)return {...club,onlyClub:false};
 // A global/managed identity never inherits its account's club affiliation.
 const type=profile?.sujeto_tipo;
 const directId=session?.id&&!session.support_mode&&!session.club_id&&profile?.network_enabled===true&&type==='perfil_directo'?profile.id:null;
 return {clubId:null,socialId:directId||null,onlyClub:false};
}

// Do not accept new restricted publication while the only safe reader is disabled.
// Never fall back to a public audience or broaden the audience chosen by the author.
export function socialAudienceWritable(audience,exactFeedEnabled){
 return audience==='publica'||exactFeedEnabled===true;
}
