import assert from 'node:assert/strict';
globalThis.window={UW_CONFIG:{}};globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
const M=await import('../web/js/core/club-card-model.js');
const {clubCardKeys,clubCardLocales,clubCardCopy}=await import('../web/js/i18n/club-card-copy.js');
let count=0;const check=x=>{assert.ok(x);count++;};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),socio=id(2),person=id(3),token='f'.repeat(64),template={club_id:club,revision:0,style:'diagonal',primary_color:'#e92d4e',secondary_color:'#d9af66',rules:'Normas internas'};
const card={card_id:id(4),revision:1,state:'active',name:'DEMO alumno',club_name:'DEMO club',discipline:'Kickboxing',group:'Competición',grade:'Nivel 3',expires_on:'2099-12-31',print_copy:true,portrait_persistent:false,logo_url:'/assets/urban-warriors-logo.png',branding_version:1,template};
const scoped={club_id:club,socio_id:socio,revision:1,state:'active',card};
check(M.clubCardSnapshot(scoped,{club,socio})?.card?.name==='DEMO alumno');
for(const altered of [{club_id:id(99)},{socio_id:id(99)},{revision:2},{card:{...card,portrait_persistent:true}},{card:{...card,print_copy:1}},{card:{...card,template:{...template,club_id:id(99)}}},{card:{...card,template:{...template,primary_color:'url(https://evil)'}}},{card:{...card,template:{...template,rules:'<script>'}}},{card:{...card,expires_on:'no'}}])check(M.clubCardSnapshot({...scoped,...altered},{club,socio})===null);
check(M.clubCardIssueResult({club_id:club,socio_id:socio,card,token,replayed:false},club,socio,0)?.token===token);
for(const altered of [{replayed:true},{token:'bogus'},{card:{...card,print_copy:false}},{card:{...card,revision:2}},{club_id:id(99)}])check(M.clubCardIssueResult({club_id:club,socio_id:socio,card,token,replayed:false,...altered},club,socio,0)===null);
check(M.clubCardIssueResult({club_id:club,socio_id:socio,card,token:null,replayed:true},club,socio,0)?.token===null);
check(M.clubCardPrintable(scoped,token));
check(!M.clubCardPrintable(scoped,''));
check(!M.clubCardPrintable({...scoped,card:{...card,print_copy:false}},token));
check(M.clubCardPrintCheck({club_id:club,socio_id:socio,revision:1,valid:true},club,socio,1));
check(!M.clubCardPrintCheck({club_id:club,socio_id:id(99),revision:1,valid:true},club,socio,1));
check(!M.clubCardPrintCheck({club_id:club,socio_id:socio,revision:2,valid:true},club,socio,1));
const consent={club_id:club,socio_id:socio,state:'approved',version:2,can_consent:true,can_manage:false,print_copy:true,expires_on:'2099-01-01',policy_version:'v1',policy_text:'Exact policy',portrait_persistent:false,enrollments:[{id:id(6),discipline:'MMA',group:'A',grade:null}]};
check(M.clubCardConsent(consent,club,socio)?.enrollments.length===1);
for(const changed of [{club_id:id(8)},{socio_id:id(8)},{portrait_persistent:true},{can_manage:'true'},{policy_text:''},{enrollments:[{id:'x',discipline:'MMA'}]}])check(M.clubCardConsent({...consent,...changed},club,socio)===null);
const list={club_id:club,items:[{socio_id:socio,name:'DEMO',state:'missing',revision:0,consent_state:'approved',can_issue:true}],total:1};
check(M.clubCardList(list,club,30)?.items.length===1);
check(!M.clubCardList({...list,club_id:id(8)},club,30));
check(!M.clubCardList({...list,items:[...list.items,...list.items]},club,30));
check(M.clubCardManager({id:person,club_id:club,rol:'direccion'}));
check(M.clubCardManager({id:person,club_id:club,rol:'coordinacion',active_club_role:'coordinacion'}));
for(const r of ['alumno','familia','secretaria','economia','monitor','comunicacion'])check(!M.clubCardManager({id:person,club_id:club,rol:r}));
check(!M.clubCardManager({id:person,club_id:club,rol:'direccion',support_mode:true}));
check(!M.clubCardManager({id:person,club_id:club,rol:'direccion',active_club_role:'alumno'}));
check(M.clubCardPortal({id:person,club_id:club,rol:'familia'}));
check(M.clubCardPortal({id:person,club_id:club,rol:'alumno'}));
check(!M.clubCardPortal({id:person,club_id:club,rol:'direccion'}));
check(M.clubCardOwner({id:person,scope:'platform-admin',platform_admin:true,platform_level:'owner'}));
check(!M.clubCardOwner({id:person,scope:'platform-admin',platform_admin:true,platform_level:'moderator'}));
check(!M.clubCardOwner({id:person,scope:'kombax',platform_admin:true,platform_level:'owner'}));
check(!M.clubCardTemplate({...template,rules:'a'.repeat(161)},{club}));
check(!M.clubCardTemplate({...template,rules:'bad\nline'},{club}));
check(M.clubCardLogo('/assets/urban-warriors-logo.png','https://kombax.es','https://p.supabase.co')==='https://kombax.es/assets/urban-warriors-logo.png');
check(M.clubCardLogo('https://p.supabase.co/storage/v1/object/public/club-public-media/'+club+'/public-club-logo/demo.jpg','https://kombax.es','https://p.supabase.co',club).includes('public'));
check(!M.clubCardLogo('https://p.supabase.co/storage/v1/object/public/club-public-media/'+id(99)+'/public-club-logo/demo.jpg','https://kombax.es','https://p.supabase.co',club));
for(const src of ['https://evil.test/image','javascript:alert(1)','https://p.supabase.co/storage/v1/object/sign/x?token=private','/assets/x?token=a','/assets/../profile','data:image/png;base64,aa'])check(!M.clubCardLogo(src,'https://kombax.es','https://p.supabase.co'));
for(const [locale,values] of Object.entries(clubCardLocales)){check(values.length===clubCardKeys.length);for(const key of clubCardKeys)check(Boolean(clubCardCopy(key,locale)));}
console.log('PASS',count,'private club card scope, model, one-time token, consent, template, denied roles and 8 languages');
const P=await import('../web/js/core/club-card-portrait.js');
const png=new Uint8Array(33);png.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);let d=new DataView(png.buffer);d.setUint32(16,360);d.setUint32(20,460);
check(P.clubPortraitDimensions(png,'image/png')?.height===460);
check(P.clubPortraitDimensions(png,'image/jpeg')===null);
d.setUint32(16,90000);check(P.clubPortraitDimensions(png,'image/png')===null);
d.setUint32(16,360);png[0]=0;check(P.clubPortraitDimensions(png,'image/png')===null);
const jpeg=new Uint8Array(32);jpeg.set([255,216,255,192,0,11,8,1,204,1,104,1,1,17,0,255,217]);check(P.clubPortraitDimensions(jpeg,'image/jpeg')?.width===360);
jpeg[5]=250;check(P.clubPortraitDimensions(jpeg,'image/jpeg')===null);
const webp=new Uint8Array(30);webp.set([...Buffer.from('RIFF'),22,0,0,0,...Buffer.from('WEBPVP8X'),10,0,0,0,0,0,0,0,103,1,0,203,1,0]);check(P.clubPortraitDimensions(webp,'image/webp')?.width===360);webp[20]=2;check(P.clubPortraitDimensions(webp,'image/webp')===null);
check(P.clubPortraitData('data:image/jpeg;base64,abc='));
check(!P.clubPortraitData('data:image/png;base64,abc='));
check(!P.clubPortraitData('https://evil.invalid/photo'));
check(M.clubCardSnapshot({...scoped,card:{...card,portrait_local_allowed:true}},{club,socio})?.card.portrait_local_allowed===true);
check(!M.clubCardSnapshot({...scoped,card:{...card,portrait_local_allowed:true,print_copy:false}},{club,socio}));
check(!M.clubCardConsent({...consent,portrait_local_allowed:true},club,socio));
check(M.clubCardConsent({...consent,portrait_local_allowed:true,portrait_policy_version:M.clubCardPortraitPolicy,portrait_policy_text:'Photo policy'},club,socio)?.portrait_local_allowed===true);
check(!M.clubCardPrintCheck({club_id:club,socio_id:socio,revision:1,valid:true,portrait_local_allowed:false},club,socio,1,{portrait:true}));
check(M.clubCardPrintCheck({club_id:club,socio_id:socio,revision:1,valid:true,portrait_local_allowed:true},club,socio,1,{portrait:true}));
console.log('PASS',count,'total incl. local portrait bounds, magic bytes, explicit scope and revalidation');

