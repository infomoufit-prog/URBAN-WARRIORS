import {KOMBAX_BRAND} from './core/platform.js';
import { featureIcon, icon, kombaxProductIcon } from './ui/icons.js';
import {getLocale,t} from './i18n/index.js';
import {esc} from './core/utils.js';
import {kombaxAboutCopy} from './i18n/kombax-about-copy.js';

const PROFILE_STORIES=()=>[
  {id:'club',icon:'club',key:'club'},
  {id:'federacion',icon:'federation',key:'federation'},
  {id:'competidor',icon:'fighter',key:'fighter'},
  {id:'profesional',icon:'professional',key:'professional'},
  {id:'marca',icon:'brand',key:'brand'},
  {id:'media',icon:'brand',key:'media'},
  {id:'espectador',icon:'spectator',key:'spectator'}
].map(item=>({...item,label:t(`marketing.profiles.${item.key}.label`),title:t(`marketing.profiles.${item.key}.title`),description:t(`marketing.profiles.${item.key}.description`),example:t(`marketing.profiles.${item.key}.example`)}));

const overviewCopy=()=>kombaxAboutCopy(getLocale());
const brandMark=(className,size)=>`<img class="${className}" src="${esc(KOMBAX_BRAND.symbolWhite)}" width="${size}" height="${size}" alt="">`;
const productMarks={search:'discover',calendar:'kombax-events',shoppingBag:'showcase',network:'social',sparkles:'assist'};
const ACTION_STORIES=()=>overviewCopy().cards;

const profileCard=profile=>`<article class="kx-explainer-profile" data-kx-profile="${profile.id}">
  <div class="kx-explainer-profile-icon" aria-hidden="true">${featureIcon(profile.icon,{size:46})}</div>
  <div><span>${profile.label}</span><h4>${profile.title}</h4><p>${profile.description}</p><small>${profile.example}</small></div>
</article>`;

const glyphs={search:'finder',users:'club',wallet:'payments',calendar:'arena',shoppingBag:'market',network:'socialNetwork',medal:'federation',sparkles:'guidance'};
const actionCard=([mark,title,description])=>`<article class="kx-explainer-action" data-kx-action="${mark}">
  <div class="kx-explainer-action-icon" aria-hidden="true">${productMarks[mark]?kombaxProductIcon(productMarks[mark],{size:40}):featureIcon(glyphs[mark],{size:40})}</div>
  <h4>${esc(title)}</h4><p>${esc(description)}</p>
</article>`;

const teaser=()=>`<section class="kx-discovery" data-kx-product-overview aria-labelledby="kx-discovery-title">
  <div class="kx-discovery-glow" aria-hidden="true"></div>
  <div class="kx-discovery-copy">
    <span class="kx-discovery-kicker">${brandMark('kx-overview-brand-symbol',23)}<span>${esc(KOMBAX_BRAND.name)} · ${esc(KOMBAX_BRAND.tagline)}</span></span>
    <h2 id="kx-discovery-title">${esc(overviewCopy().title)}</h2>
    <p>${esc(overviewCopy().intro)}</p>
    <button class="kx-discovery-cta" type="button" data-kx-explainer-open>
      <span><b>${t('marketing.overview.cta')}</b><small>${t('marketing.overview.ctaHint')}</small></span>
      ${icon('arrowUpRight',{size:21})}
    </button>
  </div>
  <div class="kx-discovery-signals" aria-label="${t('marketing.overview.areasAria')}">
    <div><strong>7</strong><span>${t('marketing.overview.identities')}</span></div>
    <div><strong>${ACTION_STORIES().length}</strong><span>${t('marketing.overview.areasConnected')}</span></div>
    <div class="kx-discovery-areas"><span>${t('marketing.overview.managementLabel')}</span><span>SOCIAL</span><span>SHOWCASE</span><span>EVENTS</span><span>${esc(overviewCopy().cards[0][1].toUpperCase())}</span></div>
  </div>
</section>`;

