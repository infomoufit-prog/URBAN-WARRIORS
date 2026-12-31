import {validTimerConfig} from './round-timer.js';
const sounds=['silent','bell','whistle','tone','applause'],keys=(x,list)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===list.slice().sort().join(',');
export function normalizeClassTimerPreset(p){
 if(!keys(p,['version','mode','rounds','work','rest','warmup','sound','audio'])||p.version!==1||!['intervals','stopwatch'].includes(p.mode)||!validTimerConfig(p)||!Number.isInteger(p.warmup)||typeof p.sound!=='boolean'||!keys(p.audio,['work','rest','finish','volume','countdown','vibration'])||!['work','rest','finish'].every(k=>sounds.includes(p.audio[k]))||!Number.isInteger(p.audio.volume)||p.audio.volume<0||p.audio.volume>100||typeof p.audio.countdown!=='boolean'||typeof p.audio.vibration!=='boolean')return null;
 return {version:1,mode:p.mode,rounds:p.rounds,work:p.work,rest:p.rest,warmup:p.warmup,sound:p.sound,audio:{work:p.audio.work,rest:p.audio.rest,finish:p.audio.finish,volume:p.audio.volume,countdown:p.audio.countdown,vibration:p.audio.vibration}};
}

export function routineGuideIntent(text,{fileSelected=false}={}){const q=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();return !fileSelected&&/\b(?:rutina|routine)\b/.test(q)&&/\b(?:temporizador|cronometro|timer|intervalos)\b/.test(q)&&/\b(?:clase|sesion|class|session)\b/.test(q)&&!/\b(?:(?:crea\w*|programa\w*|edita\w*) (?:un |una )?(?:clase|sesion)|y luego|despues|tambien|no quiero)\b/.test(q);}
