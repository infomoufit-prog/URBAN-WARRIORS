// Feed real SQL fixture responses into the current frontend model after the isolated migration.
// Import in the backend fixture, then call assertClubCardContract(sql,response) for each RPC;
// count its truthy return separately. This helper makes no network or database calls.
import assert from 'node:assert/strict';
import * as UI from '../web/js/core/club-card-model.js';
export function assertClubCardContract(sql,value){
 if(!value||typeof value!=='object'||!value.club_id)return false;
 let model,matched=true;
 if(/kx_club_card_(?:issue|print_rotate)_v1\(/.test(sql)&&value.card)model=UI.clubCardIssueResult(value,value.club_id,value.socio_id,value.card.revision-1);
 else if(/kx_club_card_mine_v1\(/.test(sql))model=UI.clubCardSnapshot(value,{club:value.club_id,socio:value.socio_id});
 else if(/kx_club_card_consent(?:_decide)?_v[12]\(/.test(sql))model=UI.clubCardConsent(value,value.club_id,value.socio_id);
 else if(/kx_club_cards_list_v1\(/.test(sql))model=UI.clubCardList(value,value.club_id,100);
 else if(/kx_club_card_template(?:_save)?_v1\(/.test(sql))model=UI.clubCardTemplate(value,{club:value.club_id});
 else matched=false;
 if(matched)assert.ok(model,'Frontend model rejects actual SQL RPC response: '+sql.split('(')[0]);
 return matched;
}
