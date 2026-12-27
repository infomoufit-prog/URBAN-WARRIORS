// Treat provider output strictly as data. A well-formed Markdown pipe-table
// becomes labeled records; anything ambiguous remains verbatim plain text.
function cells(line){
 const source=line.trim();
 if(!source.includes('|'))return null;
 const fields=[];let field='';
 for(let i=0;i<source.length;i++){
  const ch=source[i];
  if(ch==='\\'&&source[i+1]==='|'){field+='|';i++;continue;}
  if(ch==='|'){fields.push(field.trim());field='';}else field+=ch;
 }
 fields.push(field.trim());
 if(source.startsWith('|'))fields.shift();
 if(source.endsWith('|')&&!source.endsWith('\\|'))fields.pop();
 return fields.length>=2?fields:null;
}
export function renderAssistReadableReply(parent,value){
 const lines=String(value??'').split('\n');let plain=[];
 const flush=()=>{if(!plain.length)return;const block=document.createElement('div');block.className='kx-assist-reply-text';block.textContent=plain.join('\n');parent.append(block);plain=[];};
 for(let i=0;i<lines.length;){
  const header=cells(lines[i]),rule=cells(lines[i+1]||'');
  if(!header||!rule||header.length!==rule.length||header.some(v=>!v)||!rule.every(v=>/^:?-{3,}:?$/.test(v))){plain.push(lines[i++]);continue;}
  const rows=[];let end=i+2,valid=true;
  while(end<lines.length&&lines[end].trim()&&lines[end].includes('|')){
   const row=cells(lines[end]);if(!row||row.length!==header.length){valid=false;break;}rows.push(row);end++;
  }
  if(!valid||!rows.length){plain.push(lines[i++]);continue;}
  flush();const list=document.createElement('div');list.className='kx-assist-records';
  for(const row of rows){const record=document.createElement('dl');record.className='kx-assist-record';
   for(let j=0;j<header.length;j++){const entry=document.createElement('div'),label=document.createElement('dt'),data=document.createElement('dd');label.textContent=header[j];data.textContent=row[j];entry.append(label,data);record.append(entry);}list.append(record);}
  parent.append(list);i=end;
 }
 flush();
}
