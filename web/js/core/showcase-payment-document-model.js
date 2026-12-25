// A read-only document projection. No client-supplied amounts, tax or payment status.
export const showcaseDocumentEligibleStatus=s=>['payment_confirmed','preparing','shipped','delivered','refunded'].includes(s);
export function showcaseDocumentPdfInput(d,{C,locale='es',logo='',imageFor=()=>''}={}){
 if(d?.available!==true||d.formal_available!==false||typeof d.test_mode!=='boolean'||!['receipt','invoice_draft'].includes(d.kind)||!d.order_number||!d.seller_name||!d.payment_confirmed_at||!showcaseDocumentEligibleStatus(d.order_status)||d.currency!=='EUR')throw Error('SHOWCASE_DOCUMENT_INVALID');
 const {original_amount_minor:original,refunded_minor:refunded,net_paid_minor:net}=d;
 if(!Number.isSafeInteger(original)||!Number.isSafeInteger(refunded)||!Number.isSafeInteger(net)||original<1||refunded<0||refunded>original||net!==original-refunded||!Array.isArray(d.lines)||d.lines.length<1||d.lines.length>50)throw Error('SHOWCASE_DOCUMENT_INVALID');
 if(d.lines.some(x=>!String(x.name||'').trim()||!Number.isSafeInteger(x.quantity)||x.quantity<1||!Number.isSafeInteger(x.unit_amount_minor)||x.unit_amount_minor<0||!Number.isSafeInteger(x.total_minor)||x.total_minor!==x.quantity*x.unit_amount_minor)||d.lines.reduce((a,x)=>a+x.total_minor,0)!==original)throw Error('SHOWCASE_DOCUMENT_INVALID');
 const invoice=d.kind==='invoice_draft';if(invoice&&(d.document_number||refunded>0||d.refund_processing)||!invoice&&d.document_number!==`SC-${d.order_number}`)throw Error('SHOWCASE_DOCUMENT_INVALID');
 const money=n=>new Intl.NumberFormat(locale,{style:'currency',currency:d.currency,minimumFractionDigits:2,maximumFractionDigits:2}).format(n/100);
 const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'Europe/Madrid'}).format(new Date(d.payment_confirmed_at));
 const fields=[[C('order'),d.order_number],[C('date'),date],[C('seller'),d.seller_name],[C('buyer'),d.recipient_name],[C('method'),C('stripe')],[C('original'),money(original)],[C('refund'),money(refunded)],[C('net'),money(net)]].filter(([,v])=>Boolean(v));
 const mode=d.test_mode?C('demo')+' · ':'';
 const notice=mode+(invoice?C('draft'):C('notice'));
 const brand={name:d.seller_name,logo};
 const products=d.lines.map(x=>({name:x.name,detail:[x.variant,`${x.quantity} × ${money(x.unit_amount_minor)}`].filter(Boolean).join(' · '),total:money(x.total_minor),image:imageFor(x.image_url)}));
 if(invoice){return {title:C('invoice'),subtitle:d.order_number,notice,brand,invoiceCard:{issuer:{title:C('seller'),values:[d.seller_name]},recipient:{title:C('buyer'),values:[d.recipient_name||'—']},details:[[C('order'),d.order_number],[C('date'),date],[C('method'),C('stripe')]],lines:products.map(x=>({value:`${x.name} · ${x.detail}`,image:x.image,base:'—',vat:'—',total:x.total})),totals:{base:'—',vat:'—',total:money(original)},labels:{concept:C('concept'),base:C('base'),vat:C('vat'),total:C('total'),notes:C('notice')},notes:C('draft')}};}
 return {title:C('receipt'),subtitle:d.document_number,notice,brand,documentCard:{total:money(net),label:C('net'),fields,products,issuerLabel:C('seller'),notes:d.refund_processing?C('processing'):'',notesLabel:C('refund')}};
}
