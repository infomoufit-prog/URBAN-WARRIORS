import {inferProductFields} from './assist-conversational-attachments.js';
import {extractConversationLabels,isConversationCancel,isConversationSkip} from './assist-conversation-flow.js';
const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase();
const text=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
const choiceMode=value=>{
 const v=norm(value);
 if(/^(?:showcase|display|escaparate|vitrine|vetrina|schaufenster)$/.test(v)||/\b(?:escaparate|display only|vitrine|vetrina|schaufenster)\b/.test(v)&&!/(?:y venta|and sale|et vente)/.test(v)||/^(?:no quiero vender|solo consultas?|sin venta)$/.test(v))return 'showcase';
 if(/^(?:sale|sell|venta|vender|venta directa|vente|venda|vendita|verkauf)$/.test(v)||/^(?:quiero|prefiero|para|me gustaria)\s+(?:la )?(?:venta|vender)(?:lo|la)?(?:\s+directa)?$/.test(v))return 'sale';
 return '';
};
const normalizePrice=value=>{const v=norm(value);if(/^(?:sin precio|no price|sans prix|sem preco|senza prezzo|kein preis)$/.test(v))return 'skip';const m=String(value||'').trim().match(/^(?:(?:precio|price|cuesta|son|importe)\s*[:=]?\s*)?(\d{1,7}(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?)?$/i);return m?m[1].replace(',','.'):value;};
export function productDialogueFields(categories,label){
 const cats=Array.isArray(categories)?categories.filter(c=>c?.id&&typeof c.name==='string'&&c.name.trim()):[];
 return [
  {key:'name',label:label('name'),type:'text',required:true,max:140,aliases:['name']},
  {key:'summary',label:label('summary'),type:'textarea',required:true,max:320},
  {key:'description',label:label('description'),type:'textarea',required:true,max:3000},
  {key:'category',label:label('category'),type:'entity',required:true,options:cats.map(c=>({value:c.id,label:c.name}))},
  {key:'type',label:label('type'),type:'text',required:false,max:80},
  {key:'mode',label:label('mode'),type:'choice',required:true,options:['showcase','sale'].map(k=>({value:k,label:label(k)}))}
 ];
}
export const productPriceField=(mode,label)=>({key:'price',label:label('price'),type:mode==='sale'?'decimal':'number',required:mode==='sale',min:mode==='sale'?0.01:0,max:9999999});
export function normalizeProductAnswer(field,value){
 if(!field||isConversationCancel(value)||isConversationSkip(value))return value;
 if(field.key==='mode')return choiceMode(value)||value;
 if(field.key==='price')return normalizePrice(value);
 if(field.key==='category'){
  const raw=String(value||'').trim().replace(/^(?:la\s+)?(?:categoria|categoría|category)\s*[:=]?\s*/i,'');
  const matches=(field.options||[]).filter(o=>norm(o.label)===norm(raw));return matches.length===1?matches[0].label:raw;
 }
 if(field.key==='type'&&/^(?:sin tipo|no type|sans type|sem tipo|senza tipo)$/.test(norm(value)))return 'skip';
 const aliases={name:/^(?:se llama|llamado|nombre|named|name)\s*[:=]?\s*/i,summary:/^(?:resumen|summary)\s*[:=]?\s*/i,description:/^(?:descripci[oó]n|description)\s*[:=]?\s*/i,type:/^(?:tipo|type)\s*[:=]?\s*/i};
 return aliases[field.key]?String(value||'').trim().replace(aliases[field.key],''):value;
}
export function productDialogueSeed(request,fields,provided={}){
 const inferred=inferProductFields(request),explicit=extractConversationLabels([...fields,productPriceField('showcase',()=> 'price')],request),out={};
 // Attachment fields originate from the exact selected file but still undergo field validation.
 for(const f of [...fields,{key:'price',type:'number'}]){
  const values=[provided?.[f.key],inferred[f.key],explicit[f.key]].filter(v=>v!==undefined&&v!==null&&String(v).trim()!=='');
  if(!values.length)continue;
  if(f.key==='category'){
   const by=(f.options||[]).filter(o=>values.some(v=>norm(o.label)===norm(v)||o.value===v));
   if(by.length===1)out[f.key]=by[0].label;continue;
  }
  const normalized=values.map(v=>normalizeProductAnswer(f,v)).filter(v=>v!==undefined&&v!==null&&String(v).trim()!=='');
  if(!normalized.length||new Set(normalized.map(norm)).size>1)continue;
  out[f.key]=normalized[0];
 }
 // Natural explicit name: never infer a name from unrelated/ambiguous free text.
 if(!out.name){const m=String(request||'').slice(0,1500).match(/\b(?:producto|product)\s+(?:que se llama|llamad[oa]|con nombre|named)\s+([^;,\n]{1,140}?)(?=\s+(?:con\s+precio|precio|cuesta|resumen|descripci[oó]n|categor[ií]a|modalidad)\b|[;,\n]|$)/i);const v=text(m?.[1],140);if(v)out.name=v.replace(/^["“«]|["”»]$/g,'');}
 return out;
}
