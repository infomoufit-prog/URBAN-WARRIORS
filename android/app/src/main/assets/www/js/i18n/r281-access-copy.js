import { getLocale } from './index.js';
const keys=['quick','spaces','createCharge','manageCharges','demo','discover','newStudent','takeAttendance','validatePayments','newCommunication'];
const copies={
 es:['Accesos rápidos','Mis espacios','Crear cobro','Gestionar cobros','Vista de ejemplo · Datos ficticios','Oportunidades y Directorio deportivo','Dar de alta un alumno','Pasar lista','Validar pagos pendientes','Crear comunicación'],
 en:['Quick actions','My spaces','Create a charge','Manage charges','Demo view · Fictional data','Opportunities and Sports Directory','Add a student','Take attendance','Validate pending payments','Create communication'],
 fr:['Accès rapides','Mes espaces','Créer un montant à encaisser','Gérer les encaissements','Vue de démonstration · Données fictives','Opportunités et annuaire sportif','Inscrire un élève','Faire l’appel','Valider les paiements en attente','Créer une communication'],
 pt:['Acessos rápidos','Os meus espaços','Criar cobrança','Gerir cobranças','Demonstração · Dados fictícios','Oportunidades e diretório desportivo','Registar aluno','Registar presenças','Validar pagamentos pendentes','Criar comunicação'],
 it:['Accessi rapidi','I miei spazi','Crea addebito','Gestisci gli incassi','Anteprima · Dati fittizi','Opportunità e directory sportiva','Iscrivi allievo','Registra presenze','Convalida pagamenti in attesa','Crea comunicazione'],
 de:['Schnellzugriff','Meine Bereiche','Forderung erstellen','Forderungen verwalten','Demoansicht · Fiktive Daten','Möglichkeiten und Sportverzeichnis','Schüler aufnehmen','Anwesenheit erfassen','Offene Zahlungen prüfen','Mitteilung erstellen'],
 th:['ทางลัด','พื้นที่ของฉัน','สร้างรายการเรียกเก็บเงิน','จัดการรายการเรียกเก็บเงิน','ตัวอย่าง · ข้อมูลสมมติ','โอกาสและทำเนียบนักกีฬา','เพิ่มนักเรียน','บันทึกการเข้าเรียน','ตรวจสอบการชำระเงินที่รอตรวจสอบ','สร้างประกาศ'],
 fil:['Mga shortcut','Mga workspace ko','Gumawa ng singil','Pamahalaan ang mga singil','Demo · Kathang-isip na datos','Mga oportunidad at talaan ng mga atleta','Magdagdag ng mag-aaral','Magtala ng pagdalo','Suriin ang nakabinbing bayad','Gumawa ng abiso']
};
export const accessCopy=(key)=>(copies[getLocale()]||copies.es)[keys.indexOf(key)]||'';
