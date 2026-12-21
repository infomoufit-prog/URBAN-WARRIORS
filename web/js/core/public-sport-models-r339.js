import {SPORT_CARD_GUIDE} from '../modules/sport-card-guide-model.js';
// The three models are presentation-only. Never join these with real RPC rows.
import {TEACHING_CARD_COPY as copies} from '../i18n/r339-release-copy.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function publicTeachingModelsMarkup(locale='es'){
 const c=copies[String(locale).split('-')[0]]||copies.en;
 const cards=SPORT_CARD_GUIDE.filter((row,i)=>row.example===true&&row.portrait==='./assets/brand/sport-card-guide/modelo-'+(i+1)+'.png'&&!row.id&&!row.athlete_id&&!row.social_id);
 return '<header class="d-teaching-head"><p class="d-kicker">'+esc(c[0])+'</p><h2 id="public-sport-models-title">'+esc(c[1])+'</h2><p>'+esc(c[2])+'</p></header><div class="d-teaching-grid">'+cards.map((row,i)=>{
  const level=c[i===1?13:12],tone=i===1?'professional':'amateur';
  const record=row.fights==null?'<p>'+esc(c[9])+'</p>':'<dl class="d-teaching-record">'+['fights','wins','losses','draws'].map((key,j)=>'<div><dt>'+esc(c[5+j])+'</dt><dd>'+esc(row[key])+'</dd></div>').join('')+'</dl>';
  const licences=row.licenses.length?'<ul>'+row.licenses.map(l=>'<li>'+esc(l.discipline)+' · '+esc(l.status==='expired'?c[15]:c[16])+'</li>').join('')+'</ul>':'<p>'+esc(c[11])+'</p>';
  return '<article class="d-teaching-card" data-model-tone="'+tone+'"><div class="d-teaching-photo"><img src="'+esc(row.portrait.replace(/^\.\//,'/'))+'" alt="" width="360" height="360" loading="lazy"><span>'+esc(c[3])+'</span></div><div class="d-teaching-body"><p class="d-kicker">'+esc(level)+'</p><h3>'+esc(row.name)+'</h3>'+record+'<details><summary>'+esc(c[4])+'</summary><div class="d-teaching-detail"><h4>'+esc(c[10])+'</h4>'+licences+(i===2?'<p>'+esc(c[14])+'</p>':'')+'<p class="d-teaching-warning">'+esc(c[3])+'</p></div></details></div></article>';
 }).join('')+'</div>';
}
if(typeof document!=='undefined'){
 const host=document.getElementById('public-sport-models');
 if(host){let previous='';const render=()=>{const locale=document.documentElement.lang||'es';if(locale===previous)return;previous=locale;host.innerHTML=publicTeachingModelsMarkup(locale);host.hidden=false;};render();new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});}
}
