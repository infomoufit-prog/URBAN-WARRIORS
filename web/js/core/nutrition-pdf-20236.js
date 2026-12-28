import {nutritionCopy as C} from '../i18n/nutrition-copy-20236.js';
import {getLocale} from '../i18n/index.js';
import {financePdf} from './private-finance-pdf.js';
import {nutritionDate,nutritionSummary,nutritionReportRows,nutritionNumber} from './nutrition-model-20236.js';
export async function nutritionReportPdf(report,locale=getLocale()){
 const L=k=>C(k,locale),V=x=>nutritionNumber(x,locale),D=x=>nutritionDate(x,locale),s=nutritionSummary(report);
 return financePdf({title:L('report')+' · '+L('title'),subtitle:[report.subject_name,report.label,D(report.date_from)+' – '+D(report.date_to)].filter(Boolean).join(' · '),notice:L('private')+' · '+L('copyWarning'),provenance:L('notice')+' '+L('scheduled')+' '+L('actualWeights')+' '+L('weightPrivacy'),
 summary:[[L('mealCount'),V(s.meals)],[L('trainingCount'),V(s.training)],[L('attendanceCount'),V(s.attendance)],[L('personalWeight'),V(s.personalWeights)],[L('weightCount'),V(s.weights)]],
 sections:[{title:L('scopeLabel'),fields:[[L('period'),D(report.date_from)+' – '+D(report.date_to)],[L('preparation'),report.label],[L('weight'),s.weights?L('actualWeights'):L('noWeights')]]}],
 bars:s.trainingDays.map(([day,minutes])=>[L('chart')+' · '+D(day),minutes,V(minutes)+' min']),
 tableHeaders:[L('date'),L('source'),L('activity'),L('details')],tableKeys:[17,25,26,32],
 rows:nutritionReportRows(report,locale).length?nutritionReportRows(report,locale):[['—',L('noData'),'—','—']]
 });
}
