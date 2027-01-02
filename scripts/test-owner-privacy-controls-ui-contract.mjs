import assert from 'node:assert/strict';import fs from 'node:fs';
const get=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'),src=get('web/js/ui/owner-privacy-review.js'),copy=get('web/js/i18n/owner-privacy-review-copy.js'),platform=get('web/js/modules/platform-admin.js');
for(const pre of ['dist/','android/app/src/main/assets/www/']){assert.equal(get(pre+'js/ui/owner-privacy-review.js'),src);assert.equal(get(pre+'js/i18n/owner-privacy-review-copy.js'),copy);assert.equal(get(pre+'js/modules/platform-admin.js'),platform);}
const moderation=get('web/js/modules/owner-content-moderation.js');for(const pre of ['dist/','android/app/src/main/assets/www/'])assert.equal(get(pre+'js/modules/owner-content-moderation.js'),moderation);assert.ok(moderation.includes('history_retained')&&moderation.includes("PRIV(receipt.history_retained===true?'retainedContent':'removedContent')"));
const imp=s=>import('data:text/javascript;base64,'+Buffer.from(s).toString('base64'));
const {ownerPrivacyCopy,ownerPrivacyRows,ownerPrivacyLocales}=await imp(copy.replace(/^import .*?;\n/,'const getLocale=()=>\'es\';\n'));
assert.equal(ownerPrivacyLocales.length,8);for(const [key,row] of Object.entries(ownerPrivacyRows)){assert.equal(row.split('|').length,8,key);for(const l of ownerPrivacyLocales)assert.ok(ownerPrivacyCopy(key,l),key+' '+l);}
const {ownerPrivacyReadValid,ownerPrivacyReceiptMatches}=await imp(src.replace(/^import .*?;\n/gm,''));
const id='10000000-0000-4000-8000-000000000001',request='20000000-0000-4000-8000-000000000001',at='2027-01-02T00:00:00Z';
const row={id,ref:'00000001',alcance:'account',estado:'requested',motivo:null,nota_retencion:'Retención legal',resolucion:null,solicitado_en:at,actualizado_en:at,ejecucion_iniciada_en:null,completado_en:null,reviewable:true,execute_available:false,provider_proof:'not_started',audit:[]};
const model={ok:true,execution_enabled:false,page:1,total:1,rows:[row]};assert.ok(ownerPrivacyReadValid(model));
for(const bad of [{...row,estado:'cancelled'},{...row,ejecucion_iniciada_en:at},{...row,execute_available:true},{...row,provider_proof:'claimed'},{...row,alcance:'club',estado:'confirmed',reviewable:false,execute_available:true}])assert.equal(ownerPrivacyReadValid({...model,rows:[bad]}),false);
const p={solicitud_id:id,expected_updated_at:at,estado:'in_review',nota_retencion:'Retención legal',resolucion:'',confirm:true};
const req={p_request_id:request,p_operation:'kombax.deletion.review',p_payload:p},r={ok:true,request_id:request,operation:req.p_operation,id,estado:p.estado,actualizado_en:at,execution_performed:false};
const exact={...model,rows:[{...row,estado:p.estado}]};assert.ok(ownerPrivacyReceiptMatches(r,exact,req));assert.equal(ownerPrivacyReceiptMatches({...r,execution_performed:true},exact,req),false);assert.equal(ownerPrivacyReceiptMatches(r,{...model,rows:[{...row,estado:p.estado,nota_retencion:'Otro dato'}]},req),false);
assert.ok(platform.includes("data-owner-privacy-review")&&platform.includes("mountOwnerPrivacyReview")&&!platform.includes("data-admin-delete-execute")&&!platform.includes("deletionQueue(null,50)"));
assert.ok(src.includes("row.alcance!=='account'")&&src.includes("receipt.result?.request_id!==row.id")&&src.includes("provider_proof!=='verified'"));
console.log('PASS 8 locale copy, mirrored actual route, cancelled/started/non-account exclusion, readback and provider proof boundaries');
