import {SPORT_CARD_GUIDE} from '../modules/sport-card-guide-model.js';
// The three models are presentation-only. Never join these with real RPC rows.
import {TEACHING_CARD_COPY as copies} from '../i18n/r339-release-copy.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function teachingSportCard(index){
 const row=SPORT_CARD_GUIDE[index];if(!row||row.example!==true||row.id||row.athlete_id||row.social_id)return null;
 const disciplines=[['Muay Thai','Kickboxing'],['MMA','Kickboxing'],['Muay Thai']][index];
 const mode=index===1?'professional':'amateur';
 // Static fictional models use the same presentation as real public DTOs, never the RPC or a real slug.
 return {teaching:true,public_name:row.name,portrait:row.portrait.replace(/^\.\//,'/'),training_country:'ES',categories:disciplines.map(d=>({discipline:d,mode})),full_card:{disciplines,fights:row.fights,wins:row.wins,losses:row.losses,draws:row.draws,licenses:row.licenses,history_visible:false}};
}
export function publicTeachingModelsMarkup(locale='es'){
 const c=copies[String(locale).split('-')[0]]||copies.en;
 const cards=SPORT_CARD_GUIDE.filter((row,i)=>row.example===true&&row.portrait==='./assets/brand/sport-card-guide/modelo-'+(i+1)+'.png'&&!row.id&&!row.athlete_id&&!row.social_id);
 return '<header class="d-teaching-head"><p class="d-kicker">'+esc(c[0])+'</p><h2 id="public-sport-models-title">'+esc(c[1])+'</h2><p>'+esc(c[2])+'</p></header><div class="d-teaching-grid">'+cards.map((row,i)=>{
  const level=c[i===1?13:12],tone=i===1?'professional':'amateur';
  const record=row.fights==null?'<p>'+esc(c[9])+'</p>':'<dl class="d-teaching-record">'+['fights','wins','losses','draws'].map((key,j)=>'<div><dt>'+esc(c[5+j])+'</dt><dd>'+esc(row[key])+'</dd></div>').join('')+'</dl>';
  return '<article class="d-teaching-card" data-model-tone="'+tone+'"><div class="d-teaching-photo"><img src="'+esc(row.portrait.replace(/^\.\//,'/'))+'" alt="" width="142" height="206" loading="lazy"><span>'+esc(c[3])+'</span></div><div class="d-teaching-body"><p class="d-kicker">'+esc(level)+'</p><h3>'+esc(row.name)+'</h3>'+record+'<button type="button" class="d-quick" data-teaching-card="'+i+'">'+esc(c[4])+'</button></div></article>';
 }).join('')+'</div>';
}
if(typeof document!=='undefined'){
 const host=document.getElementById('public-sport-models');
 if(host){let previous='';const render=()=>{const locale=document.documentElement.lang||'es';if(locale===previous)return;previous=locale;host.innerHTML=publicTeachingModelsMarkup(locale);host.hidden=false;};host.addEventListener('click',event=>{const b=event.target.closest('button[data-teaching-card]');if(!b)return;const row=teachingSportCard(Number(b.dataset.teachingCard));if(row)host.dispatchEvent(new CustomEvent('kx-teaching-card',{bubbles:true,detail:row}));});render();new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});}
}
