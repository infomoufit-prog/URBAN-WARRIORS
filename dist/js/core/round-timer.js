// Local elapsed-time model only. No account data, network calls or official results.
export const TIMER_PRESETS=Object.freeze({rounds:Object.freeze({rounds:3,work:180,rest:60}),tabata:Object.freeze({rounds:8,work:20,rest:10}),custom:Object.freeze({rounds:5,work:60,rest:30})});
function integer(value,min,max){return Number.isInteger(value)&&value>=min&&value<=max;}
export function validTimerConfig(value){return Boolean(value&&integer(value.rounds,1,99)&&integer(value.work,1,3600)&&integer(value.rest,0,1800)&&(value.warmup===undefined||integer(value.warmup,0,900)));}
export const timerTotal=config=>validTimerConfig(config)?((config.warmup||0)+config.rounds*config.work+(config.rounds-1)*config.rest)*1000:0;
export function timerPosition(config,elapsed){if(!validTimerConfig(config))throw Error('INVALID_TIMER_CONFIG');const total=timerTotal(config),time=Math.max(0,Number(elapsed)||0),work=config.work*1000,rest=config.rest*1000;if(time>=total)return {phase:'complete',round:config.rounds,remaining:0,duration:work,elapsed:total,total};const warmup=(config.warmup||0)*1000;if(time<warmup)return {phase:'warmup',round:1,remaining:warmup-time,duration:warmup,elapsed:time,total};const adjusted=time-warmup,cycle=work+rest,index=Math.floor(adjusted/cycle),within=adjusted-index*cycle,phase=within<work?'work':'rest';return {phase,round:index+1,remaining:phase==='work'?work-within:cycle-within,duration:phase==='work'?work:rest,elapsed:time,total};}
export function createRoundTimer(initial=TIMER_PRESETS.rounds,{now=()=>performance.now()}={}){
 if(!validTimerConfig(initial))throw Error('INVALID_TIMER_CONFIG');let config={...initial},elapsed=0,anchor=0,status='idle';
 function current(){const raw=status==='running'?elapsed+Math.max(0,now()-anchor):elapsed,pos=timerPosition(config,raw);if(pos.phase==='complete'){status='complete';elapsed=pos.total;}return {...pos,status,config:{...config}};}
 return {snapshot:current,start(){const s=current();if(s.status==='idle'||s.status==='paused'){anchor=now();status='running';}return current();},pause(){const s=current();if(s.status==='running'){elapsed=s.elapsed;status='paused';}return current();},reset(){elapsed=0;anchor=0;status='idle';return current();},configure(next){if(!validTimerConfig(next)||current().status!=='idle')return false;config={...next};return true;}};
}
export function formatTimerTime(ms){const n=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');}

export function createStopwatch({now=()=>performance.now()}={}){let elapsed=0,anchor=0,status='idle'; const snapshot=()=>({status,elapsed:status==='running'?elapsed+Math.max(0,now()-anchor):elapsed});return {snapshot,start(){if(status!=='running'){anchor=now();status='running';}return snapshot();},pause(){if(status==='running'){elapsed=snapshot().elapsed;status='paused';}return snapshot();},reset(){elapsed=0;anchor=0;status='idle';return snapshot();}};}

// Unambiguous local timer requests only; never consume a compound mutation.
export function timerGuideRequest(text){
 const q=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 if(!/\b(?:temporizador|cronometro|tabatas?|mesa de combate|timer)\b/.test(q)||/\b(?:deuda|cargo|cobro|alumno|factura|publica\w*|resultado|acta|elimina\w*|borra\w*|y luego|despues|tambien|oficial|no abras|no quiero|no uses|never|do not)\b/.test(q))return null;
 if(/\b(?:crea\w*|programa\w*|edita\w*|registra\w*|inscrib\w*|organiza\w*|create|schedule|register)\s+(?:(?:un|una|el|la|otro|otra|nuevo|nueva|mi|mis|the|a)\s+){0,3}(?:clases?|eventos?|sesion(?:es)?|asistencia|class|event|session)\b/.test(q))return null;
 const explicit=/^(?:abre|abrir|quiero abrir|prepara|configura|usar|inicia|quiero usar)\b/.test(q),mode=/\b(?:cronometro|stopwatch)\b/.test(q)?'stopwatch':'intervals',tabata=/\btabata\b/.test(q);
 const rounds=q.match(/\b(\d{1,3})\s*(?:asaltos?|rondas?|series|rounds?)\b/);
 const duration=(labels)=>{const m=q.match(new RegExp('(?:^|\\s)(\\d{1,2}:\\d{2}|\\d{1,4})\\s*(minutos?|segundos?|minutes?|seconds?|s|m)?\\s*(?:de\\s*)?(?:'+labels+')\\b'));if(!m)return null;return parseTimerDuration(m[1])*(m[2]?.startsWith('m')?60:1);};
 const work=duration('trabajo|asalto|ronda|work'),rest=duration('descanso|pausa|rest'),warmup=duration('calentamiento|warm[ -]?up');
 let config=tabata?{...TIMER_PRESETS.tabata}:null,needsValues=false;
 if(mode==='intervals'&&(rounds||work!==null||rest!==null||warmup!==null)){const value={rounds:rounds?Number(rounds[1]):config?.rounds,work:work??config?.work,rest:rest??config?.rest,...(warmup===null?{}:{warmup})};if(validTimerConfig(value))config=value;else{config=null;needsValues=true;}}
 return {explicit,kind:/\bmesa de combate\b/.test(q)?'free':'freeTraining',mode,config,needsValues};
}
export function timerGuideRoute(context={}){if(context.kind==='club'&&context.role==='monitor')return 'monitorGuide';if(context.kind==='club'&&['direccion','coordinacion','secretaria'].includes(context.role))return 'clubGuide';if(context.kind==='profile'&&context.type==='competidor')return 'competitorGuide';return 'publicGuide';}

export function parseTimerDuration(input){const s=String(input??'').trim();if(/^\d{1,4}$/.test(s))return Number(s);const m=s.match(/^(\d{1,2}):([0-5]\d)$/);return m?Number(m[1])*60+Number(m[2]):NaN;}
