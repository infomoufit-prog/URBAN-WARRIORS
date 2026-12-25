import {qrMatrix} from '../modules/kombax-event-visuals.js';
import {artworkImage,containImage,pdfLayoutText} from './private-finance-pdf.js';
import {eventAdmissionCopy as copy} from '../i18n/event-admission-copy.js';
import {getLocale} from '../i18n/index.js';
import {localeTag} from '../i18n/formatters.js';
const {draw,split,width,clean,color}=pdfLayoutText;
const accents={cyan:color(.22,.72,.90),gold:color(.85,.61,.23),red:color(.93,.27,.39),violet:color(.65,.45,.93)};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const eventAdmissionQr=ticket=>ticket?.status==='active'&&UUID.test(String(ticket.ticket_token||''))?'KXEVT:'+ticket.ticket_token:'';
export const eventAdmissionPdfEligible=(order,ticket)=>Boolean(order?.order_id)&&order.payment_verified===true&&!order.event_cancelled&&['paid','payment_confirmed','partially_refunded'].includes(order.status)&&['active','used'].includes(ticket?.status)&&Boolean(ticket.id)&&(
 order.test_mode===true||(order.test_mode===false&&(ticket.status==='used'||(order.access_allowed===true&&Boolean(eventAdmissionQr(ticket)))))
);
export async function eventAdmissionPdf(order,ticket,{preview=false,logoBytes=null,posterBytes=null,bannerBytes=null,partnerLogoBytes=[],locale=localeTag(getLocale())}={}){
 const L=k=>copy(k,locale);if(!preview&&!eventAdmissionPdfEligible(order,ticket))throw Error(L('unavailable'));
 const {PDFDocument,StandardFonts}=await import('../../assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs');
 const pdf=await PDFDocument.create();pdf.setTitle('KOMBAX · EVENTS · '+(preview?L('demo'):L('digitalTicket')));pdf.setProducer('KOMBAX');
 const normal=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const demo=preview||order.test_mode===true,w=595.28,h=320,left=394,page=pdf.addPage([w,h]),dark=color(.045,.065,.095),panel=color(.075,.105,.15),white=color(1,1,1),muted=color(.74,.80,.85),ink=color(.07,.10,.15),accent=accents[order.ticket_tier_color||order.ticket_accent]||accents.cyan;
 const lineText=async(s,x,y,max,size=12,font=normal,col=white,lines=1)=>{const a=split(font,s,size,max,font===bold).slice(0,lines);for(const [i,t] of a.entries())await draw(pdf,page,font,t,x,y-i*(size+3),size,col,font===bold);return y-a.length*(size+3);};
 page.drawRectangle({x:0,y:0,width:w,height:h,color:dark});page.drawRectangle({x:left,y:0,width:w-left,height:h,color:white});page.drawRectangle({x:0,y:h-6,width:w,height:6,color:accent});
 const logos=(Array.isArray(order.ticket_logos)?order.ticket_logos:[]).filter(x=>x?.logo_url).slice(0,6);
 const logo=await artworkImage(pdf,logos[0]?.logo_url||'/assets/kombax-symbol.png',logoBytes,200),partners=[];
 for(const [i,v] of logos.slice(1).entries()){const art=await artworkImage(pdf,v.logo_url,partnerLogoBytes[i],200);if(art)partners.push(art);}
 const banner=order.ticket_use_event_banner!==false?await artworkImage(pdf,order.banner_url,bannerBytes,800):null;
 const poster=order.ticket_use_event_banner!==false?await artworkImage(pdf,order.poster_url,posterBytes,800):null;
 page.drawRectangle({x:15,y:217,width:left-30,height:90,color:panel});containImage(page,banner||poster,19,221,left-38,82);
 [logo,...partners].filter(Boolean).slice(0,3).forEach((im,i)=>{page.drawRectangle({x:18+i*39,y:172,width:35,height:35,color:white});containImage(page,im,20+i*39,174,31,31)});
 await lineText('KOMBAX EVENTS',18+39*Math.min(3,[logo,...partners].filter(Boolean).length),193,245,10,bold,accent);
 await lineText(order.organizer_name||order.seller_name||L('organizer'),18+39*Math.min(3,[logo,...partners].filter(Boolean).length),180,240,8,normal,muted,2);
 let y=151;y=await lineText(order.event_name||'KOMBAX',18,y,left-36,20,bold,white,2);
 const dt=order.event_date?new Date(order.event_date):null;let date=L('pending');if(dt&&Number.isFinite(dt.getTime())){try{date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:order.event_timezone||'Europe/Madrid'}).format(dt)}catch{date=dt.toISOString()}}
 y=await lineText(date,18,y-5,left-36,11,bold,accent);y=await lineText([order.venue,order.municipio].filter(Boolean).join(' · ')||L('consult'),18,y-1,left-36,10,normal,muted);
 const category=order.ticket_tier_name||L('category');page.drawRectangle({x:18,y:30,width:145,height:23,color:panel,borderColor:accent,borderWidth:.8});await lineText(category,26,38,132,9,bold,accent);await lineText(order.ticket_tier_entry_point||order.ticket_access_point||L('consult'),174,38,200,9,bold,white);
 await lineText(order.ticket_doors_open_text?L('doors')+' · '+order.ticket_doors_open_text:demo?L('demo'):ticket.status==='used'?L('used'):'',18,12,left-36,8,bold,accent);
 await lineText(L('accessControl'),left+13,287,w-left-26,12,bold,ink);
 const canQr=!demo&&ticket.status==='active'&&Boolean(eventAdmissionQr(ticket));const size=145,qrX=left+(w-left-size)/2,qrY=110;
 page.drawRectangle({x:qrX,y:qrY,width:size,height:size,color:white,borderColor:color(.70,.76,.82),borderWidth:.8});
 if(canQr){const m=qrMatrix(eventAdmissionQr(ticket)),g=4,s=size/(m.length+g*2);for(let r=0;r<m.length;r++)for(let c=0;c<m.length;c++)if(m[r][c])page.drawRectangle({x:qrX+(c+g)*s,y:qrY+(m.length+g-r-1)*s,width:s+.005,height:s+.005,color:ink});}
 else{page.drawRectangle({x:qrX+8,y:qrY+8,width:size-16,height:size-16,color:color(.94,.95,.97)});await lineText(demo?L('qrDemo'):L('used'),qrX+13,qrY+82,size-26,9,bold,ink,2);await lineText(L('noValidCode'),qrX+13,qrY+45,size-26,8,normal,ink,2);}
 await lineText(demo?L('demoNoAccess'):canQr?L('singleUse'):L('historical'),left+13,90,w-left-26,10,bold,ink,2);
 await lineText(L('ticket'),left+13,63,70,8,bold,ink);await lineText(demo?'DEMO-001':ticket.ticket_code||'#'+ticket.ticket_index,left+75,63,w-left-88,9,bold,ink);
 await lineText(L('order'),left+13,43,70,8,bold,ink);await lineText(demo?'DEMO':order.order_number||'',left+75,43,w-left-88,9,bold,ink);
 await lineText(L('notReceipt'),left+13,15,w-left-26,8,normal,ink,2);
 const instructions=[order.ticket_tier_instructions,order.ticket_instructions,order.legal_notice,[order.organizer_contact_email,order.organizer_contact_phone].filter(Boolean).join(' · ')].filter(Boolean);
 if(instructions.length||poster){let p=pdf.addPage([595.28,419.53]),yy=337;const header=async()=>{p.drawRectangle({x:0,y:369,width:595.28,height:50.53,color:dark});await draw(pdf,p,bold,'KOMBAX · '+L('purchaseInfo'),25,388,14,white,true);};await header();let lx=25,limit=545;if(poster){containImage(p,poster,25,35,180,302);lx=222;limit=350;}for(const block of instructions){for(const ln of split(normal,block,10,limit,false)){if(yy<28){p=pdf.addPage([595.28,419.53]);await header();yy=337;lx=25;limit=545;}await draw(pdf,p,normal,ln,lx,yy,10,ink);yy-=14;}yy-=10;}}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
