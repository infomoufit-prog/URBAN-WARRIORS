// Local files only. No upload, remote player SDK, account tokens or external audio mixing.
export const MUSIC_PROVIDERS=Object.freeze([
 ['Spotify','https://open.spotify.com/'],
 ['YouTube Music','https://music.youtube.com/'],
 ['Apple Music','https://music.apple.com/'],
 ['Deezer','https://www.deezer.com/']
]);
const copy={
 es:['Música de entrenamiento','Seleccionar canciones del dispositivo','Anterior','Reproducir','Pausar','Siguiente','Volumen de música','Aleatorio','Repetir lista','Prioridad a los avisos','Sin canciones seleccionadas','No se pudo reproducir este archivo.','Abrir otra plataforma','Inicia tu música en la otra aplicación y vuelve al temporizador. La reproducción simultánea depende del dispositivo. Usa música con los derechos correspondientes.','Los archivos permanecen en tu dispositivo durante esta sesión.'],
 en:['Workout music','Choose songs from your device','Previous','Play','Pause','Next','Music volume','Shuffle','Repeat playlist','Prioritize timer cues','No songs selected','Unable to play this file.','Open another platform','Start music in the other app and return to the timer. Simultaneous playback depends on your device. Use music you have rights to play.','Files stay on your device for this session.'],
 ca:['Música d’entrenament','Selecciona cançons del dispositiu','Anterior','Reprodueix','Pausa','Següent','Volum de música','Aleatori','Repeteix la llista','Prioritat dels avisos','Cap cançó seleccionada','No s’ha pogut reproduir el fitxer.','Obre una altra plataforma','Inicia la música a l’altra aplicació i torna al temporitzador. La reproducció simultània depèn del dispositiu. Utilitza música amb els drets corresponents.','Els fitxers es mantenen al dispositiu durant aquesta sessió.']
};
const labels=locale=>copy[String(locale).split('-')[0]]||copy.en;
export function trainingMusicMarkup(locale){
 const [title,choose,prev,play,pause,next,volume,shuffle,repeat,priority,empty,error,external,note,local]=labels(locale);
 return `<details class="kx-timer-advanced kx-training-music" data-training-music><summary>♫ <span>${title}</span></summary>
 <div class="kx-timer-audio"><label>${choose}<input type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus" multiple data-music-files></label>
 <small>${local}</small><label>${title}<select data-music-list aria-label="${title}" disabled></select></label>
 <p data-music-status role="status" aria-live="polite">${empty}</p>
 <div class="kx-training-music-controls"><button type="button" class="btn btn-ghost btn-sm" data-music-prev disabled>${prev}</button><button type="button" class="btn btn-primary btn-sm" data-music-play data-play-label="${play}" data-pause-label="${pause}" disabled>${play}</button><button type="button" class="btn btn-ghost btn-sm" data-music-next disabled>${next}</button></div>
 <label>${volume}<input type="range" min="0" max="100" value="55" data-music-volume></label>
 <label><input type="checkbox" data-music-shuffle>${shuffle}</label><label><input type="checkbox" data-music-repeat>${repeat}</label><label><input type="checkbox" data-music-priority checked>${priority}</label>
 <audio data-music-audio preload="metadata"></audio><strong>${external}</strong><div class="kx-training-music-controls">${MUSIC_PROVIDERS.map(([name,url])=>`<a class="btn btn-ghost btn-sm" href="${url}" target="_blank" rel="noopener noreferrer">${name}</a>`).join('')}</div><small>${note}</small>
 <span hidden data-music-empty>${empty}</span><span hidden data-music-error>${error}</span></div></details>`;
}
export function attachTrainingMusic(root,{valid=()=>true}={}){
 if(!root)return null;
 const $=q=>root.querySelector(q),audio=$('[data-music-audio]'),picker=$('[data-music-files]'),list=$('[data-music-list]'),play=$('[data-music-play]'),prev=$('[data-music-prev]'),next=$('[data-music-next]'),volume=$('[data-music-volume]'),shuffle=$('[data-music-shuffle]'),repeat=$('[data-music-repeat]'),priority=$('[data-music-priority]'),status=$('[data-music-status]');
 let files=[],index=-1,url=null,disposed=false,ducked=false,timer=null,revision=0,history=[],remaining=[];
 const alive=()=>!disposed&&valid();
 const applyVolume=()=>{audio.volume=Number(volume.value)/100*(ducked&&priority.checked?.22:1);};
 function restore(){clearTimeout(timer);timer=null;ducked=false;applyVolume();}
 function duck(ms){if(disposed||audio.paused||!priority.checked)return;ducked=true;applyVolume();clearTimeout(timer);timer=setTimeout(restore,Math.max(120,Math.min(30000,ms))+100);}
 function release(){++revision;audio.pause();audio.removeAttribute('src');audio.load();if(url){URL.revokeObjectURL(url);url=null;}restore();}
 function paint(){const enabled=files.length>0;for(const el of [list,play,prev,next])el.disabled=!enabled;play.textContent=audio.paused?play.dataset.playLabel:play.dataset.pauseLabel;if(index>=0)list.value=String(index);}
 function start(){if(!alive()||index<0)return;const generation=revision;try{Promise.resolve(audio.play()).catch(()=>{if(alive()&&generation===revision){status.textContent=$('[data-music-error]').textContent;paint();}});}catch{status.textContent=$('[data-music-error]').textContent;paint();}}
 function select(n,autoplay=false){if(!alive()||n<0||n>=files.length)return;release();index=n;url=URL.createObjectURL(files[n]);audio.src=url;status.textContent=files[n].name;paint();if(autoplay)start();}
 function refill(){remaining=files.map((_,i)=>i).filter(i=>i!==index);}
 function advance(ended=false){if(!alive()||index<0)return;
 let n=index+1;
 if(shuffle.checked){if(!remaining.length){if(ended&&!repeat.checked)return;refill();}if(!remaining.length){if(repeat.checked)n=index;else return;}else n=remaining.splice(Math.floor(Math.random()*remaining.length),1)[0];}
 else if(n>=files.length){if(ended&&!repeat.checked)return;n=0;}
 history.push(index);select(n,true);
 }
 picker.onchange=()=>{if(!alive())return;release();files=Array.from(picker.files||[]).filter(f=>f.type.startsWith('audio/')||/\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(f.name)).slice(0,200);picker.value='';index=-1;history=[];list.replaceChildren();files.forEach((f,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=f.name;list.append(option);});if(files.length){select(0);refill();}else{remaining=[];status.textContent=$('[data-music-empty]').textContent;paint();}};
 list.onchange=()=>{if(!alive())return;const wasPlaying=!audio.paused;history=[];select(Number(list.value),wasPlaying);refill();};
 play.onclick=()=>{if(!alive())return;if(audio.paused)start();else audio.pause();};
 prev.onclick=()=>{if(!alive()||index<0)return;const n=shuffle.checked&&history.length?history.pop():(index+files.length-1)%files.length;select(n,true);refill();};
 next.onclick=()=>advance(false);
 shuffle.onchange=()=>{history=[];refill();};
 volume.oninput=applyVolume;priority.onchange=restore;
 audio.onplay=paint;audio.onpause=paint;audio.onended=()=>{paint();advance(true);};audio.onerror=()=>{if(alive()&&url){status.textContent=$('[data-music-error]').textContent;paint();}};
 applyVolume();paint();
 return {duck,restore,dispose(){if(disposed)return;disposed=true;audio.onplay=audio.onpause=audio.onended=audio.onerror=null;release();files=[];remaining=[];history=[];list.replaceChildren();}};
}
