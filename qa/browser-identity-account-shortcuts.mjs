const {chromium}=await import(process.env.KX_QA_PLAYWRIGHT||'playwright');
import fs from 'node:fs/promises';
const repo=new URL('../',import.meta.url).pathname;
const source=await fs.readFile(repo+'/web/js/modules/gateway.js','utf8');
const code=source.slice(source.indexOf('function revealAccountSection('),source.indexOf('function mountWorkspaceSearch('));
const css=await fs.readFile(repo+'/web/css/kombax-brand-heroes.css','utf8');
const browser=await chromium.launch({executablePath:process.env.KX_QA_CHROME,headless:true,args:['--no-sandbox']});
for(const width of [390,768,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  const header='<header class="kx-hub-header"><h1>Mis espacios</h1><div data-account-section="settings"><button id="settings">aviso</button></div></header>';
  const items=['services','clubs','organizations','profiles','verification'].map(x=>`<section data-account-section="${x}"><button id="${x}">${x}</button></section>`).join('');
  await page.setContent(`<style>body{background:#111;color:white}.gateway-directory{width:100%;max-width:950px;margin:auto}.btn{background:transparent;padding:10px;display:inline-flex;box-sizing:border-box}${css}</style><main data-kombax-view="profile-hub"><div class="gateway-directory">${header}<div class="kx-space-overview">Overview<div class="kx-space-quick"><button data-kx-space-discover>Descubrir</button><button data-kx-space-manage>Gestionar</button></div></div><div class="kx-workspace-filters">Filters</div><div class="kx-hub-actions"><button id="kx-new-profile">Ampliar</button><button id="kx-sport-id">Sport ID</button><button id="kx-open-plans">Planes</button><button id="kx-account-privacy">Privacidad</button><button id="kx-open-social">Social</button></div><div id="kx-fed-account-invitations"><button id="invite">inv</button></div>${items}</div></main>`);
  const result=await page.evaluate(code=>{
    let clicks=0;document.querySelector('#services').onclick=()=>clicks++;
    document.querySelector('#invite').onclick=()=>clicks++;
    const accountCenterCopy=x=>x,esc=x=>x,icon=()=>'<svg width="16" height="16"><rect width="8" height="8"/></svg>',state={session:{nombre:'QA'}};
    eval(code+'; organizeAccountSections(); window.reveal=revealAccountSection');
    const panels=[...document.querySelectorAll('.kx-account-panel')];
    const initiallyOpen=panels.filter(p=>p.open).length;
    window.reveal('services',{focus:true});document.querySelector('#services').click();
    window.reveal('clubs',{focus:true});document.querySelector('#invite').click();
    const known=['services','clubs','organizations','profiles','verification','settings','kx-new-profile','kx-sport-id','kx-open-plans','kx-account-privacy','kx-open-social','invite'];
    return {clicks,panels:panels.length,initiallyOpen,open:panels.filter(p=>p.open).map(p=>p.dataset.accountPanel),focus:document.activeElement.dataset.accountSection,retained:known.every(id=>document.getElementById(id)),overflow:document.documentElement.scrollWidth-innerWidth,duplicateTitles:document.querySelectorAll('.kx-hub-header h1').length};
  },code);
  if(result.clicks!==2||result.panels!==5||result.initiallyOpen!==0||result.focus!=='clubs'||result.open.join()!=='identities'||!result.retained||result.overflow>1||result.duplicateTitles!==0)throw Error(JSON.stringify(result));
  console.log('PASS',width,result);
  await page.close();
}
await browser.close();
