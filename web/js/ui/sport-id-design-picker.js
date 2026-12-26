import {clubCardCopy as C} from '../i18n/club-card-copy.js';
import {sportIdDesignCopy as D} from '../i18n/sport-id-design-copy.js';
import {sportIdDesignPresets,sportIdDesign,readSportIdDesign,writeSportIdDesign} from '../core/sport-id-design.js';
import {esc} from '../core/utils.js';
// This is an appearance editor for a copy, never a credential-issuance mutation.
export function mountSportIdDesignPicker(anchor,{scope=null,live=()=>true,onChange=()=>{},persist=false}={}){
 const root=document.createElement('fieldset');root.className='kx-sid-design-picker';root.dataset.sidDesign='';root.innerHTML='<legend>'+esc(D(0))+'</legend><p>'+esc(D(3))+'</p>'+ (persist?'<p>'+esc(D(4))+'</p>':'')+'<button type="button" class="btn btn-ghost" data-sid-official>'+esc(D(1))+'</button><details class="kx-sid-palette-options" data-sid-palettes open><summary>'+esc(D(2))+'</summary><div class="kx-sid-palette-grid">'+sportIdDesignPresets.map(p=>'<button aria-pressed="false" type="button" data-sid-preset="'+p.id+'" class="kx-sid-swatch"><span aria-hidden="true" style="--sid-swatch-a:'+p.primary+';--sid-swatch-b:'+p.secondary+'"></span><strong>'+esc(C(p.label))+'</strong></button>').join('')+'</div></details><div class="kx-sid-color-pair"><label>'+esc(C('primary'))+'<input type="color" data-sid-primary value="#a8e943"></label><label>'+esc(C('secondary'))+'<input type="color" data-sid-secondary value="#101416"></label></div><p>'+esc(D(7))+'</p>';
 anchor.before(root);let key=scope,design=persist?readSportIdDesign(key):null,serial=0;
 const a=root.querySelector('[data-sid-primary]'),b=root.querySelector('[data-sid-secondary]'),official=root.querySelector('[data-sid-official]');
 function sync(){a.value=design?.primary||'#a8e943';b.value=design?.secondary||'#101416';official.setAttribute('aria-pressed',String(!design));root.querySelectorAll('[data-sid-preset]').forEach(x=>{const p=sportIdDesignPresets.find(q=>q.id===x.dataset.sidPreset);x.setAttribute('aria-pressed',String(Boolean(design&&p?.primary===design.primary&&p?.secondary===design.secondary)));});}
 function set(v){if(!live())return;design=sportIdDesign(v);serial++;if(persist)writeSportIdDesign(key,design);sync();onChange();}
 official.onclick=()=>set(null);root.querySelectorAll('[data-sid-preset]').forEach(button=>button.onclick=()=>{const p=sportIdDesignPresets.find(q=>q.id===button.dataset.sidPreset);if(p)set(p);});
 a.addEventListener('input',()=>set({primary:a.value,secondary:b.value}));b.addEventListener('input',()=>set({primary:a.value,secondary:b.value}));sync();
 return {root,value:()=>design,serial:()=>serial,setScope(next){key=next;design=persist?readSportIdDesign(key):null;serial++;sync();},disable(value){root.disabled=Boolean(value);}};
}
