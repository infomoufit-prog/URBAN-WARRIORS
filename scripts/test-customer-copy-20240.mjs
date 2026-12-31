import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {localizeCustomerCopy} from '../web/js/i18n/customer-copy-20240.js';
import {humanError} from '../web/js/core/utils.js';
import {localizeSystemText} from '../web/js/i18n/legacy-runtime.js';
import {setLocale} from '../web/js/i18n/index.js';
setLocale('es',{allowSupported:true,persist:false});
const locales=['es','en','fr','pt','it','de','fil','th'];
for(const locale of locales){const source='Acceso HQ · 1 año',copy=localizeSystemText(source,locale);assert.ok(copy&&copy.includes('HQ'),locale);assert.equal(copy===source,locale==='es',locale+' HQ one-year access localization');}
const forbidden=/\b(?:backend|frontend|supabase|bucket|RLS|RPC|JSON|payload|metadata|storage|netlify|sandbox|UUID|UID|webhook|SQL|SDK|WebView)\b/i;
for(const locale of locales){
 const pay=(await import('../web/js/i18n/locales/'+locale+'/payments.js')).default;
 for(const key of ['backendPendingTitle','backendPendingBody','sepaDelayed','tapSucceededBody']) assert(!forbidden.test(pay[key]),locale+': '+key);
 const commerce=(await import('../web/js/i18n/locales/'+locale+'/commerce.js')).default;
 for(const value of Object.values(commerce)) if(typeof value==='string')assert(!/backend\/webhook/i.test(value),locale);
 for(const source of ['Usa el mismo cartel, sin duplicar el archivo.','Pruebas de envío no disponibles','Precio, cupo y personalización. Activa la venta por separado.'])assert(!forbidden.test(localizeCustomerCopy(source,locale))&&localizeCustomerCopy(source,locale),locale);
}
assert.equal(humanError(Error('No se pudo completar kx_internal_write_20239')),'No se ha podido completar la operación. Inténtalo de nuevo.');
assert.match(humanError(Error('FINANCE_PAYMENT_EXCEEDS_REMAINING')),/importe supera el saldo pendiente/);
assert.match(humanError(Error('No tienes permiso para modificar esta ficha.')),/No tienes permiso/);
// Student hard-delete refusals survive both backend and modal error formatting.
for(const locale of locales){
 setLocale(locale,{allowSupported:true,persist:false});
 for(const source of ['El alumno tiene histórico asociado. Puedes darle de baja o, desde Dirección, usar “Eliminar todo” para borrar también sus datos relacionados.','ENROLLMENT_SHEET_HISTORY: Dar de baja y conservar la inscripción firmada.','Sin permiso para eliminar alumnos','Alumno no encontrado']){
  const once=humanError(Error(source));assert.equal(humanError(Error(once)),once,locale+': '+source);
  assert(!once.includes('Eliminar todo')&&!once.includes('ENROLLMENT_SHEET_HISTORY'));
  assert.notEqual(once,humanError(Error('unmapped failure xyz')));
 }
}
setLocale('es',{allowSupported:true,persist:false});
assert.match(humanError(Error('El alumno tiene histórico asociado.')), /Dar de baja/);
assert.match(humanError(Error('Sin permiso para eliminar alumnos')), /No tienes permiso/);
assert.match(humanError(Error('Alumno no encontrado')), /no está disponible/);
assert.match(humanError(Error('jwt expired')), /sesión ha caducado/);
for(const file of ['web/assets/docs/GUIA_KOMBAX_COBROS_STRIPE_SEPA_R80.pdf','web/assets/docs/GUIA_KOMBAX_COBROS_TAP_TO_PAY_IPHONE_R81.pdf','web/assets/guides/finance/KOMBAX_GUIA_FINANZAS_CLUB.pdf']){
 const txt=execFileSync('pdftotext',[file,'-'],{encoding:'utf8'});assert(!forbidden.test(txt),file+': '+txt.match(forbidden)?.[0]);assert.match(txt,/KOMBAX/);assert(fs.statSync(file).size>(file.includes("FINANZAS_CLUB")?50000:100000));
}
console.log('PASS customer copy: eight locales, three public manuals, actionable errors, internal tokens suppressed');
