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
// The authenticated catalogue and the public web directory have different visibility.
const PUBLICATION={
 es:{title:'Crear o publicar carnet deportivo',selfAction:'Crear / publicar ficha',private:'Guardar una ficha no equivale a publicarla en Descubrir sin cuenta. Si ya tienes una ficha, ábrela y elige «Publicar ficha deportiva». Para una nueva, «Crear y publicar ficha deportiva» hace ambas cosas en un paso. La foto pública se elige por separado.'},
 en:{title:'Create or publish sports card',selfAction:'Create / publish card',private:'Saving a card does not publish it in Discover for visitors without an account. Open an existing card and choose Publish sports card. For a new one, Create and publish sports card does both in one step. The public portrait is a separate choice.'},
 fr:{title:'Créer ou publier une fiche sportive',selfAction:'Créer / publier la fiche',private:'Enregistrer une fiche ne la publie pas dans Découvrir sans compte. Ouvre ta fiche existante et choisis Publier la fiche sportive. Pour une nouvelle fiche, Créer et publier la fiche sportive fait les deux en une étape. La photo publique est un choix distinct.'},
 pt:{title:'Criar ou publicar ficha desportiva',selfAction:'Criar / publicar ficha',private:'Guardar uma ficha não a publica em Descobrir sem conta. Abre a ficha existente e escolhe Publicar ficha desportiva. Para uma ficha nova, Criar e publicar ficha desportiva realiza ambas as ações numa etapa. A foto pública é uma escolha separada.'},
 it:{title:'Crea o pubblica scheda sportiva',selfAction:'Crea / pubblica scheda',private:'Salvare una scheda non la pubblica in Scopri senza account. Apri la scheda esistente e scegli Pubblica scheda sportiva. Per una nuova scheda, Crea e pubblica scheda sportiva esegue entrambe le operazioni in un passaggio. La foto pubblica è una scelta separata.'},
 de:{title:'Sportprofil erstellen oder veröffentlichen',selfAction:'Profil erstellen / veröffentlichen',private:'Das Speichern eines Profils veröffentlicht es nicht in Entdecken ohne Konto. Öffne dein bestehendes Profil und wähle Sportprofil veröffentlichen. Bei einem neuen Profil erledigt Sportprofil erstellen und veröffentlichen beides in einem Schritt. Das öffentliche Foto ist eine separate Wahl.'},
 th:{title:'สร้างหรือเผยแพร่บัตรกีฬา',selfAction:'สร้าง / เผยแพร่บัตร',private:'การบันทึกบัตรไม่เท่ากับการเผยแพร่ในหน้าค้นพบสำหรับผู้ที่ไม่มีบัญชี เปิดบัตรที่มีอยู่แล้วเลือกเผยแพร่บัตรกีฬา สำหรับบัตรใหม่ ให้เลือกสร้างและเผยแพร่บัตรกีฬาเพื่อทำทั้งสองอย่างในขั้นตอนเดียว การเผยแพร่รูปถ่ายเป็นตัวเลือกแยกต่างหาก'},
 fil:{title:'Gumawa o maglathala ng sports card',selfAction:'Gumawa / maglathala ng card',private:'Ang pag-save ng card ay hindi awtomatikong naglalathala nito sa Discover para sa mga walang account. Buksan ang kasalukuyang card at piliing Ilathala ang sports card. Para sa bagong card, ang Gumawa at maglathala ng sports card ay isang hakbang lamang. Hiwalay ang pagpili ng pampublikong larawan.'}
};
export const sportCreationCopy=(key,locale=getLocale())=>{
 const lang=String(locale).split('-')[0];
 return (PUBLICATION[lang]||PUBLICATION.en)[key]||(lang==='es'?ES:EN)[key]||'';
};
