import { getLocale } from './index.js';
const keys=['quick','spaces','createCharge','manageCharges','demo','discover'];
const copies={
 es:['Accesos rápidos','Mis espacios','Crear cobro','Gestionar cobros','Vista de ejemplo · Datos ficticios','Oportunidades y Directorio deportivo'],
 en:['Quick actions','My spaces','Create a charge','Manage charges','Demo view · Fictional data','Opportunities and Sports Directory'],
 fr:['Accès rapides','Mes espaces','Créer un montant à encaisser','Gérer les encaissements','Vue de démonstration · Données fictives','Opportunités et annuaire sportif'],
 pt:['Acessos rápidos','Os meus espaços','Criar cobrança','Gerir cobranças','Demonstração · Dados fictícios','Oportunidades e diretório desportivo'],
 it:['Accessi rapidi','I miei spazi','Crea addebito','Gestisci gli incassi','Anteprima · Dati fittizi','Opportunità e directory sportiva'],
 de:['Schnellzugriff','Meine Bereiche','Forderung erstellen','Forderungen verwalten','Demoansicht · Fiktive Daten','Möglichkeiten und Sportverzeichnis'],
 th:['ทางลัด','พื้นที่ของฉัน','สร้างรายการเรียกเก็บเงิน','จัดการรายการเรียกเก็บเงิน','ตัวอย่าง · ข้อมูลสมมติ','โอกาสและทำเนียบนักกีฬา'],
 fil:['Mga shortcut','Mga workspace ko','Gumawa ng singil','Pamahalaan ang mga singil','Demo · Kathang-isip na datos','Mga oportunidad at talaan ng mga atleta']
};
export const accessCopy=(key)=>(copies[getLocale()]||copies.es)[keys.indexOf(key)]||'';
