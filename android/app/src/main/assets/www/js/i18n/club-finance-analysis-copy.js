import {getLocale} from './index.js';
const keys=['title','subtitle','noData','ratio','generated','collected','pending','order','chrono','low','high','unknown'];
const text={
 es:['Mapa de análisis mensual','Compara la relación cobrado/generado y selecciona un mes para revisar sus cargos.','Sin datos mensuales en el filtro actual.','Cobrado / generado','Generado','Cobrado','Pendiente','Ordenar','Cronológico','Menor proporción cobrada','Mayor saldo pendiente','No disponible'],
 en:['Monthly analysis map','Compare collected/generated and select a month to inspect its charges.','No monthly data for the current filter.','Collected / generated','Generated','Collected','Pending','Sort','Chronological','Lowest collection ratio','Highest pending balance','Unavailable'],
 fr:['Carte d’analyse mensuelle','Comparez encaissé/généré et sélectionnez un mois pour examiner les charges.','Aucune donnée mensuelle dans le filtre actuel.','Encaissé / généré','Généré','Encaissé','En attente','Trier','Chronologique','Taux encaissé le plus faible','Solde dû le plus élevé','Indisponible'],
 pt:['Mapa de análise mensal','Compare recebido/gerado e selecione um mês para rever os encargos.','Sem dados mensais no filtro atual.','Recebido / gerado','Gerado','Recebido','Pendente','Ordenar','Cronológico','Menor proporção recebida','Maior saldo pendente','Indisponível'],
 it:['Mappa di analisi mensile','Confronta incassato/generato e seleziona un mese per esaminare gli addebiti.','Nessun dato mensile nel filtro attuale.','Incassato / generato','Generato','Incassato','In sospeso','Ordina','Cronologico','Percentuale incassata più bassa','Saldo in sospeso più alto','Indisponibile'],
 de:['Monatliche Analysekarte','Vergleichen Sie Eingezogen/Erzeugt und wählen Sie einen Monat zur Prüfung der Posten.','Keine Monatsdaten im aktuellen Filter.','Eingezogen / erzeugt','Erzeugt','Eingezogen','Ausstehend','Sortieren','Chronologisch','Niedrigste Einzugsquote','Höchster offener Saldo','Nicht verfügbar'],
 th:['แผนที่วิเคราะห์รายเดือน','เปรียบเทียบยอดที่รับ/สร้างและเลือกเดือนเพื่อดูรายการ','ไม่มีข้อมูลรายเดือนในตัวกรองนี้','ยอดรับ / ยอดสร้าง','ยอดสร้าง','ยอดรับ','ค้างชำระ','เรียง','ตามเวลา','อัตรารับต่ำสุด','ยอดค้างสูงสุด','ไม่พร้อมใช้งาน'],
 fil:['Mapa ng buwanang pagsusuri','Ihambing ang nakolekta/nabuo at pumili ng buwan para suriin ang singil.','Walang buwanang datos sa kasalukuyang filter.','Nakolekta / nabuo','Nabuo','Nakolekta','Nakabinbin','Ayusin','Ayon sa petsa','Pinakamababang ratio ng koleksyon','Pinakamataas na nakabinbing balanse','Hindi available']
};
export const clubFinanceAnalysisCopy=(key,locale=getLocale())=>(text[locale]||text.es)[keys.indexOf(key)]||'';
export const clubFinanceAnalysisKeys=Object.freeze(keys);
