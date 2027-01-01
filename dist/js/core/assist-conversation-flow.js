// Memory lives only in the active interaction; never persisted or shared with a model.
const normalize=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
const cancel=/^(?:cancelar|cancela|cancel|annuler|annulla|abbrechen|kanselahin|ยกเลิก)$/u;
const skip=/^(?:omitir|saltar|sin dato|skip|omit|passer|saltare|uberspringen|laktawan|ข้าม)$/u;
const secret=/\b(?:password|contrasena|clave privada|api key|cvv|pin)\s*(?:es|:|=)\s*\S+/i;
export const isConversationCancel=value=>cancel.test(normalize(value));
export const isConversationSkip=value=>skip.test(normalize(value));
export function parseConversationField(field,value){
 const raw=String(value??'').trim();
 if(!raw||secret.test(normalize(raw))||raw.length>(field.max||4000)&&!['integer','number','decimal'].includes(field.type))return {ok:false};
 if(isConversationSkip(raw))return field.required?{ok:false}:{ok:true,skip:true};
 if(field.type==='date'){const date=/^\d{4}-\d{2}-\d{2}$/.test(raw)?raw:raw.replace(/^(\d{2})[/. -](\d{2})[/. -](\d{4})$/,'$3-$2-$1');return {ok:/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date,value:date};}
 if(field.type==='time'){const time=raw.replace(/^(\d):/,'0$1');return {ok:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time),value:time};}
 if(['choice','select','entity'].includes(field.type)){const opts=(field.options||[]).map(x=>typeof x==='object'?x:{value:x,label:x});const matches=opts.filter(x=>normalize(x.label)===normalize(raw)||field.type!=='entity'&&normalize(x.value)===normalize(raw));return matches.length===1?{ok:true,value:matches[0].value}:{ok:false};}
 if(field.type==='weekdays'){const values=raw.split(/[\s,;]+/).map(Number);return {ok:values.length>0&&values.length<=7&&values.every(x=>Number.isInteger(x)&&x>=1&&x<=7)&&new Set(values).size===values.length,value:values};}
 if(field.type==='json'){try{const parsed=JSON.parse(raw);return {ok:parsed!==null&&typeof parsed==='object',value:parsed};}catch{return {ok:false};}}
 if(['integer','number','decimal'].includes(field.type)){if(!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(raw))return {ok:false};const n=Number(raw.replace(',','.'));return {ok:Number.isFinite(n)&&(field.type!=='integer'||Number.isInteger(n))&&(field.min==null||n>=field.min)&&(field.max==null||n<=field.max)&&(field.type!=='decimal'||n>0),value:field.type==='decimal'?String(n):n};}
 if(field.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw))return {ok:false};
 if(field.type==='uuid')return {ok:false}; // no guessed IDs from conversational text
 return {ok:field.type==='textarea'||!/[\r\n]/.test(raw),value:raw};
}
export function createConversationFlow(fields,initial={}){
 const safe={};let cursor=0,cancelled=false;
 const list=Array.isArray(fields)?fields.filter(f=>f&&typeof f.key==='string'):[];
 for(const f of list){const v=initial[f.key];if(v==null||typeof v==='object')continue;const result=parseConversationField(f,v);if(result.ok&&!result.skip)safe[f.key]=result.value;}
 const next=()=>{while(cursor<list.length&&Object.hasOwn(safe,list[cursor].key))cursor++;return cancelled?null:list[cursor]||null;};
 return {next,values:()=>({...safe}),submit(value){if(cancelled)return{status:'cancelled'};if(isConversationCancel(value)){cancelled=true;return{status:'cancelled'};}const f=next();if(!f)return{status:'done'};const r=parseConversationField(f,value);if(!r.ok)return{status:'invalid',field:f};if(!r.skip)safe[f.key]=r.value;cursor++;return next()?{status:'next',field:next()}:{status:'done'};},cancel(){cancelled=true;Object.keys(safe).forEach(k=>delete safe[k]);}};
}
// Explicit labelled values only, including labels embedded after the user's
// opening command. No inference of names, permissions, IDs or consent.
export function extractConversationLabels(fields,text){
 const src=String(text||'').slice(0,4000),entries=[];
 const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 for(const f of fields||[]){for(const label of [...new Set([f.label,f.key,...(f.aliases||[])].filter(x=>typeof x==='string'&&x.length>1))])entries.push({key:f.key,label:escape(label)});}
 if(!entries.length)return {};
 const byLabel=new Map(entries.map(x=>[normalize(x.label.replace(/\\(.)/g,'$1')),x.key]));
 const re=new RegExp('(?:^|[\\s,;:])('+entries.sort((a,b)=>b.label.length-a.label.length).map(x=>x.label).join('|')+')\\s*:\\s*','giu');
 const found=[...src.matchAll(re)],safe={},bad=new Set();
 for(let i=0;i<found.length;i++){const m=found[i],key=byLabel.get(normalize(m[1]));if(!key)continue;
  const end=i+1<found.length?found[i+1].index:src.length;
  const value=src.slice(m.index+m[0].length,end).replace(/[\s,;]+$/,'').trim();if(!value)continue;
  if(Object.hasOwn(safe,key)&&safe[key]!==value){delete safe[key];bad.add(key);continue;}if(!bad.has(key))safe[key]=value;
 }
 return safe;
}

