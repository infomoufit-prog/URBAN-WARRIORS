import http from 'node:http';import path from 'node:path';import fs from 'node:fs/promises';
const root=path.resolve(process.argv[2]||'');if(!path.basename(root).startsWith('KOMBAX_PREVIA_PILOTO_'))throw Error('Pilot directory required');
const headers={};for(const l of (await fs.readFile(path.join(root,'_headers'),'utf8')).split(/\r?\n/)){const row=l.trim();const split=row.indexOf(':');if(split>0)headers[row.slice(0,split)]=row.slice(split+1).trim();}
const content={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'};
http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1');const mapped={'/':'/index.html','/menu':'/menu.html','/pruebas':'/pruebas.html'}[u.pathname]||u.pathname;
 const file=path.resolve(root,'.'+decodeURIComponent(mapped));if(!file.startsWith(root+path.sep)||req.method!=='GET'||(file===path.join(root,'_headers')||file===path.join(root,'_redirects')))throw Error('Unavailable');
 const data=await fs.readFile(file);res.writeHead(200,{...headers,'Content-Type':content[path.extname(file)]||'application/octet-stream'});res.end(data);
}catch{res.writeHead(404,headers);res.end();}}).listen(5245,'127.0.0.1',()=>console.log('Piloto aislado 5245'));
