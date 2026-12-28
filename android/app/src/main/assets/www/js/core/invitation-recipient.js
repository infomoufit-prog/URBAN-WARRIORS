// Personal invitations require a deliverable address. This is not a DNS/existence check.
export function invitationRecipientStatus(value){
 const email=String(value??'').trim().toLowerCase(),at=email.lastIndexOf('@');
 if(at<1||email.length>254||!/^[^\s@]+@[^\s@]+$/.test(email))return 'invalid';
 const domain=email.slice(at+1).replace(/\.$/,'');
 if(['example.com','example.org','example.net','example','invalid','test','localhost'].some(x=>domain===x||domain.endsWith('.'+x)))return 'reserved';
 if(domain==='resend.dev'||domain.endsWith('.resend.dev'))return 'test';
 return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!email.endsWith('.')?'ok':'invalid';
}
export function requireInvitationRecipient(value){
 const status=invitationRecipientStatus(value);
 if(status!=='ok')throw Error(status==='invalid'?'STUDENT_INVITATION_INVALID_EMAIL':'INVITATION_EMAIL_RESERVED');
 return String(value).trim().toLowerCase();
}
export function invitationDeliveryCode(error){
 const words=[error?.error,error?.code,error?.message].filter(Boolean).join(' ').split(/[^a-z0-9_]+/i);
 return ['invite_recipient_reserved','email_recipient_rejected','email_send_failed','delivery_unconfirmed'].find(x=>words.includes(x))||'delivery_unconfirmed';
}

// A legacy record's delivery restriction is not a recorded provider rejection.
// Never alter the stored lifecycle; callers may show the result as an overlay.
export function invitationHistoryRecipient(row,now=Date.now()){
 const status=String(row?.status??row?.estado??''),expiry=Date.parse(row?.expires_at??row?.expira_en??''),kind=invitationRecipientStatus(row?.email);
 const pending=['pending','sent','pendiente'].includes(status),expired=Number.isFinite(expiry)&&expiry<=now,live=pending&&Number.isFinite(expiry)&&!expired;
 const blocked=pending&&!expired&&kind!=='ok';
 return {kind,blocked,live,expired:pending&&expired,canDeliver:live&&kind==='ok',labelKey:blocked?(kind==='invalid'?'historyBlockedInvalid':'historyBlockedReserved'):null};
}
