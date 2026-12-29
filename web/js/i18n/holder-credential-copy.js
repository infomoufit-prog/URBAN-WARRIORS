import {getLocale} from './index.js';
const rows={
 es:['Mis carnets y acreditaciones','Ficha deportiva','Consulta privada · solo lectura','Ver en Descubrir','No disponible','Abrir ficha','Carnet del club','Carnet federativo'],
 ca:['Els meus carnets i acreditacions','Fitxa esportiva','Consulta privada · només lectura','Veure a Descobrir','No disponible','Obrir fitxa','Carnet del club','Carnet federatiu'],
 en:['My cards and credentials','Sports record','Private view · read only','View in Discover','Unavailable','Open record','Club card','Federation card'],
 fr:['Mes cartes et accréditations','Fiche sportive','Consultation privée · lecture seule','Voir dans Découvrir','Indisponible','Ouvrir la fiche','Carte du club','Carte fédérale'],
 it:['Le mie tessere e credenziali','Scheda sportiva','Consultazione privata · sola lettura','Vedi in Scopri','Non disponibile','Apri scheda','Tessera del club','Tessera federale'],
 pt:['Os meus cartões e credenciais','Ficha desportiva','Consulta privada · só leitura','Ver em Descobrir','Indisponível','Abrir ficha','Cartão do clube','Cartão federativo'],
 de:['Meine Ausweise und Nachweise','Sportakte','Privat · nur lesbar','In Entdecken ansehen','Nicht verfügbar','Akte öffnen','Vereinsausweis','Verbandsausweis'],
 th:['บัตรและเอกสารรับรองของฉัน','ข้อมูลกีฬา','ข้อมูลส่วนตัว · อ่านอย่างเดียว','ดูในค้นพบ','ไม่พร้อมใช้งาน','เปิดข้อมูล','บัตรสโมสร','บัตรสหพันธ์'],
 fil:['Mga card at kredensyal ko','Talaan ng palakasan','Pribado · basahin lamang','Tingnan sa Discover','Hindi available','Buksan ang talaan','Card ng club','Card ng pederasyon']};
export const holderCredentialCopy=i=>(rows[getLocale()]||rows.es)[i];
