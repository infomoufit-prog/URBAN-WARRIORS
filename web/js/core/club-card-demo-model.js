// The demo namespace cannot satisfy any live credential validator.
import {clubCardColor,clubCardStyles,clubCardManager} from './club-card-model.js';
export const clubCardDemoToken='KX-DEMO-CLUB-CARD-NOT-VALID';
export const clubCardDemoFixture='/assets/club-card-demo-fixture.png';
export const clubCardDemoFixtureHash='dce02d38ad4318ba6810937eb182e36560c7be80ea41aaa47f5b78dac3db1a0e';
export const clubCardDemoAvailable=s=>clubCardManager(s)&&(!s.scope||s.scope==='club');
export const demoInitial=()=>({issued:false,fixture:false,style:'diagonal',primary:'#e92d4e',secondary:'#d9af66'});
export function demoState(v){
 if(!v||typeof v.issued!=='boolean'||typeof v.fixture!=='boolean'||!clubCardStyles.includes(v.style)||!clubCardColor(v.primary)||!clubCardColor(v.secondary))return demoInitial();
 return {issued:v.issued,fixture:v.fixture,style:v.style,primary:v.primary.toLowerCase(),secondary:v.secondary.toLowerCase()};
}
export const demoQrRecognized=(input,issued)=>issued===true&&typeof input==='string'&&input.trim()===clubCardDemoToken;
export async function demoFixtureMatches(file){
 if(!file||file.type!=='image/png'||file.size<24||file.size>32768)return false;
 const bytes=new Uint8Array(await file.arrayBuffer());try{
  const sum=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(sum)].map(x=>x.toString(16).padStart(2,'0')).join('')===clubCardDemoFixtureHash;
 }finally{bytes.fill(0);}
}
