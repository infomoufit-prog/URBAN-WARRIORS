import {activationChecklist} from '../core/activation-checklist.js';
import {activationChecklistCopy} from '../i18n/activation-checklist-copy.js';
import {esc} from '../core/utils.js';
export function activationChecklistHtml(profile,caps,modules,{demo=false}={}){
 const rows=activationChecklist(profile,caps,modules);
 if(!rows.length)return '';
 const copy=activationChecklistCopy(),next=rows.find(row=>!row.done);
 return `<section class="kx-managed-boundary kx-activation-checklist" aria-label="${esc(copy[0])}"><header><strong>${esc(copy[0])}</strong><span>${rows.filter(row=>row.done).length}/${rows.length}</span></header>${demo?`<strong class="kx-demo-stamp" aria-label="DEMO">${esc(copy[12])}</strong>`:''}<p>${esc(copy[3])}</p><ul>${rows.map(row=>`<li><span><b aria-hidden="true">${row.done?'✓':'○'}</b> ${esc(copy[row.label])}</span><small>${esc(copy[row.done?1:2])}</small></li>`).join('')}</ul>${demo?'':`<button type="button" class="btn btn-ghost btn-sm" data-module="${esc(next?.route||'resources')}">${esc(next?copy[10]:copy[11])}</button>`}</section>`;
}
