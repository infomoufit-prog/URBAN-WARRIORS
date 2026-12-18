import {getLocale} from './index.js';

const EXPLORE_SIGNIN_COPY={
  es:['Descubrir','Entra para buscar peleadores y consultar carnets.','Entra para consultar los eventos y participar.'],
  ca:['Descobrir','Accedeix per cercar lluitadors i consultar carnets.','Accedeix per consultar els esdeveniments i participar-hi.'],
  en:['Discover','Sign in to find fighters and view sports cards.','Sign in to browse events and take part.'],
  fr:['Découvrir','Connectez-vous pour trouver des combattants et leurs fiches.','Connectez-vous pour consulter les événements et y participer.'],
  de:['Entdecken','Melde dich an, um Kämpfer und Sportprofile zu finden.','Melde dich an, um Veranstaltungen zu sehen und teilzunehmen.'],
  it:['Scopri','Accedi per trovare atleti e consultare le schede.','Accedi per vedere gli eventi e partecipare.'],
  pt:['Descobrir','Inicia sessão para encontrar lutadores e consultar fichas.','Inicia sessão para ver eventos e participar.'],
  fil:['Tumuklas','Mag-sign in para makahanap ng mga atleta at sports card.','Mag-sign in para tingnan at salihan ang mga event.'],
  th:['ค้นหา','เข้าสู่ระบบเพื่อค้นหานักสู้และดูประวัตินักกีฬา','เข้าสู่ระบบเพื่อดูกิจกรรมและเข้าร่วม']
};
export const exploreSignInCopy=()=>EXPLORE_SIGNIN_COPY[getLocale().split('-')[0]]||EXPLORE_SIGNIN_COPY.en;
