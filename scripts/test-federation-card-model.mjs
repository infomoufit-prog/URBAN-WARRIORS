import assert from 'node:assert/strict';
import {federationCardDto,federationCardMine,federationCardQr,federationCardLogoPath} from '../web/js/core/federation-card-model.js';
import {federationCardCopy} from '../web/js/i18n/federation-card-copy.js';
import {setLocale} from '../web/js/i18n/index.js';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row={license_id:id(1),federation_id:id(2),revision:1,state:'active',token:id(3),primary_color:'#000000',secondary_color:'#ffffff',holder_name:'DEMO',federation_name:'FEDERACIÓN DEMO',discipline:'Boxeo',category:'Senior',season:'2027',license_number:'DEMO-0001',valid_from:'2026-01-01',expires_at:'2027-01-01',logo_path:id(4)+'/'+id(2)+'/logo.png',can_issue:false,can_renew:false,can_design:true,can_revoke:true,can_guardian_allow:false,can_guardian_withdraw:false,guardian_required:false};
assert.deepEqual(federationCardDto(row,{federation:id(2),license:id(1)}),row);
for(const patch of [{license_id:id(9)},{federation_id:id(9)},{state:'revoked'},{token:'bad'},{can_design:null},{primary_color:'url(evil)'},{expires_at:'2026-02-30'},{holder_name:''}])assert.equal(federationCardDto({...row,...patch},{license:id(1),federation:id(2)}),null);
assert.equal(federationCardDto({...row,logo_path:id(4)+'/'+id(7)+'/logo.png'}).logo_path,'');
for(const logo of ['https://evil.invalid/logo.png',id(4)+'/'+id(2)+'/../logo.png',id(4)+'/'+id(2)+'/logo.svg'])assert.equal(federationCardLogoPath(logo,id(2)),'');
assert.equal(federationCardQr(row.token),'https://kombax.es/federation-card.html#'+id(3));
assert.equal(federationCardQr('bad'),'');assert.equal(federationCardMine({items:[row,row]}),null);
assert.equal(federationCardMine({items:[row]}).length,1);
for(const locale of ['es','en','fr','pt','it','de','th','fil']){
 setLocale(locale,{allowSupported:true,persist:false});
 for(const key of ['title','private','issued','missing','revoked','source_changed','unavailable','issue','renew','design','revoke','print','primary','secondary','confirm','holder','license','discipline','category','season','validUntil','verification','onlyValidity','guardian_required','guardian_allow','guardian_withdraw','guardian_policy','none','loading','error','back','invalid','valid','printHint','choose','audit','preview'])assert.ok(federationCardCopy(key),locale+' '+key);
 assert.ok(federationCardCopy('guardian_policy').includes('federation-private-card-20226-v1'));
}
console.log('PASS federation card scoped DTO, token, logo and all 8 locales');
