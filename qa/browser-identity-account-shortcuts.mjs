const {chromium}=await import(process.env.KX_QA_PLAYWRIGHT||'playwright');
import fs from 'node:fs/promises';
const repo=new URL('../',import.meta.url).pathname;
const source=await fs.readFile(repo+'/web/js/modules/gateway.js','utf8');
const code=source.slice(source.indexOf('function organizeAccountSections(){'),source.indexOf('function mountWorkspaceSearch('));
const css=await fs.readFile(repo+'/web/css/kombax-brand-heroes.css','utf8');
const browser=await chromium.launch({executablePath:process.env.KX_QA_CHROME,headless:true,args:['--no-sandbox']});
for(const width of [390,768,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const header='<header class="kx-hub-header"><div data-account-section="settings"><button id="settings">aviso</button></div></header>';
  const items=['services','clubs','organizations','profiles','verification'].map(x=>`<section data-account-section="${x}"><button id="${x}">${x}</button></section>`).join('');
  await page.setContent(`<style>body{background:#111;color:white}.gateway-directory{width:100%;max-width:950px;margin:auto}.btn{background:transparent;padding:10px;display:inline-flex;box-sizing:border-box}${css}</style><main data-kombax-view="profile-hub"><div class="gateway-directory">${header}<div class="kx-space-overview">Overview</div><div class="kx-workspace-filters">Filters</div><div id="kx-fed-account-invitations"><button id="invite">inv</button></div>${items}</div></main>`);
  const result=await page.evaluate(code=>{
    let clicks=0;document.querySelector('#services').onclick=()=>clicks++;
    document.querySelector('#invite').onclick=()=>clicks++;
    const accountSpacesTitle=()=>"Mis espacios",t=x=>x,esc=x=>x,icon=()=>'<svg width="16" height="16"><rect width="8" height="8"/></svg>';
    eval(code+'; organizeAccountSections()');
    document.querySelector('#services').click();document.querySelector('#invite').click();
    const order=[...document.querySelector('.gateway-directory').children].map(el=>el.dataset.accountSection||el.id||el.className);
    const nav=document.querySelector('.kx-account-section-shortcuts');
    nav.querySelector('[data-kx-account-jump="verification"]').click();
    return {order,clicks,shortcuts:nav.children.length,focus:document.activeElement.dataset.accountSection,overflow:nav.scrollWidth-nav.clientWidth};
  },code);
  if(result.clicks!==2||result.shortcuts!==6||result.focus!=='verification'||result.overflow>1||result.order.indexOf('profiles')>result.order.indexOf('verification')||result.order.indexOf('verification')>result.order.indexOf('services'))throw Error(JSON.stringify(result));
  console.log('PASS',width,result);
  await page.close();
}
await browser.close();
