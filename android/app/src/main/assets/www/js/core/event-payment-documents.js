import {eventPaymentDocCopy} from '../i18n/event-payment-doc-copy.js';
import {financePdfMoney,financePdfDate} from './private-finance-pdf.js';

// Presentation exclusively from an authorized server snapshot; no local payment state or tax guesses.
export function eventPaymentDocEligible(order){return Boolean(order?.paid_at && ['paid','refunded','disputed','cancelled'].includes(order.status) && Number(order.checkout_total??order.amount_total)>0);}
const decimal=(v)=>Number.isInteger(v)&&v>=0?financePdfMoney(v/100):'—';
const statusLabel=v=>({paid:36,refunded:37,disputed:38,cancelled:39,not_required:40,refund_pending:41,refund_processing:42,partially_refunded:43,refund_failed:44,manual_review:45}[v]||46);
export function eventPaymentPdfInput(data,{role,logo='',L=s=>eventPaymentDocCopy(s,'es')}={}){
 const s=data?.snapshot,c=data?.current;
 if(!s||!c||typeof s.test_mode!=='boolean'||data.formal_available!==false||s.currency!=='EUR'||!Number.isInteger(s.total_minor)||!Number.isInteger(s.face_minor)||!Number.isInteger(s.buyer_service_fee_minor)||s.total_minor<=0||s.face_minor<0||s.buyer_service_fee_minor<0||s.total_minor!==s.face_minor+s.buyer_service_fee_minor||!Number.isInteger(c.refunded_minor)||c.refunded_minor<0||c.refunded_minor>s.total_minor||c.balance_minor!==s.total_minor-c.refunded_minor)throw Error('EVENT_DOCUMENT_INVALID');
 const branding=s.branding&&typeof s.branding==='object'?s.branding:{};
 const brand={name:s.seller_name,logo:typeof branding.logo==='string'?branding.logo:'',banner:typeof branding.banner==='string'?branding.banner:'',logos:Array.isArray(branding.logos)?branding.logos.slice(0,6):[]};
 const demo=s.test_mode?'DEMO · '+L(12)+' · ':'';
 const refund=[L(19),L(statusLabel(c.payment_status))+' · '+L(statusLabel(c.refund_state))];
 const fields=[[L(29),s.order_number],[L(21),s.event_name],[L(26),s.seller_name],[L('Fecha de pago'),financePdfDate(s.paid_at)],[L(17),String(s.quantity)+(s.tier?' · '+s.tier:'')],[L(35),decimal(s.face_minor)],[L(22),decimal(s.buyer_service_fee_minor)],refund,[L(30),decimal(c.refunded_minor)],[L(31),decimal(c.balance_minor)],[L(20),financePdfDate(c.observed_at)]];
 if(data.kind==='invoice_draft'){
  if(data.issued||data.reference||data.formal_available!==false)throw Error('EVENT_DRAFT_INVALID');
  // Only the organizer's face amount, never the platform charge, belongs to its draft.
  return {title:(s.test_mode?'DEMO · ':'')+L(3),subtitle:s.order_number,notice:demo+L(13),brand,invoiceCard:{issuer:{title:L(26),values:[s.seller_name,L(23)]},recipient:{title:L(15),values:[L(23)]},details:[[L('Fecha de pago'),financePdfDate(s.paid_at)],[L(29),s.order_number]],lines:[{value:s.event_name+' · '+String(s.quantity)+' '+L(18),base:'—',vat:'—',total:decimal(s.face_minor)}],totals:{base:'—',vat:'—',total:decimal(s.face_minor)},labels:{concept:L('Concepto'),base:L('Base'),vat:L('IVA'),total:L('Total'),notes:L(11)},notes:L(32)}};
 }
 if(data.kind!=='receipt'||(data.issued&&s.test_mode&&!String(data.reference).startsWith('DEMO-'))||(data.issued&&!s.test_mode&&String(data.reference).startsWith('DEMO-'))||(data.issued&&!data.reference)||(!data.issued&&data.reference))throw Error('EVENT_RECEIPT_INVALID');
 if(role==='organizer'){
  if(!Number.isInteger(s.platform_fee_minor)||!Number.isInteger(c.estimated_net_minor)||c.estimated_net_minor<0)throw Error('EVENT_DOCUMENT_INVALID');
  fields.push([L(14),decimal(s.platform_fee_minor)],[L(24),decimal(c.estimated_net_minor)]);
 }
 return {title:(s.test_mode?'DEMO · ':'')+L(1),subtitle:data.issued?data.reference:L(34),notice:demo+(data.issued?L(28):L(33)),brand,documentCard:{total:decimal(s.total_minor),label:L(27),fields,notes:role==='organizer'?L(25):L(16)}};
}
