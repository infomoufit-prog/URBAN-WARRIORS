// Local, synthetic-only sports preparation. No network, persistence, real identity or registration mutation.
export const sportFields=Object.freeze(['reference','event','discipline','license','weight']);
const demoId=n=>'00000000-2021-4000-8000-'+String(n).padStart(12,'0');
export const SPORT_DEMO_EVENT=demoId(17);
export const sportsDemoReferences=Object.freeze({athleteA:demoId(10),athleteB:demoId(15),expired:demoId(31),existing:demoId(32)});
const fixture=Object.freeze([
 Object.freeze({reference:sportsDemoReferences.athleteA,event:SPORT_DEMO_EVENT,discipline:'boxing',license:'active',weight:'69.5'}),
 Object.freeze({reference:sportsDemoReferences.athleteB,event:SPORT_DEMO_EVENT,discipline:'boxing',license:'active',weight:'70'}),
 Object.freeze({reference:sportsDemoReferences.expired,event:SPORT_DEMO_EVENT,discipline:'kickboxing',license:'expired',weight:'68'}),
 Object.freeze({reference:sportsDemoReferences.existing,event:SPORT_DEMO_EVENT,discipline:'kickboxing',license:'active',weight:'70'})
]);
const initial=()=>Object.freeze([fixture[0],fixture[3]]);
export const demoSportCsv=()=>sportFields.join(',')+'\n'+[fixture[0],fixture[1],{...fixture[3],weight:'70.5'}].map(r=>sportFields.map(k=>r[k]).join(',')).join('\n')+'\n';
export const demoSportCsvIssues=()=>demoSportCsv()+[sportsDemoReferences.expired+','+SPORT_DEMO_EVENT+',kickboxing,active,68',sportsDemoReferences.athleteA+','+SPORT_DEMO_EVENT+',boxing,active,69.5',demoId(99)+','+SPORT_DEMO_EVENT+',boxing,active,70'].join('\n')+'\n';
export const sportTemplate=()=>sportFields.join(',')+'\n';
const aliases={reference:['reference','referencia','id','ref'],event:['event','evento','event_id'],discipline:['discipline','disciplina','sport'],license:['license','licencia','licence'],weight:['weight','peso','kg','peso_kg']};
export function parseSportCsv(source,delimiter=','){
 if(typeof source!=='string'||new TextEncoder().encode(source).length>65536)throw Error('fileLimit');
 if(![',',';','\t'].includes(delimiter))throw Error('csvInvalid');
 source=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 let rows=[],row=[],cell='',quote=false,afterQuote=false;
 const pushCell=()=>{if(cell.length>100)throw Error('fileLimit');row.push(cell.trim());cell='';afterQuote=false;if(row.length>12)throw Error('fileLimit');};
 const pushRow=()=>{pushCell();if(row.some(Boolean)){rows.push(row);if(rows.length>101)throw Error('fileLimit');}row=[];};
 for(let i=0;i<source.length;i++){
  const c=source[i];
  if(quote){if(c==='"'){if(source[i+1]==='"'){cell+='"';i++;}else{quote=false;afterQuote=true;}}else{if(c==='\n'||/[\x00-\x08\x0b-\x1f]/.test(c))throw Error('csvInvalid');cell+=c;}continue;}
  if(c===delimiter){pushCell();continue;}
  if(c==='\n'){pushRow();continue;}
  if(afterQuote)throw Error('csvInvalid');
  if(c==='"'){if(cell.length)throw Error('csvInvalid');quote=true;continue;}
  if(/[\x00-\x08\x0b-\x1f]/.test(c))throw Error('csvInvalid');
  cell+=c;
 }
 if(quote)throw Error('csvInvalid');
 if(row.length||cell||afterQuote)pushRow();
 if(rows.length<2||rows[0].length<5||rows.some(r=>r.length!==rows[0].length)||rows[0].some(h=>!h)||new Set(rows[0].map(h=>h.toLowerCase())).size!==rows[0].length)throw Error('csvInvalid');
 // Don't expose input data, filenames, arbitrary PII or arbitrary cells: only known safe demo headers/values.
 if(rows[0].some(h=>!Object.values(aliases).flat().includes(h.toLowerCase())))throw Error('demoOnly');
 const allowed=/^(?:00000000-2021-4000-8000-000000000[0-9]{3}|boxing|kickboxing|active|expired|pending|revoked|[0-9]{1,3}(?:[.,][0-9]{1,2})?)$/i;
 if(rows.slice(1).some(r=>r.some(v=>v&&!allowed.test(v))))throw Error('demoOnly');
 return Object.freeze({headers:Object.freeze(rows[0]),rows:Object.freeze(rows.slice(1).map(r=>Object.freeze(r)))});
}
export function suggestSportMapping(headers){
 return Object.fromEntries(sportFields.map(k=>[k,headers.findIndex(h=>aliases[k].includes(h.toLowerCase()))]));
}
export function sportMigrationPlan(parsed,mapping,baseline=initial()){
 if(!parsed||!sportFields.every(k=>Number.isInteger(mapping?.[k])&&mapping[k]>=0&&mapping[k]<parsed.headers.length)||new Set(sportFields.map(k=>mapping[k])).size!==sportFields.length)throw Error('mappingInvalid');
 const mapped=parsed.rows.map((r,i)=>{
  const raw=Object.fromEntries(sportFields.map(k=>[k,r[mapping[k]]]));
  const ref=raw.reference.toUpperCase(),weight=Number(raw.weight.replace(',','.'));
  const candidate=fixture.find(x=>x.reference===ref);
  const errors=[];
  if(!candidate)errors.push('unknown');
  if(raw.event.toUpperCase()!==SPORT_DEMO_EVENT)errors.push('eventInvalid');
  if(candidate?.discipline!==raw.discipline.toLowerCase())errors.push('disciplineInvalid');
  if(candidate?.license!=='active'||raw.license.toLowerCase()!=='active')errors.push('licenseInvalid');
  if(!raw.weight||!Number.isFinite(weight)||weight<68||weight>71)errors.push('weightInvalid');
  const next=Object.freeze({reference:ref,event:SPORT_DEMO_EVENT,discipline:candidate?.discipline||'',license:candidate?.license||'',weight:String(weight)});
  return {line:i+2,errors,next};
 });
 const counts=new Map();
 mapped.forEach(r=>counts.set(r.next.reference,(counts.get(r.next.reference)||0)+1));
 const rows=mapped.map(r=>{
  if(counts.get(r.next.reference)>1)r.errors.push('duplicate');
  const before=baseline.find(x=>x.reference===r.next.reference)||null;
  const status=r.errors.length?'blocked':!before?'add':before.weight!==r.next.weight?'change':'same';
  return Object.freeze({...r,before,status,errors:Object.freeze(r.errors)});
 });
 const summary=Object.freeze(Object.fromEntries(['blocked','add','change','same'].map(k=>[k,rows.filter(r=>r.status===k).length])));
 return Object.freeze({rows:Object.freeze(rows),summary,eligible:summary.blocked===0&&summary.add+summary.change>0});
}
export function createSportStaging(){
 let current=initial(),revision=0,previous=null,receipt=null;
 return Object.freeze({
  snapshot:()=>Object.freeze({rows:current,revision,receipt,canRollback:!!previous}),
  prepare:(parsed,mapping)=>Object.freeze({revision,plan:sportMigrationPlan(parsed,mapping,current)}),
  confirm:(parsed,mapping,expectedRevision,approved)=>{
   if(approved!==true)throw Error('confirmationRequired');
   if(expectedRevision!==revision)throw Error('stale');
   const plan=sportMigrationPlan(parsed,mapping,current);
   if(plan.summary.blocked)throw Error('rowsBlocked');
   if(!plan.eligible)return Object.freeze({result:'same',revision});
   previous=current;
   const byRef=new Map(current.map(r=>[r.reference,r]));
   plan.rows.filter(r=>['add','change'].includes(r.status)).forEach(r=>byRef.set(r.next.reference,r.next));
   current=Object.freeze([...byRef.values()]);revision++;
   receipt=Object.freeze({result:'staged',revision,added:plan.summary.add,changed:plan.summary.change});
   return receipt;
  },
  rollback:(expectedRevision,approved)=>{
   if(approved!==true)throw Error('confirmationRequired');
   if(!previous||expectedRevision!==revision)throw Error('stale');
   current=previous;previous=null;revision++;receipt=Object.freeze({result:'rolledBack',revision});return receipt;
  }
 });
}
