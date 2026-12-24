import {getLocale} from './index.js';
const translations=Object.freeze({
 es:['Mostrar perfil públicamente','No tienes permiso para editar este club.','Ha cambiado tu sesión.'],
 en:['Show profile publicly','You do not have permission to edit this club.','Your session has changed.'],
 fr:['Afficher le profil publiquement','Vous n’êtes pas autorisé à modifier ce club.','Votre session a changé.'],
 pt:['Mostrar perfil publicamente','Não tem autorização para editar este clube.','A sua sessão mudou.'],
 it:['Mostra il profilo pubblicamente','Non hai il permesso di modificare questo club.','La tua sessione è cambiata.'],
 de:['Profil öffentlich anzeigen','Du darfst diesen Verein nicht bearbeiten.','Deine Sitzung hat sich geändert.'],
 th:['แสดงโปรไฟล์ต่อสาธารณะ','คุณไม่มีสิทธิ์แก้ไขสโมสรนี้','เซสชันของคุณเปลี่ยนไปแล้ว'],
 fil:['Ipakita ang profile sa publiko','Wala kang pahintulot na i-edit ang club na ito.','Nagbago ang iyong session.']
});
const keys=['visible','denied','sessionChanged'];
export const profileEditorCopy=key=>(translations[getLocale().split('-')[0]]||translations.en)[keys.indexOf(key)]||key;
