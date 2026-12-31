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
 const roundLabels='asaltos?|rondas?|series|rounds?',timePattern='\\d{1,2}:\\d{2}|\\d{1,4}',units='minutos?|segundos?|minutes?|seconds?|min|sec|s|m';
 const rounds=q.match(new RegExp('\\b(\\d{1,3})\\s*(?:'+roundLabels+')\\b'));
 const compact=q.match(/\b(\d{1,2})\s*[x×]\s*(\d{1,2})(?:\s*min(?:utos?)?)?\s*\/\s*(\d{1,2}:[0-5]\d)\b/u);
 const parse=(v,u)=>v.includes(':')&&u?NaN:parseTimerDuration(v)*(u?.startsWith('m')?60:1);
 function phaseMatches(phase,labels){const entries=[];
  const before=new RegExp('(?:^|[\\s,;])('+timePattern+')\\s*('+units+')?\\s*(?:de\\s*)?(?:'+labels+')\\b','g');
  const after=new RegExp('\\b(?:'+labels+')\\b\\s*(?:de\\s+|of\\s+|durante\\s+)?(?:[:=]\\s*)?('+timePattern+')\\s*('+units+')?(?=\\b|$)','g');
  for(const [re,orientation] of [[before,'suffix'],[after,'prefix']])for(const m of q.matchAll(re))entries.push({phase,orientation,index:m.index+m[0].indexOf(m[1]),value:parse(m[1],m[2])});return entries;
 }
 const candidates=[...phaseMatches('work','trabajo|asalto|ronda|work'),...phaseMatches('rest','descanso|pausa|rest'),...phaseMatches('warmup','calentamiento|warm[ -]?up')];
 const firstLabel=q.search(/\b(?:trabajo|descanso|pausa|calentamiento|work|rest|warm[ -]?up)\b/),firstValue=Math.min(...candidates.map(x=>x.index));
 const preferred=firstLabel>=0&&firstLabel<firstValue?'prefix':'suffix',byIndex=new Map();
 for(const c of candidates){const group=byIndex.get(c.index)||[];group.push(c);byIndex.set(c.index,group);}
 const values={work:[],rest:[],warmup:[]};for(const group of byIndex.values()){const selected=group.length===1?group:group.filter(x=>x.orientation===preferred);const entries=selected.length?selected:group;for(const c of entries)values[c.phase].push(c.value);}
 const {work,rest,warmup}=values;
 const roundWork=q.match(new RegExp('\\b\\d{1,3}\\s*(?:'+roundLabels+')\\s+(?:de|of|a|x|×)\\s*('+timePattern+')\\s*('+units+')?(?=\\b|$)'));
 // A round length without a unit is ambiguous unless written as mm:ss. Compact R×minutes/mm:ss is explicit sports notation.
 if(roundWork)work.push(roundWork[2]||roundWork[1].includes(':')?parse(roundWork[1],roundWork[2]):NaN);
 if(compact){work.push(Number(compact[2])*60);rest.push(parseTimerDuration(compact[3]));}
 const unique=items=>items.length===0?null:items.every(x=>Number.isFinite(x)&&x===items[0])?items[0]:NaN;
 const w=unique(work),r=unique(rest),warm=unique(warmup),count=rounds?Number(rounds[1]):compact?Number(compact[1]):null;
 let config=tabata?{...TIMER_PRESETS.tabata}:null,needsValues=false;
 if(mode==='intervals'&&(count!==null||work.length||rest.length||warmup.length)){const value={rounds:count??config?.rounds,work:w??config?.work,rest:r??config?.rest,...(warm===null?{}:{warmup:warm})};if((!compact||!rounds||Number(rounds[1])===Number(compact[1]))&&validTimerConfig(value))config=value;else{config=null;needsValues=true;}}
 return {explicit,kind:/\bmesa de combate\b/.test(q)?'free':'freeTraining',mode,config,needsValues};
}
export function timerGuideRoute(context={}){if(context.kind==='club'&&context.role==='monitor')return 'monitorGuide';if(context.kind==='club'&&['direccion','coordinacion','secretaria'].includes(context.role))return 'clubGuide';if(context.kind==='profile'&&context.type==='competidor')return 'competitorGuide';return 'publicGuide';}

export function parseTimerDuration(input){const s=String(input??'').trim();if(/^\d{1,4}$/.test(s))return Number(s);const m=s.match(/^(\d{1,2}):([0-5]\d)$/);return m?Number(m[1])*60+Number(m[2]):NaN;}
