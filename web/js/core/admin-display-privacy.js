// Display-only redaction: authorised forms continue to receive the original email.
export function maskContactEmail(value){
 const email=String(value||'').trim();if(!email)return '';
 const at=email.lastIndexOf('@');if(at<1||at===email.length-1)return '•••';
 const local=email.slice(0,at),domain=email.slice(at+1);
 return `${local[0]}•••@${domain}`;
}
