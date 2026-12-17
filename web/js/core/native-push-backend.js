export async function registerNativePush({ready,writeRpc,mutate},clubId,token){
  // Keep R305's gateway until registration AND logout release have been verified.
  // Never fall back after a permission/network error on the new contract.
  if(ready())return await writeRpc('app_kombax_push_device_register_r306',{p_club_id:clubId,p_token:token})===true;
  await mutate('push.registrar',{club_id:clubId,token,plataforma:'android'});
  return true;
}