// Only explicit labels or a single unambiguous Spanish charge sentence. No IDs.
export function extractFinanceFields(request){
 const value=String(request||'').slice(0,1500),fields=[{key:'concept',label:'concepto'},{key:'buyerHint',label:'destinatario',aliases:['alumno','socio','cliente']},{key:'amount',label:'importe',aliases:['cantidad']},{key:'due',label:'vencimiento'}];
 const raw=extractConversationLabels(fields,value),out={};
 const validText=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v)&&!/^([a-f\d]{8}-){1}[a-f\d-]{27}$/i.test(v);
 if(validText(raw.concept,160))out.concept=raw.concept;
 if(validText(raw.buyerHint,100))out.buyerHint=raw.buyerHint;
 if(/^\d{1,6}(?:[.,]\d{1,2})?\s*(?:€|EUR|euros?)?$/i.test(raw.amount||''))out.amount=raw.amount.replace(/\s*(?:€|EUR|euros?)$/i,'').trim();
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw.due||''))out.due=raw.due;
 const figures=[...value.matchAll(/\b(\d{1,6}(?:[.,]\d{1,2})?)\s*(?:€|euros?\b|EUR\b)/gi)];
 const explicitAmount=/\b(?:importe|cantidad)\s*:/i.test(value),explicitBuyer=/\b(?:destinatario|alumno|socio|cliente|buyerHint)\s*:/i.test(value),explicitConcept=/\b(?:concepto|concept)\s*:/i.test(value);
 const distinct=new Set(figures.map(m=>Number(m[1].replace(',','.'))));if(distinct.size>1)delete out.amount;
 if(!explicitAmount&&!raw.amount&&!out.amount&&figures.length===1)out.amount=figures[0][1].replace(',','.');
 const natural=value.match(/^(?:crea|crear|prepara|registra|genera)\s+(?:un\s+)?(?:cargo|cobro)\s+(?:puntual\s+)?de\s+\d{1,6}(?:[.,]\d{1,2})?\s*(?:€|euros?|EUR)\s+(?:a|para)\s+(?:(?:el\s+)?(?:alumno|socio|cliente)\s+)?([^;\n,]{1,100}?)\s+(?:por|en concepto de)\s+([^;\n]{1,160})$/i);
 if(natural&&!/\b(?:y luego|despu[eé]s|tamb[ié]n|y (?:crea|registra|prepara|env[ií]a))\b/i.test(value)){if(!explicitBuyer&&!out.buyerHint&&validText(natural[1],100))out.buyerHint=natural[1].trim();if(!explicitConcept&&!out.concept&&validText(natural[2],160))out.concept=natural[2].trim();}
 // Safe recipient-first and concept-first phrasing, with a single amount and
 // no chained instructions. The hint is NOT an identity; selection and review
 // still require an exact member from the authorized club.
 if(figures.length===1&&!/\b(?:y luego|despu[eé]s|tamb[ié]n|y (?:crea|registra|prepara|env[ií]a)|no|nunca)\b/i.test(value)){
  const recipientFirst=value.match(/^(?:crea|crear|prepara|registra|genera|programa)\s+(?:un[ao]?\s+)?(?:cargo|cobro|cuota)\s+(?:(?:puntual|mensual|recurrente)\s+)?(?:a|para)\s+(?:(?:el|la)\s+)?(?:(?:alumno|alumna|socio|socia|cliente)\s+)?([^;,\n]{1,100}?)\s+de\s+\d{1,6}(?:[.,]\d{1,2})?\s*(?:€|euros?|EUR)\s+(?:por|en concepto de)\s+([^;,\n]{1,160})$/i);
  const conceptFirst=value.match(/^(?:crea|crear|prepara|registra|genera|programa)\s+(?:un[ao]?\s+)?(?:cargo|cobro|cuota)\s+(?:(?:puntual|mensual|recurrente)\s+)?de\s+\d{1,6}(?:[.,]\d{1,2})?\s*(?:€|euros?|EUR)\s+(?:por|en concepto de)\s+([^;,\n]{1,160}?)\s+(?:a|para)\s+(?:(?:el|la)\s+)?(?:(?:alumno|alumna|socio|socia|cliente)\s+)?([^;,\n]{1,100})$/i);
  const buyer=recipientFirst?.[1]||conceptFirst?.[2],concept=recipientFirst?.[2]||conceptFirst?.[1];
  if(!explicitBuyer&&!out.buyerHint&&validText(buyer,100))out.buyerHint=buyer.trim();
  if(!explicitConcept&&!out.concept&&validText(concept,160))out.concept=concept.trim();
 }
 return out;
}

