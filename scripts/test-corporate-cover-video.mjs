import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {CORPORATE_COVER,CORPORATE_COVER_SELECTORS as S,corporateVideoAllowed} from '../web/js/core/corporate-video-model.js';
import {installCorporateVideo} from '../web/js/ui/corporate-video.js';

let checks=0;
function ok(v,message){assert.ok(v,message);checks++;}
function eq(a,b,message){assert.equal(a,b,message);checks++;}
const active={ready:true,visible:true,hidden:false,reducedMotion:false,reducedData:false,saveData:false,manualPaused:false};
ok(corporateVideoAllowed(active));
eq(corporateVideoAllowed({...active,ready:false}),false);
eq(corporateVideoAllowed({...active,visible:false}),false);
for(const key of ['hidden','reducedMotion','reducedData','saveData','manualPaused'])eq(corporateVideoAllowed({...active,[key]:true}),false,key);
if(CORPORATE_COVER.ready)ok(existsSync(fileURLToPath(CORPORATE_COVER.src)),'Enabled cover must ship the exact MP4 asset');

class Events{
  constructor(){this.listeners={};}
  addEventListener(t,fn){(this.listeners[t]??=new Set()).add(fn);}
  removeEventListener(t,fn){this.listeners[t]?.delete(fn);}
  emit(t){for(const fn of this.listeners[t]||[])fn({target:this});}
}
class Node extends Events{
  constructor(tag,doc){super();this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attributes={};this.paused=true;this.isConnected=true;this.parentElement=null;
    this.classList={contains:c=>this.className?.split(' ').includes(c)||false,add:c=>{if(!this.classList.contains(c))this.className=((this.className||'')+' '+c).trim();},remove:c=>{this.className=(this.className||'').split(' ').filter(i=>i!==c).join(' ');}};}
  append(n){n.parentElement=this;this.children.push(n);}
  before(n){this.previousElementSibling=n;this.ownerDocument.root.groups[S.workspace].push(n);n.parentElement=this.ownerDocument.root;}
  querySelector(q){return (this.finds||{})[q]||this.children.find(x=>q==='img.kx-workspace-banner'&&x.tagName==='IMG'&&x.classList.contains('kx-workspace-banner'))||this.children.find(x=>q==='.kx-workspace-cover-actions'&&x.classList.contains('kx-workspace-cover-actions'))||null;}
  closest(q){return this.closes?.[q]||null;}
  setAttribute(n,v){this.attributes[n]=String(v);}
  getAttribute(n){return this.attributes[n]??null;}
  removeAttribute(n){delete this.attributes[n];}
  set src(v){this.setAttribute('src',v);}
  get src(){return this.getAttribute('src')||'';}
  pause(){this.paused=true;}
  play(){this.paused=false;this.emit('playing');return Promise.resolve();}
  load(){this.paused=true;}
  remove(){this.isConnected=false;if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(x=>x!==this);}
}
function fixture(){
 const observers=[],mutations=[];
 const win=new Events(),doc=new Events();win.navigator={connection:new Events()};win.navigator.connection.saveData=false;
 const motion=Object.assign(new Events(),{matches:false}),data=Object.assign(new Events(),{matches:false});
 win.matchMedia=q=>q.includes('motion')?motion:data;
 win.MutationObserver=class{constructor(fn){this.fn=fn;mutations.push(this);}observe(){}disconnect(){this.closed=true;}};
 win.IntersectionObserver=class{constructor(fn){this.fn=fn;observers.push(this);}observe(n){this.target=n;}disconnect(){this.closed=true;}show(v){this.fn([{target:this.target,isIntersecting:v,intersectionRatio:v?1:0}]);}};
 doc.defaultView=win;doc.hidden=false;doc.createElement=t=>new Node(t,doc);
 const root=new Node('main',doc);doc.root=root;root.groups=Object.fromEntries(Object.values(S).map(x=>[x,[]]));
 root.querySelectorAll=s=>root.groups[s]||[];root.contains=n=>Object.values(root.groups).some(a=>a.includes(n))&&n.isConnected;
 const mk=(tag,cls)=>Object.assign(new Node(tag,doc),{className:cls});
 const gateway=mk('div','gateway-entry-media'),stage=mk('section','gateway-brand-stage'),intro=mk('div','gateway-intro');
 stage.finds={'.gateway-intro':intro};gateway.closes={'.gateway-brand-stage':stage};
 const home=mk('div','kx-prepilot-home-stage-media'),homeStage=mk('section','kx-prepilot-home-stage'),homeCopy=mk('div','kx-prepilot-home-stage-copy');
 homeStage.finds={'.kx-prepilot-home-stage-copy':homeCopy};home.closes={'.kx-prepilot-home-stage':homeStage};
 const cover=mk('section','kx-workspace-cover is-kombax-default'),image=mk('img','kx-workspace-banner');image.src=CORPORATE_COVER.poster;cover.append(image);
 const custom=mk('section','kx-workspace-cover is-kombax-default'),customImg=mk('img','kx-workspace-banner');customImg.src='https://invalid.example/custom.jpg';custom.append(customImg);
 const member=mk('div','profile-hero');
 root.groups[S.gateway].push(gateway);root.groups[S.signedHome].push(home);
 root.groups[S.workspace].push(cover,custom);root.groups[S.member].push(member);
 const video=n=>n.children.find(x=>x.tagName==='VIDEO');
 return {root,win,doc,observers,mutations,motion,data,gateway,intro,home,homeCopy,cover,custom,customImg,member,video};
}
{
 const f=fixture(),stop=installCorporateVideo(f.root,{asset:{...CORPORATE_COVER,ready:false}});
 eq(f.observers.length,0,'Disabled cover causes no video network or observer');
 eq(f.video(f.gateway),undefined);
 ok(f.member.previousElementSibling?.classList.contains('kx-corporate-portal-cover'));
 eq(f.member.previousElementSibling.children[0].src,CORPORATE_COVER.poster);
 f.mutations[0].fn();await Promise.resolve();eq(f.root.groups[S.workspace].length,3,'No duplicate poster on rerender');
 stop();ok(f.mutations[0].closed);
}
{
 const f=fixture(),asset={...CORPORATE_COVER,ready:true,src:'fixture://silent-video.mp4'};
 const stop=installCorporateVideo(f.root,{asset,copy:()=>['','Demo','Play','Pause']});
 eq(f.observers.length,4,'Only gateway, signed home, default workspace and private member/family');
 eq(f.video(f.custom),undefined,'Personalized banner is never replaced');
 eq(f.customImg.src,'https://invalid.example/custom.jpg');
 for(const io of f.observers){
  const v=f.video(io.target);eq(v.src,'','No MP4 fetch before intersection');
  ok(v.muted&&v.loop&&v.playsInline);
  io.show(true);
 }
 await Promise.resolve();await Promise.resolve();await Promise.resolve();
 for(const io of f.observers)eq(f.video(io.target).src,asset.src);
 eq(f.video(f.gateway).paused,false);
 f.observers[0].show(false);ok(f.video(f.gateway).paused,'Pause outside viewport');
 f.observers[0].show(true);await Promise.resolve();await Promise.resolve();await Promise.resolve();eq(f.video(f.gateway).paused,false);
 f.doc.hidden=true;f.doc.emit('visibilitychange');ok(f.observers.every(io=>f.video(io.target).paused));
 f.doc.hidden=false;f.doc.emit('visibilitychange');await Promise.resolve();await Promise.resolve();await Promise.resolve();
 const b=f.intro.children.find(x=>x.tagName==='BUTTON');ok(!b.hidden);
 b.emit('click');ok(f.observers.every(io=>f.video(io.target).paused),'User can pause all motion');eq(b.textContent,'Play');
 b.emit('click');await Promise.resolve();await Promise.resolve();await Promise.resolve();eq(b.textContent,'Pause');eq(f.video(f.gateway).paused,false);
 f.motion.matches=true;f.motion.emit('change');ok(f.observers.every(io=>f.video(io.target).paused&&f.video(io.target).src===''),'Reduced motion releases source');ok(b.hidden);
 f.motion.matches=false;f.motion.emit('change');await Promise.resolve();await Promise.resolve();await Promise.resolve();
 f.data.matches=true;f.data.emit('change');ok(f.observers.every(io=>f.video(io.target).src===''),'Reduced data avoids video loading');
 f.data.matches=false;f.data.emit('change');await Promise.resolve();await Promise.resolve();await Promise.resolve();
 f.win.navigator.connection.saveData=true;f.win.navigator.connection.emit('change');ok(f.observers.every(io=>f.video(io.target).src===''),'Save-Data avoids video loading');
 f.win.navigator.connection.saveData=false;f.win.navigator.connection.emit('change');await Promise.resolve();await Promise.resolve();await Promise.resolve();
 f.video(f.gateway).emit('error');eq(f.video(f.gateway).src,'');ok(b.hidden,'Error leaves existing poster and hides broken control');
 f.win.emit('pagehide');ok(f.observers.every(io=>f.video(io.target).paused),'Pagehide pauses video');
 f.win.emit('pageshow');await Promise.resolve();await Promise.resolve();await Promise.resolve();
 f.root.groups[S.signedHome]=[];f.mutations[0].fn();await Promise.resolve();ok(f.observers[1].closed,'Removal detaches observer');eq(f.video(f.home),undefined);
 stop();ok(f.observers.every(io=>io.closed));eq(f.video(f.cover),undefined);
}
const index=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
ok(index.includes('corporate-video-bootstrap.js'));ok(index.includes('kombax-corporate-video.css'));
const sw=readFileSync(new URL('../web/service-worker.js',import.meta.url),'utf8');ok(sw.includes('kombax-corporate-123391.mp4'));
const doc=readFileSync(new URL('../docs/qa/20261227_CORPORATE_VIDEO.md',import.meta.url),'utf8');ok(doc.includes('123391.mp4'));
console.log('PASS corporate cover model/lifecycle:',checks,'assertions (mock playback; real original required)');
