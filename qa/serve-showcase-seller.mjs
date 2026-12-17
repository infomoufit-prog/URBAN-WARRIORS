import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../web');
const safe=/^\/(?:js\/[A-Za-z0-9._/-]+\.js|css\/[A-Za-z0-9._-]+\.css|assets\/[A-Za-z0-9._/-]+\.(?:png|svg|webp|jpg|jpeg|woff2?))$/;
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2'};
const sheets=(await fs.readFile(path.join(root,'index.html'),'utf8')).match(/<link rel="stylesheet" href="\.\/css\/[^"]+">/g).map(s=>s.replace('./css/','/css/')).join('');
const html='<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Mi Showcase · Prueba aislada</title>'+sheets+'<body class="theme-combat-dark"><div id="global-alerts"></div><main id="main-view"></main><script type="module" src="/seller-qa.mjs"></script></body></html>';
http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname;
 if(req.method!=='GET'||(!['/','/seller-qa.mjs'].includes(p)&&(!safe.test(p)||p.includes('..')))){res.writeHead(404);res.end();return;}
 const data=p==='/'?html:p==='/seller-qa.mjs'?await fs.readFile(path.join(import.meta.dirname,'showcase-seller-qa.mjs')):await fs.readFile(path.join(root,p.slice(1)));
 res.writeHead(200,{'Content-Type':p==='/'?'text/html; charset=utf-8':p==='/seller-qa.mjs'?'text/javascript; charset=utf-8':types[path.extname(p)]||'application/octet-stream','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-ancestors 'none'; form-action 'none'; object-src 'none'; base-uri 'none'"});
 res.end(data);
}catch{res.writeHead(404);res.end();}}).listen(5252,'127.0.0.1',()=>console.log('QA seller http://127.0.0.1:5252/'));
