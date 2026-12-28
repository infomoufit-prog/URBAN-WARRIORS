export const clubCardUuid=value=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value||''));
export const clubCardToken=value=>/^[0-9a-f]{64}$/.test(String(value||''));
export const clubCardRevision=value=>Number.isSafeInteger(value)&&value>=0;
export const clubCardDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
export const clubCardColor=value=>/^#[0-9a-f]{6}$/i.test(String(value||''));
export const clubCardPortraitPolicy='club-card-portrait-local-20209-v1';
export const clubCardStyles=Object.freeze(['classic','diagonal','minimal']);
export const clubCardManager=s=>Boolean(s?.id&&clubCardUuid(s?.club_id)&&!s.support_mode&&['direccion','coordinacion'].includes(s.rol)&&(!s.active_club_role||s.active_club_role===s.rol));
export const clubCardPortal=s=>Boolean(s?.id&&clubCardUuid(s?.club_id)&&!s.support_mode&&['alumno','familia'].includes(s.rol)&&(!s.active_club_role||s.active_club_role===s.rol));
export const clubCardOwner=s=>Boolean(s?.id&&s.platform_admin===true&&s.platform_level==='owner'&&s.scope==='platform-admin'&&!s.support_mode&&!s.club_id);
export const clubCardScoped=(data,club,socio)=>Boolean(data&&data.club_id===club&&(socio===undefined||data.socio_id===socio));
export function clubCardTemplate(data,{club,withScope=true}={}){
 if(!data||(withScope&&data.club_id!==club)||!clubCardRevision(data.revision)||!clubCardStyles.includes(data.style)||!clubCardColor(data.primary_color)||!clubCardColor(data.secondary_color))return null;
 const rules=typeof data.rules==='string'?data.rules:null;
 if(rules===null||rules.length>160||/[<>\x00-\x1f\x7f]/.test(rules))return null;
 return {...(clubCardUuid(data.club_id)?{club_id:data.club_id}:{}),revision:data.revision,style:data.style,primary_color:data.primary_color.toLowerCase(),secondary_color:data.secondary_color.toLowerCase(),rules,...(validCrests(data.crest_urls)&&clubCardRevision(data.crest_revision)?{crest_urls:data.crest_urls,crest_revision:data.crest_revision,logo_url:typeof data.logo_url==='string'&&data.logo_url.length<=1024?data.logo_url:null}:{})};
}
const validCrests=v=>Array.isArray(v)&&v.length<=3&&v.every(x=>typeof x==='string'&&x.length<=1024)&&new Set(v).size===v.length;
export const clubCardCrests=(urls,origin,storageOrigin,club)=>validCrests(urls)?urls.map(u=>{const legacy=clubCardLogo(u,origin,storageOrigin,club);if(legacy)return legacy;try{const url=new URL(u);if(clubCardUuid(club)&&url.origin===storageOrigin&&url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname.startsWith('/storage/v1/object/public/club-public-media/'+club+'/public-club-card-crest/')&&url.pathname.split('/').length===9&&/^[0-9a-f-]{36}\.(?:jpg|png)$/.test(url.pathname.split('/').at(-1)))return url.href;}catch{}return '';}).filter(Boolean):[];
const bounded=(value,max=120)=>typeof value==='string'&&value.length<=max;
export function clubCardSnapshot(value,{club,socio,rev=null}={}){
 if(!clubCardScoped(value,club,socio)||!clubCardRevision(value.revision)||!['active','missing','unavailable','revoked','expired'].includes(value.state))return null;
 if(value.state!=='active')return value.card==null?{club_id:club,socio_id:socio,state:value.state,revision:value.revision,card:null}:null;
 const c=value.card;
 if(!c||!clubCardUuid(c.card_id)||!clubCardRevision(c.revision)||c.revision!==value.revision||(rev!==null&&c.revision!==rev)||c.state!=='active'||!bounded(c.name,200)||!c.name.trim()||!bounded(c.club_name,200)||!c.club_name.trim()||!clubCardDate(c.expires_on)||typeof c.print_copy!=='boolean'||c.portrait_persistent!==false||c.portrait_local_allowed!==undefined&&typeof c.portrait_local_allowed!=='boolean'||c.portrait_local_allowed===true&&!c.print_copy||!clubCardRevision(c.branding_version)||!(c.logo_url==null||bounded(c.logo_url,1024))||!clubCardTemplate(c.template,{club}))return null;
 if(c.appearance_revision!==undefined&&!clubCardRevision(c.appearance_revision))return null;
 if(['discipline','group','grade'].some(k=>c[k]!=null&&!bounded(c[k],200)))return null;
 return {club_id:club,socio_id:socio,state:'active',revision:c.revision,card:{card_id:c.card_id,revision:c.revision,state:'active',name:c.name,club_name:c.club_name,discipline:c.discipline||'',group:c.group||'',grade:c.grade||'',expires_on:c.expires_on,print_copy:c.print_copy,portrait_persistent:false,portrait_local_allowed:c.portrait_local_allowed===true,logo_url:c.logo_url||null,crest_urls:validCrests(c.crest_urls)?c.crest_urls:[],branding_version:c.branding_version,appearance_revision:c.appearance_revision??0,template:clubCardTemplate(c.template,{club})}};
}
export function clubCardIssueResult(value,club,socio,expectedRevision){
 if(!clubCardScoped(value,club,socio)||typeof value.replayed!=='boolean'||!value.card||!clubCardRevision(expectedRevision)||value.card.revision!==expectedRevision+1)return null;
 const snapshot=clubCardSnapshot({...value,revision:value.card.revision,state:'active'},{club,socio});
 if(!snapshot)return null;
 // Token only accepted for one fresh issuance with explicit server-approved print scope.
 if(value.token!=null&&(!clubCardToken(value.token)||!snapshot.card.print_copy||value.replayed))return null;
 return {...snapshot,token:value.token||null,replayed:value.replayed};
}
export function clubCardConsent(data,club,socio){
 if(!clubCardScoped(data,club,socio)||!clubCardRevision(data.version)||!['missing','approved','denied','revoked','expired','unavailable'].includes(data.state)||typeof data.can_consent!=='boolean'||typeof data.can_manage!=='boolean'||typeof data.print_copy!=='boolean'||!bounded(data.policy_version,100)||!bounded(data.policy_text,20000)||!data.policy_text.trim()||data.portrait_persistent!==false||data.portrait_local_allowed!==undefined&&typeof data.portrait_local_allowed!=='boolean'||data.portrait_local_allowed===true&&(!data.print_copy||data.portrait_policy_version!==clubCardPortraitPolicy||!bounded(data.portrait_policy_text,20000)||!data.portrait_policy_text.trim())||!Array.isArray(data.enrollments))return null;
 if(data.expires_on!=null&&!clubCardDate(data.expires_on))return null;
 if(data.enrollments.some(e=>!clubCardUuid(e.id)||!bounded(e.discipline,200)||[e.group,e.grade].some(v=>v!=null&&!bounded(v,200))))return null;
 return {club_id:club,socio_id:socio,state:data.state,version:data.version,can_consent:data.can_consent,can_manage:data.can_manage,authorization_source:['club_document','club_document_roster'].includes(data.authorization_source)?data.authorization_source:'holder_online',roster_document_only:data.roster_document_only===true,roster_portrait_enabled:data.roster_portrait_enabled===true&&data.roster_document_only===true,roster_portrait_registered:data.roster_portrait_registered===true&&data.roster_document_only===true,roster_document_minor:data.roster_document_minor===true,roster_document_transfer_available:data.roster_document_transfer_available===true&&data.can_manage===true&&data.version===1&&data.state==='revoked'&&data.authorization_source==='club_document_roster'&&data.documentary_policy==='club-card-documentary-attestation-20220-v1',roster_document_available:data.roster_document_available===true&&data.roster_document_only===true&&data.can_manage===true&&data.version===0&&data.state==='missing'&&data.roster_document_policy==='club-card-roster-document-20234-v1',roster_document_policy:data.roster_document_policy==='club-card-roster-document-20234-v1'?data.roster_document_policy:'',can_record_document:data.can_record_document===true&&data.can_manage===true&&data.version===0&&data.state==='missing'&&data.documentary_policy==='club-card-documentary-attestation-20220-v1'&&bounded(data.documentary_policy_text,20000)&&Boolean(data.documentary_policy_text.trim()),documentary_policy:data.documentary_policy==='club-card-documentary-attestation-20220-v1'?data.documentary_policy:'',print_copy:data.print_copy,expires_on:data.expires_on||null,policy_version:data.policy_version,policy_text:data.policy_text,portrait_persistent:false,portrait_local_allowed:data.portrait_local_allowed===true,portrait_policy_version:bounded(data.portrait_policy_version,100)?data.portrait_policy_version:'',portrait_policy_text:bounded(data.portrait_policy_text,20000)?data.portrait_policy_text:'',enrollments:data.enrollments.map(e=>({id:e.id,discipline:e.discipline,group:e.group||'',grade:e.grade||''}))};
}
export function clubCardList(data,club,limit){
 if(!clubCardScoped(data,club)||!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||data.total<0||data.items.length>limit)return null;
 const items=data.items;
 if(items.some(r=>!clubCardUuid(r.socio_id)||!bounded(r.name,200)||!clubCardRevision(r.revision)||!['missing','active','unavailable','revoked','expired'].includes(r.state)||typeof r.can_issue!=='boolean'||!['missing','approved','denied','revoked','expired','unavailable'].includes(r.consent_state)))return null;
 if(new Set(items.map(x=>x.socio_id)).size!==items.length)return null;
 return {items:items.map(r=>({socio_id:r.socio_id,name:r.name,state:r.state,revision:r.revision,consent_state:r.consent_state,can_issue:r.can_issue,eligibility:['ready','access_required','birth_required','membership_required','unavailable'].includes(r.eligibility)?r.eligibility:'unknown'})),total:data.total};
}
export function clubGuardianRow(row){
 if(!row||!clubCardUuid(row.request_id)||!clubCardRevision(row.revision)||!['pending','verified','approved','rejected','denied','revoked','expired','unavailable'].includes(row.state))return null;
 return {request_id:row.request_id,revision:row.revision,state:row.state};
}
export const clubCardPrintable=(snapshot,token)=>Boolean(snapshot?.state==='active'&&snapshot.card?.state==='active'&&snapshot.card?.print_copy===true&&clubCardToken(token));
export function clubCardPrintCheck(data,club,socio,revision,{portrait=false}={}){return Boolean(clubCardScoped(data,club,socio)&&data.valid===true&&data.revision===revision&&(!portrait||data.portrait_local_allowed===true));}
export function clubCardLogo(url,origin,storageOrigin='',club=''){
 try{const u=new URL(String(url||''),origin);if(u.username||u.password||u.search||u.hash||!/(?:\.png|\.jpe?g|\.webp)$/i.test(u.pathname))return '';
 if(u.origin===origin&&u.pathname.startsWith('/assets/')&&!u.pathname.includes('..')&&!u.pathname.includes('%'))return u.href;
 if(clubCardUuid(club)&&storageOrigin&&u.origin===storageOrigin&&u.protocol==='https:'&&u.pathname.startsWith('/storage/v1/object/public/club-public-media/'+club+'/public-club-logo/')&&/^[A-Za-z0-9._-]+\.(?:png|jpe?g|webp)$/i.test(u.pathname.split('/').at(-1))&&u.pathname.split('/').length===9)return u.href;
 }catch{}return '';
}
export function clubCardAccent(hex){return clubCardColor(hex)?hex:'#ff3150';}

