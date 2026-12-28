export async function allowedPushAccounts(db:any,accounts:string[],tipo:string):Promise<string[]>{
 if(!accounts.length)return [];
 const {data,error}=await db.rpc('app_kx_push_filter_internal_v1',{p_accounts:accounts,p_tipo:tipo});
 // Never bypass an opt-out during staged rollout or a failed lookup.
 if(error)throw Error('PUSH_PREFERENCE_CHECK_FAILED')
 if(!Array.isArray(data))throw Error('PUSH_PREFERENCE_INVALID');
 const allowed=new Set(data);return accounts.filter(id=>allowed.has(id));
}