// A debt correction may suggest a search label and a reason only. Never infer
// a member/fee ID, choose a fee, or prepare/confirm from the text alone.
export function extractFeeVoidFields(request){
 const text=String(request||'').trim();if(!text||text.length>500||/\b(?:no|nunca|y luego|despu[eé]s|tambi[eé]n|y (?:anula|condona|crea|registra|env[ií]a))\b/i.test(text))return {};
 const raw=extractConversationLabels([{key:'buyerHint',label:'destinatario',aliases:['alumno','alumna','socio','socia']},{key:'reason',label:'motivo',aliases:['razón','razon']}],text);
 const labelled=Object.keys(raw).length>0||/\b(?:alumno|alumna|socio|socia|destinatario|motivo|raz[oó]n)\s*:/i.test(text);
 const natural=labelled?null:text.match(/^(?:(?:quiero|necesito)\s+|por favor\s+)?(?:anula\w*|condona\w*)\s+(?:(?:una|la|un|el)\s+)?(?:deuda|cuota|cargo)\s+(?:de|a|para)\s+(?:(?:el|la)\s+)?(?:(?:alumno|alumna|socio|socia)\s+)?([^;,\n]{1,100}?)\s+por\s+([^;\n]{8,500})$/i);
 const out={},hint=raw.buyerHint??natural?.[1],reason=raw.reason??natural?.[2];
 if(typeof hint==='string'&&hint.length<=100&&!/[\u0000-\u001f\u007f]/.test(hint)&&!/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}/i.test(hint))out.buyerHint=hint.trim();
 if(typeof reason==='string'&&reason.length>=8&&reason.length<=500&&!/[\u0000-\u001f\u007f]/.test(reason)&&!secret.test(normalize(reason))&&!/[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}/i.test(reason))out.reason=reason.trim();
 return out;
}

// Simple operations without a chat transaction get an honest route, not a paid-model fallback.
export function nativeGuideOnlyIntent(value){
 const q=normalize(value).replace(/^[¿¡]+|[?!]+$/g,'');
 if(/\b(?:no|nunca|borra|elimina|envia|publica|y luego|despues|tambien)\b/.test(q))return '';
 if(/^(?:crea|crear|prepara|nuevo|nueva)\s+(?:(?:un|una)\s+)?grupo(?:\s+(?:de|para)\s+[^;]{1,100})?$/.test(q))return 'group';
 if(/^(?:crea|crear|prepara|nuevo)\s+(?:un\s+)?evento$/.test(q))return 'event';
 if(/^(?:invita|invitar|enviar invitacion a)\s+(?:un\s+)?(?:alumno|socio)(?:\s+[^;]{1,100})?$/.test(q))return 'invite';
 if(/^(?:invita|invitar|crear invitacion|crea una invitacion)$/.test(q))return 'inviteChoice';
 return '';
}
