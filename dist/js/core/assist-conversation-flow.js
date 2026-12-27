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
