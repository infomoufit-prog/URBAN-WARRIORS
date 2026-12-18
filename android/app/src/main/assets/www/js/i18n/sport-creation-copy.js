import {getLocale} from './index.js';
const ES={
 title:'Crear carnet deportivo',subtitle:'Una ficha deportiva de Kombax, no una licencia federativa.',needs:'Qué necesitas',
 age:'Ser mayor de edad y contar con un perfil activo de competidor, amateur o profesional.',
 photo:'Puedes subir, recortar y cambiar tu foto tipo carnet desde el editor.',
 links:'Puedes declararte independiente. Solo se indica un vínculo verificado si se puede comprobar con tu club o federación.',
 history:'Puedes añadir tu historial y el balance de combates. Las cifras declaradas no se verifican por tener una licencia.',
 private:'Tu borrador empieza en privado. La visibilidad y el enlace con Kombax Social se eligen por separado.',
 athlete:'Soy peleador',club:'Represento a un club',clubBody:'Dirección o secretaría puede preparar una propuesta para un competidor adulto vinculado. El peleador decide si la acepta; el club no publica el carnet ni emite licencias.',
 loading:'Comprobando perfiles propios.',clubAction:'Proponer desde mi club',clubDenied:'Entra en tu espacio de club como Dirección o Secretaría para proponer.',competitor:'Mi perfil de competidor',noAthlete:'No tienes un perfil activo de competidor. Puedes solicitarlo desde Mi espacio.',error:'No pudimos comprobar tus perfiles. Vuelve a intentarlo.'
};
const EN={
 title:'Create sports card',subtitle:'A Kombax sports record, not a federation licence.',needs:'What you need',
 age:'Be an adult and have an active amateur or professional competitor profile.',
 photo:'You can upload, crop and change your portrait in the editor.',
 links:'You can declare yourself independent. An affiliation is shown as verified only after the club or federation link is confirmed.',
 history:'Add your fight history and record. A licence does not verify self-reported results.',
 private:'Your draft starts private. Visibility and links to Kombax Social are separate choices.',
 athlete:'I am a fighter',club:'I represent a club',clubBody:'Authorized club staff can propose a card for an adult linked competitor. The fighter decides whether to accept; the club does not publish the card or issue licences.',
 loading:'Checking your profiles.',clubAction:'Propose from my club',clubDenied:'Switch to the club workspace as authorized staff to propose.',competitor:'My competitor profile',noAthlete:'You do not have an active competitor profile. You can request one in My workspace.',error:'Could not check your profiles. Try again.'
};
export const sportCreationCopy=key=>(String(getLocale()).startsWith('es')?ES:EN)[key]||'';
