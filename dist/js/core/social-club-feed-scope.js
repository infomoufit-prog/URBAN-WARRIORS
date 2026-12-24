// Display capability only: the RPC revalidates the actor and membership independently.
export function resolveClubFeedScope(session,profile){
 const club=session?.club_id;
 if(!session?.id||session.support_mode||!profile?.id||!profile.club_id||profile.network_enabled!==true||
   !['club','miembro'].includes(profile.sujeto_tipo)||
   (club&&String(club)!==String(profile.club_id)))return null;
 return {clubId:profile.club_id,socialId:profile.id};
}