// Both selected colors influence both background faces, for every input pair (incl. extremes).
const presets=M.clubCardPalettes;
check(presets.length===13&&presets.filter(x=>!x.mono).length===11&&presets.filter(x=>x.mono).length===2&&new Set(presets.map(x=>x.id)).size===13);
check(!M.clubCardPalette('url(https://evil)','#fff000'));
const paletteColors=['#000000','#ffffff','#ff0000','#00ff00','#0000ff','#ffff00','#00ffff','#ff00ff','#808080','#010101','#fefefe',...presets.flatMap(p=>[p.primary,p.secondary])];
const keys=['bgPrimary','bgSecondary','deep','panel','bandPrimary','bandSecondary'];
for(const p of paletteColors)for(const s of paletteColors){const a=M.clubCardPalette(p,s);check(a.primary===p&&a.secondary===s);for(const k of keys)check(M.clubCardColor(a[k]));if(a.theme==='dark'){for(const k of keys)check(M.clubCardContrast(a.muted,a[k])>=4.5);}else{check(a.bgPrimary===p&&a.bgSecondary===s);check(M.clubCardContrast(a.ink,a.panel)>=4.5);check(M.clubCardContrast(a.muted,a.panel)>=4.5);}}
const white=M.clubCardPalette('#ffffff','#ffffff'),black=M.clubCardPalette('#000000','#000000'),blueWhite=M.clubCardPalette('#1d4ed8','#ffffff'),mixWhiteBlack=M.clubCardPalette('#ffffff','#000000');
for(const k of keys){check(white[k]==='#ffffff');check(black[k]==='#000000');}
check(white.theme==='light'&&white.mono==='white'&&black.theme==='dark'&&black.mono==='black');check(blueWhite.bgPrimary==='#1d4ed8'&&blueWhite.bgSecondary==='#ffffff');check(mixWhiteBlack.bgPrimary==='#ffffff'&&mixWhiteBlack.bgSecondary==='#000000');
const palettePairs=presets.map(p=>{const a=M.clubCardPalette(p.primary,p.secondary);return a.bgPrimary+'-'+a.bgSecondary;});check(new Set(palettePairs).size===13);
console.log('PASS',count,'total incl. pairwise extreme HEX card background contrast and thirteen distinct presets with real white/black');

