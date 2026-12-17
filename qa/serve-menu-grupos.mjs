import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');const port=5244;
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
const local=new Map([['/','menu-grupos.html'],['/menu','menu-grupos.html'],['/qa/menu-grupos.mjs','menu-grupos.mjs'],['/qa/menu-grupos.css','menu-grupos.css'],['/css/kombax-groups.css','kombax-groups.css'],['/qa/grupos-r299.mjs','grupos-r299.mjs'],['/qa/kombax-grupos-cover.svg','kombax-grupos-cover.svg'],['/js/modules/kombax-groups-model.mjs','kombax-groups-model.mjs']]);
const safeWeb=/^\/(?:js\/(?:ui|core|i18n|modules)\/(?:[a-zA-Z0-9._-]+\/)*[a-zA-Z0-9._-]+\.(?:js|mjs)|css\/[a-zA-Z0-9_-]+\.css|assets\/brand\/[a-zA-Z0-9_-]+\.(?:png|webp|svg))$/;
http.createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;if(req.method!=='GET'||(!local.has(p)&&(!safeWeb.test(p)||p.includes('..')))){res.writeHead(404);res.end();return;}
 const file=local.has(p)?path.join(root,'qa',local.get(p)):path.join(root,'web',p.slice(1));
 const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"});res.end(data);
}catch{res.writeHead(404);res.end();}}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/menu'));
