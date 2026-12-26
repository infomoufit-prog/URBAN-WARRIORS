import {state} from '../core/state.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {sportIdUuid} from '../core/sport-id-model.js';
// Compatibility entry point: use the same informed, single-action editor.
// No secondary confirmation box or silently recorded opt-in.
export async function openPublicDirectoryConsent(profileId){
 const viewer=state.session,space=readWorkspaceLocation();
 if(!sportIdUuid(profileId)||!viewer?.id||viewer.support_mode)return;
 const {openSportEditor}=await import('../modules/sport-directory.js');
 if(state.session===viewer&&readWorkspaceLocation()===space&&!viewer.support_mode)await openSportEditor({id:profileId},{openPublish:true});
}
