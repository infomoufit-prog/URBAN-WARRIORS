import {getLocale} from './index.js';
const labels={
 es:['Conoce Kombax','Vídeo de presentación','Reproducir','Pausar','Activar sonido','Silenciar','No se pudo reproducir el vídeo. Puedes reintentarlo.'],
 ca:['Coneix Kombax','Vídeo de presentació','Reprodueix','Pausa','Activa el so','Silencia','No s’ha pogut reproduir el vídeo. Torna-ho a provar.'],
 en:['Meet Kombax','Introductory video','Play','Pause','Enable sound','Mute','Unable to play the video. Try again.'],
 fr:['Découvrez Kombax','Vidéo de présentation','Lire','Pause','Activer le son','Couper le son','Impossible de lire la vidéo. Réessayez.'],
 de:['Kombax kennenlernen','Einführungsvideo','Abspielen','Pause','Ton einschalten','Stummschalten','Das Video konnte nicht abgespielt werden. Erneut versuchen.'],
 it:['Scopri Kombax','Video di presentazione','Riproduci','Pausa','Attiva audio','Disattiva audio','Impossibile riprodurre il video. Riprova.'],
 pt:['Conhece a Kombax','Vídeo de apresentação','Reproduzir','Pausar','Ativar som','Silenciar','Não foi possível reproduzir o vídeo. Tenta novamente.'],
 fil:['Kilalanin ang Kombax','Panimulang video','I-play','I-pause','I-on ang tunog','I-mute','Hindi ma-play ang video. Subukan muli.'],
 th:['รู้จัก Kombax','วิดีโอแนะนำ','เล่น','หยุดชั่วคราว','เปิดเสียง','ปิดเสียง','ไม่สามารถเล่นวิดีโอได้ โปรดลองอีกครั้ง']
};
export const introVideoCopy=()=>labels[getLocale().split('-')[0]]||labels.en;
