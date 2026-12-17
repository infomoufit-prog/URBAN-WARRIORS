import assert from 'node:assert/strict';import {test} from 'node:test';
const {buyerIdentityState,buyerTrustHtml}=await import('../web/js/modules/showcase-buyer-center.js');
test('buyer state groups only verified signals, never hides terms or demands a first payment',()=>{
 const s=buyerTrustHtml({account_verified:true,payment_verified:false,identity_status:'not_requested',policies:[{required:true,accepted:false}]});
 assert.match(s,/id="buyer-marketplace-terms"/);assert.match(s,/id="buyer-identity-verify"/);assert.doesNotMatch(s,/id="buyer-trust-retry"/);
 const ready=buyerTrustHtml({account_verified:true,payment_verified:true,identity_verified:true,policies:[]});
 assert.doesNotMatch(ready,/id="buyer-identity-verify"|id="buyer-marketplace-terms"/);
 assert.match(buyerTrustHtml(null),/id="buyer-trust-retry"/);
});
test('existing review stays a status; follow-up or rejection offers appropriate action',()=>{
 for(const s of ['submitted','under_review','verified','unexpected'])assert.equal(buyerIdentityState({identity_status:s}).action,undefined);
 assert.equal(buyerIdentityState({identity_status:'needs_information'}).action,17);
 assert.equal(buyerIdentityState({identity_status:'rejected'}).action,18);
 assert.equal(buyerIdentityState({identity_status:'not_requested'}).action,16);
});
