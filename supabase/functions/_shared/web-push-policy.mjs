const DOMAIN=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com']);
export function validPushEndpoint(endpoint){
  if(typeof endpoint!=='string'||endpoint.length>2048||!/^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)\/[A-Za-z0-9_./~:%-]+$/.test(endpoint))return false;
  try{const u=new URL(endpoint);return u.protocol==='https:'&&DOMAIN.has(u.hostname)&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.length>1&&u.href===endpoint}catch{return false}
}
export const pushResult=status=>status===404||status===410?'expired':status>=200&&status<300?'accepted':'failed';