// The new entrance is singular, discoverable and fails closed if either flag
// is missing. Even the explanatory panel is restricted to the manager context.
window.addEventListener=()=>{};
window.UW_CONFIG.supabase={};
window.UW_CONFIG.release={backendCapabilities:{}};
const entry=await import('../web/js/ui/club-card-entry.js');
const manager={id:person,club_id:club,rol:'direccion'};
let entryChecks=0;
for(const issuance of [false,true])for(const withdrawals of [false,true]){
 window.UW_CONFIG.release.backendCapabilities={privateClubCards:issuance,privateClubCardWithdrawals:withdrawals};
 for(const session of [manager,{...manager,rol:'coordinacion',active_club_role:'coordinacion'}]){
  const markup=entry.clubCardManagerEntryHtml(session),ready=issuance&&withdrawals;
  check(entry.clubCardManagerEntryAvailable(session)===ready);
  check(markup.includes(clubCardCopy('title')));
  check((markup.match(/id="club-private-card"/g)||[]).length===Number(ready));
  check(markup.includes(clubCardCopy('activationHelp'))===!ready);entryChecks+=4;
 }
 for(const session of [null,{...manager,rol:'alumno'},{...manager,rol:'familia'},{...manager,rol:'monitor'},{...manager,rol:'secretaria'},{...manager,rol:'economia'},{...manager,rol:'comunicacion'},{...manager,support_mode:true},{...manager,scope:'platform-admin'},{...manager,scope:'owner-support'},{...manager,scope:'kombax'},{...manager,active_club_role:'alumno'},{...manager,club_id:null}]){
  check(entry.clubCardManagerEntryHtml(session)==='');check(!entry.clubCardManagerEntryAvailable(session));entryChecks+=2;
 }
}
for(const locale of Object.keys(clubCardLocales)){check(Boolean(clubCardCopy('activationPending',locale)));check(Boolean(clubCardCopy('activationHelp',locale)));entryChecks+=2;}
console.log('PASS',entryChecks,'private club-card entry role, release, context and withdrawal gates in eight languages');
assert.ok(Object.values(clubCardLocales).every(row=>row.every(label=>!label.includes('UUID'))),'technical UUID never appears in club-card UI copy');