// Presets are only convenient drafts of the two canonical, versioned HEX fields.
// They never add a server-side style or write a template without explicit confirmation.
export const clubCardPalettes=Object.freeze([
 Object.freeze({id:'petrol',label:'presetPetrol',primary:'#127a73',secondary:'#c4d5df'}),
 Object.freeze({id:'night',label:'presetNight',primary:'#193b86',secondary:'#18c8e5'}),
 Object.freeze({id:'burgundy',label:'presetBurgundy',primary:'#8c2447',secondary:'#d3ad69'}),
 Object.freeze({id:'obsidian',label:'presetObsidian',primary:'#161c28',secondary:'#b87333'}),
 Object.freeze({id:'violet',label:'presetViolet',primary:'#6d3fa3',secondary:'#d8d5e4'}),
 Object.freeze({id:'scarlet',label:'presetScarlet',primary:'#b01d36',secondary:'#495364'}),
 Object.freeze({id:'emerald',label:'presetEmerald',primary:'#11814e',secondary:'#d8b94a'}),
 Object.freeze({id:'glacier',label:'presetGlacier',primary:'#a4d9f5',secondary:'#006c78'}),
 Object.freeze({id:'blue-white',label:'presetBlueWhite',primary:'#1d4ed8',secondary:'#ffffff'}),
 Object.freeze({id:'red-black',label:'presetRedBlack',primary:'#c80d2b',secondary:'#000000'}),
 Object.freeze({id:'white-tonal',label:'presetWhiteTonal',primary:'#ffffff',secondary:'#e1e8f0'}),
 Object.freeze({id:'mono-black',label:'presetMonoBlack',primary:'#000000',secondary:'#000000',mono:true}),
 Object.freeze({id:'mono-white',label:'presetMonoWhite',primary:'#ffffff',secondary:'#ffffff',mono:true})
]);
const rgb=hex=>clubCardAccent(hex).slice(1).match(/../g).map(x=>parseInt(x,16));
const hex=values=>'#'+values.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
const linear=v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;};
export const clubCardLuminance=value=>rgb(value).reduce((n,v,i)=>n+linear(v)*[.2126,.7152,.0722][i],0);
export const clubCardContrast=(a,b)=>{const values=[clubCardLuminance(a),clubCardLuminance(b)].sort((x,y)=>y-x);return (values[0]+.05)/(values[1]+.05);};
function tone(value,limit){
 const source=rgb(value);let low=0,high=1;
 // Keep the selected hue; reduce only its brightness until light microcopy is legible.
 for(let i=0;i<16;i++){const m=(low+high)/2;if(clubCardLuminance(hex(source.map(v=>Math.floor(v*m))))<=limit)low=m;else high=m;}
 return hex(source.map(v=>Math.floor(v*low)));
}
function lightTone(value,limit){
 const source=rgb(value);let low=0,high=1;
 for(let i=0;i<16;i++){const m=(low+high)/2;if(clubCardLuminance(hex(source.map(v=>Math.ceil(v+(255-v)*m))))>=limit)high=m;else low=m;}
 return clubCardLuminance(value)>=limit?value:hex(source.map(v=>Math.ceil(v+(255-v)*high)));
}
export function clubCardPalette(primary,secondary){
 if(!clubCardColor(primary)||!clubCardColor(secondary))return null;
 const p=primary.toLowerCase(),s=secondary.toLowerCase(),mix=hex(rgb(p).map((v,i)=>(v+rgb(s)[i])/2));
 const lp=clubCardLuminance(p),ls=clubCardLuminance(s),mono=p===s&&p==='#ffffff'?'white':p===s&&p==='#000000'?'black':'none';
 // Retain the proven dark design for the original palettes. For deliberately light
 // backgrounds keep both selected HEX values exactly: place dark ink on opaque,
 // high-luminance text surfaces rather than crushing white or bright blue to black.
 const theme=lp>=.82||ls>=.82||Math.min(lp,ls)>=.48?'light':'dark';
 if(theme==='light')return Object.freeze({primary:p,secondary:s,theme,mono,bgPrimary:p,bgSecondary:s,deep:mix,panel:mono==='white'?'#ffffff':lightTone(mix,.88),bandPrimary:p,bandSecondary:s,ink:'#132033',muted:'#23354c'});
 return Object.freeze({primary:p,secondary:s,theme,mono,bgPrimary:tone(p,.072),bgSecondary:tone(s,.072),deep:tone(mix,.023),panel:tone(mix,.018),bandPrimary:tone(p,.085),bandSecondary:tone(s,.085),ink:'#ffffff',muted:'#c1cedf'});
}
