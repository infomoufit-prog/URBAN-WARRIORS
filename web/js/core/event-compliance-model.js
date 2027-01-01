const trimmed=(value,max)=>{const s=String(value??'').trim();if(s.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(s))throw Error('INVALID_FIELDS');return s;};
const declaration=(value)=>{
 if(!['no','pending','provided'].includes(value))throw Error('INVALID_DECLARATION');
 return {required:value!=='no',status:value==='no'?'not_required':value};
};
export function compliancePayload(v){
 const permits=declaration(v.permits),insurance=declaration(v.insurance);
 if(v.attest!==true||typeof v.venue_confirmed!=='boolean'||typeof v.capacity_confirmed!=='boolean')throw Error('EXPLICIT_CONFIRMATION');
 return {cancellation_policy:trimmed(v.cancellation_policy,5000),refund_policy:trimmed(v.refund_policy,5000),age_restrictions:trimmed(v.age_restrictions,2000),access_rules:trimmed(v.access_rules,5000),venue_confirmed:v.venue_confirmed,capacity_confirmed:v.capacity_confirmed,permits_required:permits.required,permits_status:permits.status,insurance_required:insurance.required,insurance_status:insurance.status};
}
export function complianceMissing(profile){
 if(!profile)return ['missing'];
 const issues=[];
 if(String(profile.cancellation_policy||'').trim().length<8)issues.push('cancellation');
 if(String(profile.refund_policy||'').trim().length<8)issues.push('refund');
 if(profile.venue_confirmed!==true)issues.push('venue');
 if(profile.capacity_confirmed!==true)issues.push('confirm_capacity');
 if(profile.permits_required===true&&!['provided','verified'].includes(profile.permits_status))issues.push('permits');
 if(profile.insurance_required===true&&!['provided','verified'].includes(profile.insurance_status))issues.push('insurance');
 if(profile.event_change_status&&profile.event_change_status!=='normal')issues.push('change');
 return issues;
}
export function declarationsFromProfile(p,kind){
 if(!p||typeof p[kind+'_required']!=='boolean')return '';
 if(p[kind+'_required']===false)return 'no';
 return ['provided','verified'].includes(p[kind+'_status'])?'provided':'pending';
}
