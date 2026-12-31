/* Dedicated demonstration state. Not a source of official sports records. */
const Mesa=(()=>{
const plans={external:['Cartelera de muestra','Events'],internal:['Encuentro de clubes','Interclub privado']};
const names=['Alba','Coral','Delta','Norte','Sur','Jade','Sol','Atlas'];
const cats=['Exhibición','Iniciación','Abierta','Técnica'];
const results=['Esquina roja','Esquina azul','Empate','Sin decisión'];
const seed=()=>[{id:1,r:0,b:1,c:0,s:'done',v:2},{id:2,r:2,b:3,c:1,s:'live',v:null},{id:3,r:4,b:5,c:2,s:'wait',v:null},{id:4,r:6,b:7,c:3,s:'wait',v:null}];
function valid(a){return Array.isArray(a)&&a.length<=32&&a.every(x=>Number.isSafeInteger(x.id)&&x.id>0&&[x.r,x.b].every(n=>Number.isInteger(n)&&n>=0&&n<names.length)&&x.r!==x.b&&Number.isInteger(x.c)&&x.c>=0&&x.c<cats.length&&['wait','live','done'].includes(x.s)&&(x.s==='done'?Number.isInteger(x.v)&&x.v>=0&&x.v<4:x.v===null))&&new Set(a.map(x=>x.id)).size===a.length&&a.filter(x=>x.s==='live').length<=1}
function change(list,op,id,p={}){if(!valid(list))throw Error('Datos no válidos');const a=list.map(x=>({...x})),i=a.findIndex(x=>x.id===id),x=a[i];if(op==='add'){if(a.length>=32)throw Error('La muestra admite hasta 32 combates');a.push({id:Math.max(0,...a.map(x=>x.id))+1,r:p.r,b:p.b,c:p.c,s:'wait',v:null})}else if(!x)throw Error('Combate no encontrado');else if(op==='start'&&x.s==='wait'&&!a.some(x=>x.s==='live'))x.s='live';else if(op==='finish'&&x.s==='live'){x.s='done';x.v=p.v}else if(op==='edit'&&x.s==='wait'){x.r=p.r;x.b=p.b;x.c=p.c}else if(op==='up'&&x.s==='wait'&&a[i-1]?.s==='wait'){[a[i-1],a[i]]=[a[i],a[i-1]]}else throw Error('Esta acción ya no está disponible');if(!valid(a))throw Error('Revisa las esquinas y la categoría');return a}
function display(a){const x=a.find(x=>x.s==='live');return {turn:x?a.indexOf(x)+1:null,total:a.length,status:x?'En curso':'En espera',corners:x?['Esquina roja','Esquina azul']:[]}}
return {plans,names,cats,results,seed,valid,change,display};
})();
if(typeof module!=='undefined')module.exports=Mesa;
