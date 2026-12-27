// Deterministic suggestion only. Never executes, creates a draft or accepts IDs.
const norm=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const rules=[
 [/\b(?:crea\w*|prepara\w*|registra\w*|programa\w*|dar de alta|alta|inscrib\w*)\b.*\b(?:alumn\w*|soci\w*)\b/,['club.student.create']],
 [/\b(?:crea\w*|prepara\w*|registra\w*|programa\w*|genera\w*)\b.*\b(?:cargo\w*|cobro\w*|cuota\w*)\b.*\b(?:recurrent\w*|automatic\w*|mensual\w*)\b/,['club.charge.recurring']],
 [/\b(?:crea\w*|prepara\w*|registra\w*|genera\w*)\b.*\b(?:cargo\w*|cobro\w*|cuota\w*)\b.*\b(?:puntual\w*|inmediato\w*|instante)\b/,['club.charge.oneoff']],
 [/\b(?:crea\w*|prepara\w*|registra\w*|genera\w*)\b.*\b(?:cargo\w*|cobro\w*|cuota\w*)\b.*\b(?:socio\w*|alumno\w*)\b/,['club.charge.member']],
 [/\b(?:crea\w*|prepara\w*|programa\w*)\b.*\b(?:horario\w*|clase\w*|sesion\w*)\b.*\b(?:semanal\w*|cada semana)\b/,['club.schedule.weekly']],
 [/\b(?:crea\w*|prepara\w*|programa\w*)\b.*\b(?:clase\w*|sesion\w*)\b/,['club.class.create','club.class.coordinator','club.class.coach']],
 [/\b(?:crea\w*|prepara\w*|redacta\w*)\b.*\b(?:aviso\w*|comunicado\w*)\b/,['club.notice.draft','club.notice.coordinator','event.communications']],
 [/\b(?:crea\w*|prepara\w*|redacta\w*)\b.*\b(?:anuncio\w*)\b/,['club.announcement.draft']],
 [/\b(?:crea\w*|prepara\w*|disena\w*)\b.*\b(?:cartel\w*)\b/,['club.poster.draft']],
 [/\b(?:crea\w*|prepara\w*|disena\w*)\b.*\b(?:campana\w*|marketing)\b/,['brand.campaign.draft']],
 [/\b(?:crea\w*|prepara\w*|sube\w*|registra\w*)\b.*\b(?:producto\w*)\b/,['brand.catalog.product']],
 [/\b(?:crea\w*|prepara\w*|organiza\w*)\b.*\b(?:competicion\w*|competencia\w*)\b/,['federation.competition.draft']],
 [/\b(?:crea\w*|prepara\w*|organiza\w*)\b.*\b(?:evento\w*)\b/,['event.organizer']],
 [/\b(?:crea\w*|prepara\w*|solicita\w*|tramita\w*|renueva\w*)\b.*\b(?:licencia\w*)\b/,['federation.licenses','club.licenses','competitor.licenses','personal.licenses']],
 [/\b(?:inscrib\w*|prepara\w*|crea\w*)\b.*\b(?:inscripcion\w*|competidor\w*)\b/,['club.registration','competitor.registration']],
 [/\b(?:importa\w*|sube\w*|migra\w*|organiza\w*)\b.*\b(?:excel|csv|archivo\w*|datos)\b/,['club.import','federation.import','brand.catalog.import']]
];
const blocked=/\b(?:no|nunca|sin permiso|borrar|eliminar|anular|cancelar|revocar|enviar|envia|publicar|publica|pagar|paga|transferir|transferencia|charge|pay|delete|send|publish|not|never|annuler|supprimer|nicht|nein)\b/;
export function suggestAssistWorkflow(text,available){
 const value=norm(text);if(!value||value.length>1500||blocked.test(value)||/\b(?:y luego|despues|tambien|and then|as well)\b/.test(value))return null;
 const list=Array.isArray(available)?available.filter(x=>typeof x.id==='string'&&typeof x.label==='string'):[];
 // A user naming exactly the visible translated task is explicit in every locale.
 const exact=list.filter(x=>norm(x.label)===value);if(exact.length===1)return exact[0].id;if(exact.length>1)return null;
 let matching=rules.filter(([pattern])=>pattern.test(value)).flatMap(([,ids])=>ids);
 if(/\b(?:cargo\w*|cobro\w*|cuota\w*)\b/.test(value))matching=matching.filter(x=>x!=='club.student.create');
 if(/\b(?:semanal\w*|cada semana)\b/.test(value))matching=matching.filter(x=>!x.startsWith('club.class.'));
 if(/\b(?:evento\w*|competicion\w*)\b/.test(value)&&/\b(?:aviso\w*|comunicado\w*)\b/.test(value))matching=matching.filter(x=>!x.startsWith('club.notice.'));
 if(matching.includes('club.charge.recurring'))matching=matching.filter(x=>x!=='club.charge.member');
 if(matching.includes('club.charge.oneoff'))matching=matching.filter(x=>x!=='club.charge.member');
 // No ambiguity: two different eligible candidate IDs require manual choice.
 const selected=list.filter(x=>matching.includes(x.id));return selected.length===1?selected[0].id:null;
}
