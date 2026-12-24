import {getLocale} from './index.js';
const COPY={
 es:['Código del equipo','Compártelo exclusivamente con personas autorizadas. Cambiarlo invalida el anterior.','Mostrar código','Código general'],
 en:['Team code','Share only with authorized people. Changing it invalidates the previous code.','Show code','General code'],
 fr:['Code de l’équipe','Partagez-le uniquement avec les personnes autorisées. Le modifier invalide le précédent.','Afficher le code','Code général'],
 pt:['Código da equipa','Partilhe apenas com pessoas autorizadas. Alterá-lo invalida o anterior.','Mostrar código','Código geral'],
 it:['Codice del team','Condividilo solo con le persone autorizzate. La modifica invalida il codice precedente.','Mostra codice','Codice generale'],
 de:['Teamcode','Nur mit berechtigten Personen teilen. Eine Änderung macht den alten Code ungültig.','Code anzeigen','Allgemeiner Code'],
 th:['รหัสทีม','แชร์เฉพาะกับผู้ที่ได้รับอนุญาต การเปลี่ยนรหัสจะทำให้รหัสเดิมใช้ไม่ได้','แสดงรหัส','รหัสทั่วไป'],
 fil:['Code ng team','Ibahagi lamang sa awtorisadong tao. Kapag binago, mawawalan ng bisa ang dating code.','Ipakita ang code','Pangkalahatang code']
};export const chusAdminCopy=i=>(COPY[getLocale()]||COPY.es)[i];
