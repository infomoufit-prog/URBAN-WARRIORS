// Memory of reviewed, static guide topic IDs only. Never persist transcripts,
// drafts, authorizations, documents or AI results. Clear on account change.
import {genericGuideQuestion} from '../i18n/assist-guide-privacy-copy.js';
export {guideAiConsentCopy} from '../i18n/assist-guide-privacy-copy.js';
import {helpAudienceAllowed,usageHelpContextKey} from './usage-help-knowledge.js';
export function createAssistGuideMemory({limit=12}={}){
 let actor='',topics=new Map();
 function key(context){
  const next=String(context?.userId||'');
  if(next!==actor){actor=next;topics.clear();}
  return next&&context?.tenantRef&&['club','profile'].includes(context.kind)&&!context.initial?usageHelpContextKey(context):'';
 }
 function recall(context,guides=[],access=context){
  const id=topics.get(key(context));const topic=guides.find(g=>g.id===id);
  return topic&&helpAudienceAllowed(topic,access)?topic:null;
 }
 return {
  sync:context=>key(context),
  remember(context,topic,guides=[],access=context){
   const scope=key(context),reviewed=guides.find(g=>g===topic);
   if(!scope||!reviewed||!helpAudienceAllowed(reviewed,access))return;
   topics.delete(scope);topics.set(scope,reviewed.id);
   while(topics.size>limit)topics.delete(topics.keys().next().value);
  },
  recall,
  forget(context){topics.delete(key(context));},
  clear(){actor='';topics.clear();}
 };
}
// AI questions in the navigation guide are constructed exclusively from a
// reviewed catalog topic, not from user content or local tool/attachment data.
export function guideAiQuestion(topic,guides=[],context={},intent='conversation',locale='es'){
 const reviewed=guides.find(g=>g===topic);
 if(!reviewed||!helpAudienceAllowed(reviewed,context)||!context.userId)return '';
 return genericGuideQuestion(reviewed.title,intent,locale);
}
