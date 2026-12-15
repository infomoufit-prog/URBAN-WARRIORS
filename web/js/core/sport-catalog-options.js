// ISO 3166-1 alpha-2, applicable countries and territories. Display names come from Intl, not nationality data.
export const SPORT_COUNTRIES=Object.freeze(["AD","AE","AF","AG","AI","AL","AM","AO","AQ","AR","AS","AT","AU","AW","AX","AZ","BA","BB","BD","BE","BF","BG","BH","BI","BJ","BL","BM","BN","BO","BQ","BR","BS","BT","BV","BW","BY","BZ","CA","CC","CD","CF","CG","CH","CI","CK","CL","CM","CN","CO","CR","CU","CV","CW","CX","CY","CZ","DE","DJ","DK","DM","DO","DZ","EC","EE","EG","EH","ER","ES","ET","FI","FJ","FK","FM","FO","FR","GA","GB","GD","GE","GF","GG","GH","GI","GL","GM","GN","GP","GQ","GR","GS","GT","GU","GW","GY","HK","HM","HN","HR","HT","HU","ID","IE","IL","IM","IN","IO","IQ","IR","IS","IT","JE","JM","JO","JP","KE","KG","KH","KI","KM","KN","KP","KR","KW","KY","KZ","LA","LB","LC","LI","LK","LR","LS","LT","LU","LV","LY","MA","MC","MD","ME","MF","MG","MH","MK","ML","MM","MN","MO","MP","MQ","MR","MS","MT","MU","MV","MW","MX","MY","MZ","NA","NC","NE","NF","NG","NI","NL","NO","NP","NR","NU","NZ","OM","PA","PE","PF","PG","PH","PK","PL","PM","PN","PR","PS","PT","PW","PY","QA","RE","RO","RS","RU","RW","SA","SB","SC","SD","SE","SG","SH","SI","SJ","SK","SL","SM","SN","SO","SR","SS","ST","SV","SX","SY","SZ","TC","TD","TF","TG","TH","TJ","TK","TL","TM","TN","TO","TR","TT","TV","TW","TZ","UA","UG","UM","US","UY","UZ","VA","VC","VE","VG","VI","VN","VU","WF","WS","YE","YT","ZA","ZM","ZW"]);
export const DISCIPLINE_GROUPS=Object.freeze({
 "Boxeo y golpeo": [
  "Boxeo",
  "Kickboxing",
  "Muay Thai",
  "K-1",
  "Full Contact",
  "Low Kick",
  "Kick Light",
  "Light Contact",
  "Point Fighting",
  "Savate",
  "Sanda",
  "Boxeo sin guantes",
  "Lethwei",
  "Kun Khmer",
  "Muay Lao"
 ],
 "Lucha y suelo": [
  "Judo",
  "Jiu-jitsu brasileño (BJJ)",
  "BJJ No-Gi",
  "Ju-jitsu",
  "Ju-jitsu Fighting",
  "Ju-jitsu Duo",
  "Grappling",
  "Lucha libre olímpica",
  "Lucha grecorromana",
  "Lucha de playa",
  "Catch wrestling",
  "Sambo deportivo",
  "Sambo de combate",
  "Sumo",
  "Lucha canaria",
  "Lucha leonesa",
  "Bökh",
  "Ssireum",
  "Kurash",
  "Alysh",
  "Pahlavani",
  "Pehlwani",
  "Shuai Jiao"
 ],
 "Combate mixto": [
  "MMA",
  "Pankration",
  "Kudo",
  "Shoot boxing",
  "Shoot wrestling",
  "Vale Tudo"
 ],
 "Japón y Corea": [
  "Karate",
  "Karate Shotokan",
  "Karate Goju-ryu",
  "Karate Shito-ryu",
  "Karate Wado-ryu",
  "Karate Kyokushin",
  "Kumite",
  "Kata",
  "Taekwondo",
  "Taekwondo WT",
  "Taekwondo ITF",
  "Poomsae",
  "Hapkido",
  "Tang Soo Do",
  "Taekkyeon",
  "Aikido",
  "Aikijujutsu",
  "Jujutsu japonés",
  "Kempo / Kenpo",
  "Shorinji Kempo",
  "Ninjutsu",
  "Kendo",
  "Iaido",
  "Jodo",
  "Naginata",
  "Kobudo",
  "Kyudo"
 ],
 "China y Sudeste Asiático": [
  "Wushu",
  "Wushu Taolu",
  "Kung Fu",
  "Shaolin Kung Fu",
  "Wing Chun",
  "Tai Chi",
  "Tuishou",
  "Bajiquan",
  "Baguazhang",
  "Xingyiquan",
  "Hung Gar",
  "Choy Li Fut",
  "Jeet Kune Do",
  "Pencak Silat",
  "Arnis / Eskrima / Kali",
  "Bokator",
  "Vovinam",
  "Viet Vo Dao",
  "Muay Boran",
  "Krabi Krabong",
  "Bando",
  "Thaing"
 ],
 "Tradicionales y otras": [
  "Capoeira",
  "Krav Maga",
  "Systema",
  "Defendo",
  "Dambe",
  "Laamb",
  "Glima",
  "Malla-yuddha",
  "Kalaripayattu",
  "Silambam",
  "Gatka",
  "Esgrima histórica (HEMA)",
  "Esgrima deportiva",
  "Buhurt",
  "Juego del palo canario"
 ]
});
export const SPORT_DISCIPLINES=Object.freeze(Object.values(DISCIPLINE_GROUPS).flat());
export const SPORT_POPULAR=Object.freeze(['Boxeo','Kickboxing','Muay Thai','MMA','Jiu-jitsu brasileño (BJJ)','Karate','Judo','Taekwondo']);
const synonyms={"bjj":"Jiu-jitsu brasileño (BJJ)","jiu jitsu brasileno":"Jiu-jitsu brasileño (BJJ)","jiu jitsu brasileno bjj":"Jiu-jitsu brasileño (BJJ)","brazilian jiu jitsu":"Jiu-jitsu brasileño (BJJ)","brazilian jiu jitsu bjj":"Jiu-jitsu brasileño (BJJ)","jiu jitsu":"Ju-jitsu","no gi":"BJJ No-Gi","muaythai":"Muay Thai","thai boxing":"Muay Thai","sanda sanshou":"Sanda","sanshou":"Sanda","mixed martial arts":"MMA","artes marciales mixtas":"MMA","freestyle wrestling":"Lucha libre olímpica","greco roman wrestling":"Lucha grecorromana","eskrima":"Arnis / Eskrima / Kali","arnis":"Arnis / Eskrima / Kali","kali":"Arnis / Eskrima / Kali","hema":"Esgrima histórica (HEMA)","combat sambo":"Sambo de combate","sport sambo":"Sambo deportivo","tkd":"Taekwondo","taekwondo wtf":"Taekwondo WT","savate boxe francaise":"Savate","kenpo":"Kempo / Kenpo","kempo":"Kempo / Kenpo","k 1":"K-1"};
export const foldSport=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const byKey=new Map(SPORT_DISCIPLINES.map(d=>[foldSport(d),d]));
export function disciplineName(value){const raw=String(value??'').trim();const key=foldSport(raw);return raw?(synonyms[key]||byKey.get(key)||raw.slice(0,80)):'';}
export function disciplineList(input){
 const list=String(input??'').split(/[;,\n]/).map(disciplineName).filter(Boolean);
 return [...new Map(list.map(d=>[foldSport(d),d])).values()].slice(0,12);
}
export function countryOptions(locale='es'){
 let names;try{names=new Intl.DisplayNames([locale],{type:'region'});}catch{names=new Intl.DisplayNames(['es'],{type:'region'});}
 return SPORT_COUNTRIES.map(value=>({value,label:names.of(value)||value})).sort((a,b)=>a.label.localeCompare(b.label,locale));
}
export function sportCountry(value,locale='es'){return value&&SPORT_COUNTRIES.includes(value)?countryOptions(locale).find(x=>x.value===value)?.label||value:'';}
