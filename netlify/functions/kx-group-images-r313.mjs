import {stagedImageEndpoint} from '../../server/group-images-r313/supabase-node-adapter.mjs';
const deny=()=>new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
export default async function handler(request){
 // The build alone never enables the service or enrolls any club.
 if(process.env.KX_GROUP_IMAGES_R313_ENABLED!=='true')return deny();
 try{return await stagedImageEndpoint({enabled:true,base:process.env.KX_GROUP_IMAGES_SUPABASE_URL,anonKey:process.env.KX_GROUP_IMAGES_PUBLISHABLE_KEY,serviceKey:process.env.KX_GROUP_IMAGES_SERVICE_ROLE_KEY})(request);}catch{return deny();}
}
