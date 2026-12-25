export const federationRenewalMax=100;
export const isoRenewalDate=d=>new Date(d).toISOString().slice(0,10);
export const renewalToday=()=>isoRenewalDate(Date.now());
export function suggestedRenewalFrom(rows=[],now=renewalToday()){
 let result=now;for(const row of rows){const expires=String(row?.expires_at||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(expires))continue;const value=new Date(`${expires}T00:00:00Z`).getTime();if(!Number.isFinite(value))continue;const next=isoRenewalDate(value+86400000);if(next>result)result=next;}return result;
}
export function validRenewalInput({season,valid_from,expires_at,source_ids}={},now=renewalToday()){
 if(!Array.isArray(source_ids)||!source_ids.length||source_ids.length>federationRenewalMax||new Set(source_ids).size!==source_ids.length)return false;
 const normalized=String(season||'').trim();if(normalized.length<2||normalized.length>40)return false;
 const values=[valid_from,expires_at];if(values.some(x=>!/^\d{4}-\d{2}-\d{2}$/.test(String(x))||!Number.isFinite(new Date(`${x}T00:00:00Z`).getTime())||isoRenewalDate(`${x}T00:00:00Z`)!==x))return false;
 return valid_from>=now&&expires_at>=valid_from&&(new Date(`${expires_at}T00:00:00Z`)-new Date(`${valid_from}T00:00:00Z`))/86400000<=730&&(new Date(`${valid_from}T00:00:00Z`)-new Date(`${now}T00:00:00Z`))/86400000<=730;
}
