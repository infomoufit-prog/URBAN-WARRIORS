import {getLocale} from './index.js';
const COPY=Object.freeze({
 es:['Gestionar identidad','Documentación personal · No concede permisos federativos a la identidad activa.'],
 en:['Manage identity','Personal documentation · Does not grant federation permissions to the active identity.'],
 fr:['Gérer l’identité','Documents personnels · N’accorde aucun droit fédératif à l’identité active.'],
 pt:['Gerir identidade','Documentação pessoal · Não concede permissões federativas à identidade ativa.'],
 it:['Gestisci identità','Documentazione personale · Non concede permessi federali all’identità attiva.'],
 de:['Identität verwalten','Persönliche Dokumentation · Erteilt der aktiven Identität keine Verbandsberechtigungen.'],
 th:['จัดการตัวตน','เอกสารส่วนบุคคล · ไม่มอบสิทธิ์ของสหพันธ์แก่ตัวตนที่ใช้งานอยู่'],
 fil:['Pamahalaan ang pagkakakilanlan','Personal na dokumentasyon · Hindi nagbibigay ng pahintulot sa pederasyon sa aktibong pagkakakilanlan.']
});
export const managedHomeCopy=(key,locale=getLocale())=>(COPY[locale]||COPY.es)[key==='accountLicensesNote'?1:0];
