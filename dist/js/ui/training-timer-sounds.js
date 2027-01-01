// Original CEO-supplied WAVs; legacy IDs preserve existing saved timer settings.
export const trainingSoundFiles=Object.freeze({
 bell:'campana-ring.wav',
 tone:'bocina.wav',
 gong:'gong.wav',
 whistle:'silbato.wav',
 countdownSample:'cuenta-atras.wav',
 applause:'final.wav'
});
import {trainingSoundLabels as labels} from '../i18n/training-arena-copy.js';
export function trainingSampleLabel(effect,locale='en'){
 const row=labels[String(locale).split('-')[0]]||labels.en;
 return row[Object.keys(trainingSoundFiles).indexOf(effect)]||effect;
}
