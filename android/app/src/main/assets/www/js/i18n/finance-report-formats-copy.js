import {getLocale} from './index.js';
const locales=['es','en','fr','pt','it','de','fil','th'];
const entries={
 executive:['Resumen ejecutivo','Executive summary','Résumé exécutif','Resumo executivo','Sintesi esecutiva','Managementübersicht','Buod para sa pamamahala','สรุปสำหรับผู้บริหาร'],
 detailed:['Informe detallado','Detailed report','Rapport détaillé','Relatório detalhado','Rapporto dettagliato','Detailbericht','Detalyadong ulat','รายงานโดยละเอียด'],
 format:['Formato del informe','Report format','Format du rapport','Formato do relatório','Formato del rapporto','Berichtsformat','Format ng ulat','รูปแบบรายงาน'],
 formatNotice:['Ambos formatos usan el mismo registro histórico.','Both formats use the same historical record.','Les deux formats utilisent le même enregistrement historique.','Ambos os formatos usam o mesmo registo histórico.','Entrambi i formati usano lo stesso record storico.','Beide Formate verwenden denselben historischen Datensatz.','Parehong format ang gumagamit ng iisang tala ng kasaysayan.','ทั้งสองรูปแบบใช้ข้อมูลย้อนหลังชุดเดียวกัน'],
 executiveScope:['Indicadores y gráficos agregados, sin detalle individual.','Aggregate indicators and charts, without individual details.','Indicateurs et graphiques agrégés, sans détails individuels.','Indicadores e gráficos agregados, sem detalhes individuais.','Indicatori e grafici aggregati, senza dettagli individuali.','Aggregierte Kennzahlen und Grafiken ohne Einzeldetails.','Pinagsamang sukatan at tsart, walang indibidwal na detalye.','ตัวชี้วัดและกราฟรวมโดยไม่มีรายละเอียดรายบุคคล'],
 executiveExpenses:['Resumen del periodo, sin facturas individuales.','Period summary, without individual invoices.','Résumé de la période, sans factures individuelles.','Resumo do período, sem faturas individuais.','Sintesi del periodo, senza fatture individuali.','Zeitraumübersicht ohne Einzelrechnungen.','Buod ng panahon, walang indibidwal na invoice.','สรุปช่วงเวลาโดยไม่มีใบแจ้งหนี้รายรายการ'],
 generated:['Generado','Generated','Généré','Gerado','Generato','Erstellt','Nabuo','สร้างแล้ว'],
 collected:['Cobrado','Collected','Encaissé','Recebido','Incassato','Eingegangen','Nakolekta','รับชำระแล้ว'],
 pending:['Saldo pendiente','Outstanding balance','Solde restant','Saldo pendente','Saldo residuo','Offener Saldo','Natitirang balanse','ยอดคงค้าง'],
 overdue:['Saldo vencido','Overdue balance','Solde échu','Saldo vencido','Saldo scaduto','Überfälliger Saldo','Nag-expire na balanse','ยอดเกินกำหนด'],
 ratio:['Porcentaje de cobro','Collection percentage','Taux d’encaissement','Percentagem de cobrança','Percentuale di incasso','Zahlungsquote','Porsiyento ng koleksiyon','ร้อยละการรับชำระ'],
 members:['Alumnos con saldo pendiente','Students with outstanding balance','Élèves avec solde restant','Alunos com saldo pendente','Allievi con saldo residuo','Schüler mit offenem Saldo','Mga mag-aaral na may natitirang balanse','นักเรียนที่มียอดคงค้าง'],
 version:['Versión','Version','Version','Versão','Versione','Version','Bersyon','เวอร์ชัน'],
 period:['Periodo','Period','Période','Período','Periodo','Zeitraum','Panahon','ช่วงเวลา'],
 records:['Registros','Records','Enregistrements','Registos','Registrazioni','Datensätze','Mga tala','รายการ'],
 filters:['Filtros','Filters','Filtres','Filtros','Filtri','Filter','Mga filter','ตัวกรอง'],
 privateReport:['Informe privado de gestión','Private management report','Rapport de gestion privé','Relatório privado de gestão','Rapporto di gestione privato','Privater Verwaltungsbericht','Pribadong ulat sa pamamahala','รายงานการจัดการส่วนตัว'],
 noChange:['Datos históricos; no se han modificado los movimientos.','Historical data; transactions have not changed.','Données historiques ; les mouvements n’ont pas été modifiés.','Dados históricos; os movimentos não foram alterados.','Dati storici; i movimenti non sono stati modificati.','Historische Daten; Buchungen wurden nicht geändert.','Makasaysayang datos; hindi binago ang mga transaksyon.','ข้อมูลย้อนหลัง ไม่มีการแก้ไขรายการ'],
};
export function financeReportFormatCopy(k,locale=getLocale()){const i=locales.indexOf(String(locale).toLowerCase().split('-')[0]);return entries[k]?.[i<0?1:i]??k;}
