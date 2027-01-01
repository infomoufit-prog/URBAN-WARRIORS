// Original CEO-supplied WAVs; legacy IDs preserve existing saved timer settings.
export const trainingSoundFiles=Object.freeze({
 bell:'campana-ring.wav',
 tone:'bocina.wav',
 gong:'gong.wav',
 whistle:'silbato.wav',
 countdownSample:'cuenta-atras.wav',
 applause:'final.wav'
});
const labels={
 es:['Campana de ring','Bocina','Gong','Silbato','Cuenta atrás','Final de entrenamiento'],
 ca:['Campana de ring','Botzina','Gong','Xiulet','Compte enrere','Final de l’entrenament'],
 en:['Ring bell','Horn','Gong','Whistle','Countdown','Workout finish'],
 fr:['Cloche de ring','Klaxon','Gong','Sifflet','Compte à rebours','Fin de séance'],
 pt:['Campainha de ringue','Buzina','Gongo','Apito','Contagem decrescente','Fim do treino'],
 it:['Campana da ring','Sirena','Gong','Fischietto','Conto alla rovescia','Fine allenamento'],
 de:['Ringglocke','Hupe','Gong','Pfeife','Countdown','Trainingsende'],
 th:['ระฆังเวที','แตร','ฆ้อง','นกหวีด','นับถอยหลัง','จบการฝึก'],
 fil:['Kampana ng ring','Busina','Gong','Pito','Countdown','Tapos na ang pagsasanay']
};
export function trainingSampleLabel(effect,locale='en'){
 const row=labels[String(locale).split('-')[0]]||labels.en;
 return row[Object.keys(trainingSoundFiles).indexOf(effect)]||effect;
}
