// Read-only OOXML subset; no scripts, external references, formula evaluation or network.
const MAX_XML=4*1024*1024,MAX_TOTAL=24*1024*1024,MAX_ROWS=2001,MAX_COLS=200,MAX_SHEETS=12;
const fail=()=>{throw Error('KX_XLSX_UNSUPPORTED');};
const abort=signal=>{if(signal?.aborted)throw Error('KX_ATTACHMENT_ABORTED');};
const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes);
function zipIndex(bytes,requiredEntry='xl/workbook.xml'){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
 let e=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 if(e<0||u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))fail();
 const count=u16(e+10),off=u32(e+16),size=u32(e+12);if(!count||count>4096||off+size!==e)fail();
 let at=off,total=0;const items=new Map(),ranges=[];
 for(let n=0;n<count;n++){
  if(at+46>e||u32(at)!==0x02014b50)fail();
  const flag=u16(at+8),method=u16(at+10),crc=u32(at+16),compressed=u32(at+20),plain=u32(at+24),len=u16(at+28),extra=u16(at+30),comment=u16(at+32),start=u32(at+42),end=at+46+len+extra+comment;
  if((flag&1)||![0,8].includes(method)||!len||end>e||start+30>off||plain>MAX_XML||(total+=plain)>MAX_TOTAL)fail();
  const name=decode(bytes.subarray(at+46,at+46+len));
  if(!name||name.startsWith('/')||name.includes('\\')||name.split('/').includes('..')||items.has(name)||/vbaProject|externalLinks|\.bin$|\.(?:exe|dll|js|bat|cmd|ps1|vbs)$/i.test(name))fail();
  if(u32(start)!==0x04034b50||u16(start+6)!==flag||u16(start+8)!==method)fail();
  const nameLen=u16(start+26),data=start+30+nameLen+u16(start+28);
  if(data+compressed>off||decode(bytes.subarray(start+30,start+30+nameLen))!==name||method===0&&compressed!==plain)fail();
  if(!(flag&8)&&(u32(start+14)!==crc||u32(start+18)!==compressed||u32(start+22)!==plain))fail();
  items.set(name,{data,compressed,plain,method,crc});ranges.push([start,data+compressed]);at=end;
 }
 ranges.sort((a,b)=>a[0]-b[0]);if(at!==e||ranges.some((r,i)=>i>0&&r[0]<ranges[i-1][1])||!items.has('[Content_Types].xml')||!items.has(requiredEntry))fail();
 return items;
}
export async function inspectXlsxContainer(file){try{zipIndex(new Uint8Array(await file.arrayBuffer()));return true;}catch{return false;}}
function checkedText(bytes,item){let crc=-1;for(const byte of bytes){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}if(((crc^-1)>>>0)!==item.crc)fail();return decode(bytes);}
async function zipText(bytes,index,name,signal){
 abort(signal);const item=index.get(name);if(!item)fail();
 const src=bytes.subarray(item.data,item.data+item.compressed);
 if(item.method===0)return checkedText(src,item);
 if(typeof DecompressionStream!=='function')fail();
 const reader=new Blob([src]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
 const chunks=[];let total=0;try{for(;;){abort(signal);const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>item.plain||total>MAX_XML)fail();chunks.push(value);}if(total!==item.plain)fail();const out=new Uint8Array(total);let at=0;for(const c of chunks){out.set(c,at);at+=c.length;}return checkedText(out,item);}finally{try{await reader.cancel();}catch{}}
}
const descendants=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
function xml(text){if(typeof DOMParser!=='function'||/<!DOCTYPE|<!ENTITY/i.test(text))fail();const doc=new DOMParser().parseFromString(text,'application/xml');if(descendants(doc,'parsererror').length)fail();return doc;}
const attr=(node,name)=>node.getAttribute(name)||'';
const texts=node=>descendants(node,'t').map(t=>t.textContent||'').join('');
function table(doc,shared){
 const rows=[];let hasFormula=false;for(const row of descendants(doc,'row')){
  const cells=[];if(rows.length>=MAX_ROWS)fail();
  for(const cell of descendants(row,'c')){
   const ref=/^([A-Z]{1,3})([1-9]\d*)$/.exec(attr(cell,'r'));if(!ref)fail();
   let col=0;for(const c of ref[1])col=col*26+c.charCodeAt(0)-64;col--;if(col>=MAX_COLS||cells[col]!==undefined||Number(ref[2])!==Number(attr(row,'r')))fail();
   let value='';const type=attr(cell,'t'),raw=descendants(cell,'v')[0]?.textContent??'';
   if(descendants(cell,'f').length){hasFormula=true;value='';}
   else if(type==='s'){if(!/^\d+$/.test(raw)||Number(raw)>=shared.length)fail();value=shared[Number(raw)];}
   else if(type==='inlineStr')value=texts(cell);
   else if(['','n','str','b','d','e'].includes(type))value=type==='e'?'':raw;
   else fail();
   if(value.length>16000)fail();cells[col]=value;
  }
  if(cells.some(v=>v?.trim()))rows.push(Array.from({length:cells.length},(_,i)=>cells[i]??''));
 }
 const width=Math.max(0,...rows.map(r=>r.length));return {rows:rows.map(r=>Array.from({length:width},(_,i)=>r[i]??'')),hasFormula};
}
export async function readAssistXlsx(file,{signal}={}){
 const bytes=new Uint8Array(await file.arrayBuffer());abort(signal);
 if(bytes.length>10*1024*1024)fail();
 const index=zipIndex(bytes),read=async name=>xml(await zipText(bytes,index,name,signal));
 const workbook=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
 const relations=new Map();for(const rel of descendants(rels,'Relationship')){
  if(attr(rel,'TargetMode')==='External')fail();const id=attr(rel,'Id');if(relations.has(id))fail();relations.set(id,{target:attr(rel,'Target'),type:attr(rel,'Type')});
 }
 const shared=index.has('xl/sharedStrings.xml')?descendants(await read('xl/sharedStrings.xml'),'si').map(texts):[];
 if(shared.length>400000||shared.some(s=>s.length>16000))fail();
 const sheets=descendants(workbook,'sheet');if(!sheets.length||sheets.length>MAX_SHEETS)fail();
 const result=[];for(const sheet of sheets){
  abort(signal);if(attr(sheet,'state')&&attr(sheet,'state')!=='visible')continue;
  const id=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||attr(sheet,'r:id');
  const rel=relations.get(id);if(!rel||!rel.type.endsWith('/worksheet'))fail();
  const target=rel.target.replace(/^\/xl\//,'').replace(/^xl\//,'');
  if(!/^worksheets\/[A-Za-z0-9_-]+\.xml$/.test(target))fail();
  const sheetRows=table(await read('xl/'+target),shared);
  result.push({name:attr(sheet,'name').slice(0,128),...sheetRows});
 }
 if(!result.length)fail();return result;
}

// Bounded DOCX plain-text subset shares the audited OOXML container/CRC/XML
// reader. No macro, embedded executable, external relationship, hyperlink
// fetch, XML entity, OLE/package or embedded file is interpreted.
export async function readAssistDocx(file,{signal}={}){
 const bytes=new Uint8Array(await file.arrayBuffer());abort(signal);
 if(!bytes.length||bytes.length>10*1024*1024)fail();
 const index=zipIndex(bytes,'word/document.xml'),read=async name=>xml(await zipText(bytes,index,name,signal));
 if([...index.keys()].some(n=>/^(?:word\/(?:embeddings|activeX|customXml)|customXml)\//i.test(n)||/\.(?:docm|xlsm|vba|ole|zip)$/i.test(n)))fail();
 const types=await read('[Content_Types].xml');
 if(!descendants(types,'Override').some(t=>attr(t,'PartName')==='/word/document.xml'&&attr(t,'ContentType')==='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'))fail();
 for(const path of index.keys())if(path.endsWith('.rels')){
  const rels=await read(path);for(const rel of descendants(rels,'Relationship'))if(attr(rel,'TargetMode')==='External'||/oleObject|package|attachedTemplate|aFChunk/i.test(attr(rel,'Type')))fail();
 }
 const document=await read('word/document.xml');
 const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 if(document.documentElement?.namespaceURI!==ns||document.documentElement?.localName!=='document')fail();
 const forbidden=['altChunk','object','control','instrText','fldSimple'];if(forbidden.some(t=>document.getElementsByTagNameNS(ns,t).length))fail();
 const paragraphs=Array.from(document.getElementsByTagNameNS(ns,'p'));
 if(paragraphs.length>10000)fail();
 const result=paragraphs.map(p=>Array.from(p.getElementsByTagNameNS(ns,'t')).map(t=>t.textContent||'').join('')).join('\n').trim();
 if(result.length>250000)fail();abort(signal);
 return {text:result,paragraphs:paragraphs.length};
}
