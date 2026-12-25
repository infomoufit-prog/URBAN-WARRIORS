import {esc} from '../core/utils.js';
import {clubFinanceAnalysisCopy} from '../i18n/club-finance-analysis-copy.js';
const parseAmount=v=>v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0?null:Number(v);
export function clubFinanceAnalysisRows(raw=[]){
 const seen=new Set(),rows=[];
 for(const r of Array.isArray(raw)?raw:[]){
  const month=String(r?.mes||'').slice(0,7);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||seen.has(month))continue;seen.add(month);
  const generated=parseAmount(r.generado),collected=parseAmount(r.cobrado),pending=parseAmount(r.pendiente);
  rows.push({month,generated,collected,pending,ratio:generated>0&&collected!==null&&Number.isFinite(collected/generated)?collected/generated:null});
 }
 return rows.sort((a,b)=>a.month.localeCompare(b.month)).slice(-12);
}
export function clubFinanceAnalysisHtml(raw,{format,locale,filters={}}={}){
 const L=k=>clubFinanceAnalysisCopy(k),rows=clubFinanceAnalysisRows(raw);
 const cash=v=>v==null?'—':format(v),ratio=v=>v==null?'—':new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1}).format(v);
 return `<section class="fv2-card-panel kx-club-fin-analysis" aria-label="${esc(L('title'))}"><header class="fv2-panel-head"><div><span class="fv2-panel-kicker">KOMBAX · PREMIUM</span><h3>${esc(L('title'))}</h3><p>${esc(L('subtitle'))}</p></div>${rows.length?`<label class="kx-club-fin-order">${esc(L('order'))}<select data-club-analysis-sort><option value="chrono">${esc(L('chrono'))}</option><option value="low">${esc(L('low'))}</option><option value="high">${esc(L('high'))}</option></select></label>`:''}</header>${rows.length?`<div class="kx-club-fin-map">${rows.map(r=>{const [year,month]=r.month.split('-'),active=String(filters.year||'')===year&&String(filters.month||'')===String(Number(month));const date=new Date(r.month+'-01T12:00:00Z');const label=new Intl.DateTimeFormat(locale,{month:'short',year:'numeric',timeZone:'UTC'}).format(date);const pct=r.ratio==null?0:Math.min(100,Math.max(0,r.ratio*100));return `<button type="button" class="kx-club-fin-month ${active?'active':''}" aria-pressed="${active}" data-club-analysis-year="${year}" data-club-analysis-month="${Number(month)}" data-club-analysis-period="${r.month}" data-club-analysis-ratio="${r.ratio??''}" data-club-analysis-pending="${r.pending??''}"><span>${esc(label)}</span><strong aria-label="${esc(L('ratio')+' '+ratio(r.ratio))}">${esc(ratio(r.ratio))}</strong><i aria-hidden="true"><em style="width:${pct.toFixed(2)}%"></em></i><small>${esc(L('generated'))} <b>${esc(cash(r.generated))}</b></small><small>${esc(L('collected'))} <b>${esc(cash(r.collected))}</b></small><small>${esc(L('pending'))} <b>${esc(cash(r.pending))}</b></small></button>`;}).join('')}</div>`:`<p class="muted">${esc(L('noData'))}</p>`}</section>`;
}
export function bindClubFinanceAnalysis(root,chooseMonth){
 const map=root.querySelector('.kx-club-fin-map');if(!map)return;
 map.querySelectorAll('[data-club-analysis-period]').forEach(b=>b.onclick=()=>chooseMonth(b.dataset.clubAnalysisYear,b.dataset.clubAnalysisMonth));
 root.querySelector('[data-club-analysis-sort]')?.addEventListener('change',e=>{
  const order=e.target.value,rows=[...map.children],val=(b,k)=>b.dataset[k]===''?null:Number(b.dataset[k]);
  rows.sort((a,b)=>{if(order==='low'){const x=val(a,'clubAnalysisRatio'),y=val(b,'clubAnalysisRatio');if(x===null||y===null)return x===y?a.dataset.clubAnalysisPeriod.localeCompare(b.dataset.clubAnalysisPeriod):x===null?1:-1;return x-y||a.dataset.clubAnalysisPeriod.localeCompare(b.dataset.clubAnalysisPeriod);}if(order==='high'){const x=val(a,'clubAnalysisPending'),y=val(b,'clubAnalysisPending');if(x===null||y===null)return x===y?a.dataset.clubAnalysisPeriod.localeCompare(b.dataset.clubAnalysisPeriod):x===null?1:-1;return y-x||a.dataset.clubAnalysisPeriod.localeCompare(b.dataset.clubAnalysisPeriod);}return a.dataset.clubAnalysisPeriod.localeCompare(b.dataset.clubAnalysisPeriod);});
  rows.forEach(b=>map.append(b));
 });
}