const explainer=()=>`<dialog class="kx-explainer-dialog" data-kx-explainer aria-labelledby="kx-explainer-title" aria-describedby="kx-explainer-lead">
  <div class="kx-explainer-shell">
    <header class="kx-explainer-topbar">
      <div class="kx-explainer-brand"><span>${brandMark('kx-overview-brand-symbol',26)}</span><div><strong>${esc(KOMBAX_BRAND.name)}</strong><small>${t('marketing.overview.ecosystem')}</small></div></div>
      <button class="kx-explainer-close" type="button" data-kx-explainer-close aria-label="${t('marketing.overview.closeAria')}">${icon('close',{size:20})}</button>
    </header>
    <div class="kx-explainer-scroll">
      <section class="kx-explainer-hero">
        <div class="kx-explainer-hero-orbit" aria-hidden="true"><i></i><i></i><i></i></div>
        <span>${t('marketing.overview.in60')}</span>
        <h2 id="kx-explainer-title">${t('marketing.overview.hero')}</h2>
        <p id="kx-explainer-lead">${t('marketing.overview.heroLead')}</p>
        <div class="kx-explainer-principles"><b>${t('marketing.overview.specialized')}</b><i></i><b>${t('marketing.overview.openEcosystem')}</b></div>
      </section>

      <div class="kx-explainer-accordion">
        <details class="kx-explainer-section" open>
          <summary><span><small>01</small><strong>${t('marketing.overview.whatIs')}</strong></span><i aria-hidden="true">${icon('plus',{size:19})}</i></summary>
          <div class="kx-explainer-section-body kx-explainer-definition">
            <div><p>${esc(overviewCopy().intro)}</p><p>${t('marketing.overview.definition2')}</p></div>
            <aside><span>${t('marketing.overview.simpleIdea')}</span><strong>${t('marketing.overview.simpleIdeaBody')}</strong></aside>
          </div>
        </details>

        <details class="kx-explainer-section">
          <summary><span><small>02</small><strong>${t('marketing.overview.findPlace')}</strong></span><i aria-hidden="true">${icon('plus',{size:19})}</i></summary>
          <div class="kx-explainer-section-body"><div class="kx-explainer-profile-grid">${PROFILE_STORIES().map(profileCard).join('')}</div></div>
        </details>

        <details class="kx-explainer-section">
          <summary><span><small>03</small><strong>${t('marketing.overview.whatCanDo')}</strong></span><i aria-hidden="true">${icon('plus',{size:19})}</i></summary>
          <div class="kx-explainer-section-body">
            <div class="kx-ecosystem-intro">
              <span>${t('marketing.overview.uniqueEcosystem')}</span>
              <h3>${t('marketing.overview.connectedExperiences')}</h3>
              <p>${esc(overviewCopy().note)}</p>
            </div>
            <div class="kx-explainer-action-grid">${ACTION_STORIES().map(actionCard).join('')}</div>
            <div class="kx-ecosystem-flow" aria-label="${t('marketing.overview.ecosystemFlowAria')}">
              <div><span>01</span><strong>${t('marketing.overview.managementLabel')}</strong><small>${t('marketing.overview.manageActivity')}</small></div><i>${icon('chevronRight',{size:17})}</i>
              <div><span>02</span><strong>SOCIAL</strong><small>${t('marketing.overview.buildCommunity')}</small></div><i>${icon('chevronRight',{size:17})}</i>
              <div><span>03</span><strong>SHOWCASE</strong><small>${t('marketing.overview.activateVisibility')}</small></div><i>${icon('chevronRight',{size:17})}</i>
              <div><span>04</span><strong>EVENTS</strong><small>${t('marketing.overview.activityExperience')}</small></div>
            </div>
            <p class="kx-ecosystem-note"><strong>${t('marketing.overview.ecosystemNoteLead')}</strong> ${t('marketing.overview.ecosystemNote')}</p>
            <div class="kx-benefit-intro kx-benefit-inline"><span>${t('marketing.overview.benefitKicker')}</span><h3>${t('marketing.overview.benefitTitle')}</h3><p>${t('marketing.overview.benefitBody')}</p></div>
          </div>
        </details>

      </div>

      <section class="kx-explainer-closing">
        <span>${esc(KOMBAX_BRAND.tagline.toUpperCase())}</span>
        <h3>${t('marketing.overview.closing').replace('\n','<br>')}</h3>
      </section>
    </div>
    <footer class="kx-explainer-footer">
      <button class="kx-explainer-route primary" type="button" data-kx-target="gateway-club"><span>${featureIcon('club',{size:28})}</span><b>${t('marketing.overview.manageClub')}</b>${icon('chevronRight',{size:18})}</button>
      <button class="kx-explainer-route" type="button" data-kx-target="gateway-direct"><span>${featureIcon('identity',{size:28})}</span><b>${t('marketing.overview.manageIdentity')}</b>${icon('chevronRight',{size:18})}</button>
    </footer>
  </div>
</dialog>`;

function closeExplainer(dialog){
  if(dialog?.open&&typeof dialog.close==='function')dialog.close();
  else dialog?.removeAttribute('open');
}

function bindOverview(gateway){
  const dialog=gateway.querySelector('[data-kx-explainer]');
  const openers=[...gateway.querySelectorAll('[data-kx-explainer-open]')];
  let lastOpener=openers[0]||null;
  openers.forEach(opener=>opener.addEventListener('click',()=>{
    lastOpener=opener;opener.focus({preventScroll:true});
    if(typeof dialog?.showModal==='function')dialog.showModal();
    else dialog?.setAttribute('open','');
  }));
  const restoreFocus=()=>{if(lastOpener?.isConnected)lastOpener.focus({preventScroll:true});};
  const dismiss=()=>{closeExplainer(dialog);restoreFocus();};
  dialog?.querySelector('[data-kx-explainer-close]')?.addEventListener('click',dismiss);
  dialog?.addEventListener('click',event=>{if(event.target===dialog)dismiss();});
  dialog?.addEventListener('close',restoreFocus);
  dialog?.querySelectorAll('.kx-explainer-section').forEach(section=>section.addEventListener('toggle',()=>{
    if(!section.open)return;
    dialog.querySelectorAll('.kx-explainer-section').forEach(other=>{if(other!==section)other.open=false;});
  }));
  gateway.querySelectorAll('[data-kx-target]').forEach(button=>button.addEventListener('click',()=>{
    const target=document.getElementById(button.dataset.kxTarget);
    if(!target)return;
    closeExplainer(dialog);
    requestAnimationFrame(()=>target.click());
  }));
  gateway.querySelectorAll('[data-kx-profile]').forEach(card=>{
    card.setAttribute('role','link');
    card.setAttribute('tabindex','0');
    const openProfile=()=>{
      const profile=String(card.dataset.kxProfile||'').trim().toLowerCase();
      if(!profile)return;
      const url=new URL(location.href);
      url.searchParams.set('profile',profile);
      url.searchParams.delete('discover');
      closeExplainer(dialog);
      location.assign(`${url.pathname}${url.search}${url.hash}`);
    };
    card.addEventListener('click',openProfile);
    card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openProfile();}});
  });
}

export function mountPublicProductOverview(gateway){
  if(!gateway||gateway.querySelector('[data-kx-product-overview]'))return;
  const anchor=gateway.querySelector('.gateway-assist-feature')||gateway.querySelector('.gateway-hero');
  if(!anchor)return;
  anchor.insertAdjacentHTML('afterend',teaser()+explainer());
  bindOverview(gateway);
}
