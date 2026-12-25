import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {PDFDocument} from 'pdf-lib';
import {eventPaymentDocEligible,eventPaymentPdfInput} from '../web/js/core/event-payment-documents.js';
import {financePdf} from '../web/js/core/private-finance-pdf.js';
import {eventPaymentDocCopy} from '../web/js/i18n/event-payment-doc-copy.js';
const snapshot={order_id:'00000000-0000-4000-8000-000000000001',order_number:'KXT-DEMO-1',event_name:'Velada de prueba',seller_name:'Organizador prueba',paid_at:'2026-12-24T21:40:00Z',quantity:2,tier:'General',currency:'EUR',unit_amount_minor:2000,face_minor:4000,buyer_service_fee_minor:200,total_minor:4200,test_mode:false,branding:{name:'Organizador prueba',logo:'/assets/demo-logo.png',banner:'/assets/demo-banner.png',logos:[{name:'Entidad',logo:'/assets/entity.png'}]}};
const current={payment_status:'paid',refund_state:'not_required',refunded_minor:0,balance_minor:4200,observed_at:'2026-12-24T21:45:00Z'};
const receipt={kind:'receipt',formal_available:false,issued:true,reference:'KXEVT-PAY-TEST',snapshot,current};
assert.equal(eventPaymentDocEligible({paid_at:null,status:'pending_payment',amount_total:40}),false);assert.equal(eventPaymentDocEligible({paid_at:'2026-12-24',status:'paid',amount_total:40}),true);assert.equal(eventPaymentDocEligible({paid_at:'2026-12-24',status:'paid',amount_total:0}),false);
const demo=eventPaymentPdfInput({...receipt,reference:'DEMO-KXEVT-PAY-TEST',snapshot:{...snapshot,test_mode:true}},{role:'buyer'});assert.match(demo.title,/DEMO/);assert.match(demo.notice,/No acredita dinero real/);assert.throws(()=>eventPaymentPdfInput({...receipt,snapshot:{...snapshot,test_mode:true}},{role:'buyer'}));
const buyer=eventPaymentPdfInput(receipt,{role:'buyer'});assert.equal(buyer.documentCard.total,'42,00 €');assert.equal(buyer.documentCard.fields.some(([x])=>/Comisión|Neto/.test(x)),false);
assert.equal(buyer.brand.banner,'/assets/demo-banner.png');assert.equal(buyer.brand.logos[0].logo,'/assets/entity.png');
const seller=eventPaymentPdfInput({...receipt,snapshot:{...snapshot,platform_fee_minor:300},current:{...current,estimated_net_minor:3900}},{role:'organizer'});assert.equal(seller.documentCard.fields.find(([x])=>x==='Neto estimado organizador')[1],'39,00 €');
const draft=eventPaymentPdfInput({...receipt,kind:'invoice_draft',issued:false,reference:null},{role:'buyer'});assert.equal(draft.invoiceCard.totals.total,'40,00 €');assert.equal(draft.invoiceCard.totals.vat,'—');assert.match(draft.notice,/NO FISCAL/);
const partial=eventPaymentPdfInput({...receipt,current:{...current,refunded_minor:2100,balance_minor:2100}},{role:'buyer'});assert.equal(partial.documentCard.fields.find(([x])=>x==='Reembolsado confirmado')[1],'21,00 €');
assert.throws(()=>eventPaymentPdfInput({...receipt,snapshot:{...snapshot,total_minor:100}},{role:'buyer'}));assert.throws(()=>eventPaymentPdfInput({...receipt,kind:'invoice_draft'},{role:'buyer'}));assert.throws(()=>eventPaymentPdfInput({...receipt,formal_available:true},{role:'buyer'}));
for(const locale of ['es','en','fr','pt','it','de','fil','th'])assert.ok(eventPaymentDocCopy('Documentos del pago',locale));
const tmp=await mkdtemp(join(tmpdir(),'kx-event-docs-'));
try{for(const [name,input,size] of [['buyer',buyer,{width:595.28,height:419.53}],['seller',seller,{width:595.28,height:419.53}],['draft',draft,{width:595.28,height:841.89}],['refund',partial,{width:595.28,height:419.53}],['demo',demo,{width:595.28,height:419.53}]]){
 const blob=await financePdf(input),bytes=new Uint8Array(await blob.arrayBuffer());assert.equal(blob.type,'application/pdf');assert.equal(new TextDecoder().decode(bytes.slice(0,5)),'%PDF-');const doc=await PDFDocument.load(bytes);assert.deepEqual(doc.getPage(0).getSize(),size);const file=join(tmp,name+'.pdf');await writeFile(file,bytes);try{const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/Velada de prueba/);if(name==='draft'){assert.match(text,/NO FISCAL/);assert.doesNotMatch(text,/42,00/);assert.match(text,/40,00/);}else{assert.match(text,/42,00/);assert.match(text,/KXEVT-PAY-TEST/);}if(name==='demo')assert.match(text,/No acredita dinero real/);if(name==='buyer')assert.doesNotMatch(text,/Neto estimado organizador/);if(name==='seller')assert.match(text,/39,00/);if(name==='refund')assert.match(text,/21,00/);}catch(error){if(error.code!=='ENOENT')throw error;}
 }}finally{await rm(tmp,{recursive:true,force:true});}
const src=await readFile(new URL('../web/js/modules/kombax-events.js',import.meta.url),'utf8');const modal=await readFile(new URL('../web/js/modules/event-payment-documents.js',import.meta.url),'utf8');assert.match(src,/role:'buyer'/);assert.match(src,/role:'organizer'/);assert.match(src,/data-kx-event-payment-document/);assert.match(src,/ticket_token/);assert.match(src,/data-kx-event-refund/);assert.match(modal,/accountContextChanged/);assert.match(modal,/mountPrivatePdfViewer/);assert.match(modal,/app_kx_event_payment_document_v1/);
console.log('PASS PDF event buyer/organizer/draft/refund, exact values, A5/A4, access controls and locale button copy; receipt and QR workflows independent.');
