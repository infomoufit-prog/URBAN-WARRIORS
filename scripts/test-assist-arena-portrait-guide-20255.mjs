import assert from 'node:assert/strict';
import {arenaPortraitGuide,arenaPortraitGuideIntent,arenaPortraitGuideAnswer} from '../web/js/core/assist-arena-portrait-guide.js';
import {arenaPortraitGuideLocales,arenaPortraitGuideKeys} from '../web/js/i18n/assist-arena-portrait-copy.js';
const id=n=>'73000000-0000-4000-8000-'+String(n).padStart(12,'0');const ctx=(role,age=30)=>({session:{id:id(1),club_id:id(2),scope:'club',rol:role,active_club_role:role,birth_date_age:age},tenantRef:'club:'+id(2)});
const q={es:'Cómo autorizo o retiro mi foto en Arena privada',en:'Where do I upload my photo in private Arena',fr:'Où autoriser ma photo dans l’Arena privée',de:'Wo lade ich mein Foto in privater Arena hoch',it:'Dove autorizzo la mia foto nell’Arena privata',pt:'Onde autorizo a minha foto na Arena privada',fil:'Saan ko pahihintulutan ang aking larawan sa pribadong Arena',th:'ฉันจะอนุญาตรูปใน Arena ส่วนตัวอย่างไร'};
const routes=['my-events'],off={ready:()=>false,clubRoutes:routes},on={ready:()=>true,clubRoutes:routes},withdraw={ready:k=>k==='arenaPrivatePortraitWithdrawalsNext',clubRoutes:routes};let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};
eq([...arenaPortraitGuideLocales].sort(),Object.keys(q).sort());eq(arenaPortraitGuideKeys.length,6);
for(const [locale,text] of Object.entries(q)){
 eq(arenaPortraitGuideIntent(text),true);
 eq(arenaPortraitGuide(text,ctx('alumno'),off),'holderOff');eq(arenaPortraitGuide(text,ctx('alumno'),on),'holder');eq(arenaPortraitGuide(text,ctx('alumno'),withdraw),'withdraw');
 for(const role of ['direccion','secretaria']){eq(arenaPortraitGuide(text,ctx(role),off),'staffOff');eq(arenaPortraitGuide(text,ctx(role),on),'staff');}
 for(const role of ['monitor','familia','coordinacion','economia'])eq(arenaPortraitGuide(text,ctx(role),on),'denied');
 eq(arenaPortraitGuide(text,ctx('alumno',17),off),'denied');eq(arenaPortraitGuide(text,ctx('alumno',17),on),'withdraw');eq(arenaPortraitGuide(text,ctx('direccion'),{...on,ready:k=>k==='arenaPrivatePortraitNext'}),'staffOff');eq(arenaPortraitGuide(text,{...ctx('alumno'),tenantRef:'club:'+id(3)},on),'denied');eq(arenaPortraitGuide(text,{...ctx('direccion'),session:{...ctx('direccion').session,support_mode:true}},on),'denied');eq(arenaPortraitGuide(text,{},on),'denied');eq(arenaPortraitGuide(text,ctx('alumno'),{...on,clubRoutes:[]}),'denied');eq(arenaPortraitGuide(text,ctx('alumno'),{...on,fileSelected:true}),null);
 for(const key of arenaPortraitGuideKeys){const answer=arenaPortraitGuideAnswer(key,locale);assert.ok(answer.length>60);if(locale!=='en')assert.notEqual(answer,arenaPortraitGuideAnswer(key,'en'));n++;}
}
for(const text of ['Sube mi foto Arena privada','Cómo publico mi foto pública de Arena','Cómo autorizo mi foto en Arena privada y luego borra el permiso','Cómo analizo mi foto en Arena privada','Dónde subo una foto de perfil'])eq(arenaPortraitGuideIntent(text),false);
console.log('PASS '+n+' free Arena portrait guidance: 8 locales, exact holder/staff scope and gates, no action/attachment misroute, deny foreign/child/guest');
