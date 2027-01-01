import {getLocale} from './index.js';
const keys=['roundDuration','startCue','finishCue','doubleBell','warmupPhase','workPhase','competition'];
const rows={
 es:['Duración del asalto (mm:ss)','Inicio del asalto','Fin del combate','Doble campana','Calentamiento','Asalto en curso','Competición'],
 en:['Round length (mm:ss)','Round start','Bout finish','Double bell','Warm-up','Round in progress','Competition'],
 fr:['Durée du round (mm:ss)','Début du round','Fin du combat','Double cloche','Échauffement','Round en cours','Compétition'],
 pt:['Duração da ronda (mm:ss)','Início da ronda','Fim do combate','Dupla campainha','Aquecimento','Ronda em curso','Competição'],
 it:['Durata ripresa (mm:ss)','Inizio ripresa','Fine incontro','Doppia campana','Riscaldamento','Ripresa in corso','Competizione'],
 de:['Rundendauer (mm:ss)','Rundenbeginn','Kampfende','Doppelgong','Aufwärmen','Laufende Runde','Wettkampf'],
 th:['ระยะเวลาต่อยก (mm:ss)','เริ่มยก','จบการแข่งขัน','เสียงระฆังคู่','อบอุ่นร่างกาย','กำลังแข่งขันยกนี้','การแข่งขัน'],
 fil:['Tagal ng round (mm:ss)','Simula ng round','Tapos ng laban','Dobleng kampana','Warm-up','Kasalukuyang round','Kompetisyon']};
export const competitionTimerCopy=(key,locale=getLocale())=>(rows[String(locale).split('-')[0]]||rows.en)[keys.indexOf(key)]||key;
