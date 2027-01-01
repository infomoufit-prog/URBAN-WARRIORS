import assert from 'node:assert/strict';
import {makeNutritionFixture} from './fixtures/nutrition-20236-pglite.mjs';
import {readFileSync} from 'node:fs';
const {db,act,q,A,B,MIN,COACH,DIRECTOR,COMP,PRO,CP,PP,M}=await makeNutritionFixture();
const fn='public.app_kx_nutrition_competitor_eligible_20253';
let tests=0;
const check=async(actor,id,expected,live='yes')=>{await act(actor,'authenticated',live);assert.equal(await q(fn+'($1)',[id]),expected);tests++;};
try{
 await check(COMP,CP,true); // not conditioned on nutrition consent
 for(const a of [A,B,MIN,COACH,DIRECTOR,PRO,''])await check(a,CP,false);
 for(const id of [PP,M,null,'00000000-0000-0000-0000-000000000000'])await check(COMP,id,false);
 await check(COMP,CP,false,'no');
 await db.exec("reset role;update public.perfiles_kombax_directos set estado='suspendido' where id='"+CP+"'");
 await check(COMP,CP,false);
 await db.exec("reset role;update public.perfiles_kombax_directos set estado='activo',fecha_nacimiento_verificada=current_date-interval '17 years' where id='"+CP+"'");
 await check(COMP,CP,false);
 await db.exec("reset role;update public.perfiles_kombax_directos set fecha_nacimiento_verificada=null where id='"+CP+"';update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '17 years' where perfil_id='"+COMP+"'");
 await check(COMP,CP,false);
 await db.exec("reset role;delete from public.kombax_account_private_r117 where perfil_id='"+COMP+"'");
 await check(COMP,CP,false);
 await db.exec("reset role;insert into public.kombax_account_private_r117 values('"+COMP+"',current_date-interval '25 years')");
 await check(COMP,CP,true);
 for(const role of ['anon','service_role']){await act(COMP,role);await assert.rejects(q(fn+'($1)',[CP]),/permission denied/i);tests++;}
 await db.exec("reset role");
 assert.equal(await q("has_function_privilege('authenticated','"+fn+"(uuid)','execute')"),true);tests++;
 for(const role of ['anon','service_role']){assert.equal(await q("has_function_privilege('"+role+"','"+fn+"(uuid)','execute')"),false);tests++;}
 await db.exec(readFileSync('docs/review/nutrition-competitor-eligibility-20253_ROLLBACK.sql','utf8'));
 await act(COMP);await assert.rejects(q(fn+'($1)',[CP]),/permission denied/i);tests++;
 // Pre-existing authorized context and member diary still work after disabling new projection.
 assert.equal((await q("public.app_kx_nutrition_context_20236('competitor',$1)",[CP])).scope_id,CP);tests++;
 await act(A);assert.equal((await q("public.app_kx_nutrition_context_20236('member',$1)",[M])).scope_id,M);tests++;
 console.log('PASS',tests,'competitor eligibility exact actor & active session, age, status, unknown, ACL, rollback & original context');
}finally{await db.close();}
