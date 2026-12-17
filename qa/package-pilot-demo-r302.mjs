import fs from 'node:fs/promises';import path from 'node:path';import crypto from 'node:crypto';
const root=path.resolve(import.meta.dirname,'..');const target=path.resolve(process.argv[2]||'');if(!path.basename(target).startsWith('KOMBAX_PREVIA_PILOTO_')||target===root)throw Error('Explicit new pilot directory required');
await fs.mkdir(target,{recursive:false});
const put=async(name,data)=>{const p=path.join(target,name);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,data);};
const copy=(source,dest)=>fs.cp(path.join(root,source),path.join(target,dest),{recursive:true,errorOnExist:true});
async function fetchLocal(url,mime){if(!url.startsWith('http://127.0.0.1:5239/'))throw Error('Fixture outside loopback');const r=await fetch(url,{redirect:'error'});if(!r.ok||!r.headers.get('content-type')?.includes(mime))throw Error('Missing fixture '+url);return await r.text();}
await put('pruebas.html',await fetchLocal('http://127.0.0.1:5239/pruebas','text/html'));
await put('qa-fixture.mjs',await fetchLocal('http://127.0.0.1:5239/qa-fixture.mjs','javascript'));
for(const [to,from] of Object.entries({'index.html':'piloto-r302.html','altas.html':'piloto-altas-r302.html','carnets.html':'piloto-carnets-r303.html','qa/piloto-carnets-r303.mjs':'piloto-carnets-r303.mjs','qa/sport-organization-entry-qa.html':'sport-organization-entry-qa.html','qa/sport-organization-entry-qa.mjs':'sport-organization-entry-qa.mjs','menu.html':'menu-grupos.html','qa/piloto-r302.css':'piloto-r302.css','qa/piloto-altas-r302.mjs':'piloto-altas-r302.mjs','qa/kombax-grupos-cover.svg':'kombax-grupos-cover.svg','qa/grupos-r299.mjs':'grupos-r299.mjs','qa/grupos-r299.html':'grupos-r299.html','qa/showcase-buyer-entry-r305.html':'showcase-buyer-entry-r305.html','qa/showcase-buyer-entry-r305.mjs':'showcase-buyer-entry-r305.mjs','qa/menu-grupos.css':'menu-grupos.css','qa/menu-grupos.mjs':'menu-grupos.mjs','qa/public-directory-fixture.json':'public-directory-fixture.json','css/kombax-groups.css':'kombax-groups.css','js/modules/kombax-groups-model.mjs':'kombax-groups-model.mjs'}))await put(to,await fs.readFile(path.join(root,'qa',from)));
for(const d of ['css','js'])await copy('web/'+d,d);
await fs.mkdir(path.join(target,'assets'),{recursive:true});
for(const d of ['brand','brand-heroes','demo-events','demo-showcase','demo-sport','icons','catalogs','assist'])await copy('web/assets/'+d,'assets/'+d);
await put('_headers',`/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Cache-Control: no-store
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  Content-Security-Policy: default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'none'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; worker-src 'none'
`);
await put('_redirects','/pruebas /pruebas.html 200\n/menu /menu.html 200\n');
async function walk(dir){const out=[];for(const e of await fs.readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isSymbolicLink())throw Error('Symbolic link in draft');if(e.isDirectory())out.push(...await walk(p));else out.push(p);}return out;}
const files=await walk(target);for(const p of files){
 const rel=path.relative(target,p).replaceAll('\\','/');
 if(/(^|\/)(?:\.env|\.git|\.netlify|config\.js|service-worker\.js|functions|migrations|node_modules)(?:\/|$)/i.test(rel))throw Error('Forbidden preview file '+rel);
 if(/\.(?:js|mjs|json|html|css|svg)$/i.test(rel)){
  const s=await fs.readFile(p,'utf8');
  if(/poggsobhtutbuagjiydc|(?:sk_live|rk_live|sb_secret|sb_publishable)_[a-z0-9_-]{18,}|eyJ[A-Za-z0-9_]{24,}\.[A-Za-z0-9_]{30,}\.[A-Za-z0-9_]{20,}/i.test(s))throw Error('Hosted config or credential pattern in '+rel);
 }
}
const sha=async p=>crypto.createHash('sha256').update(await fs.readFile(p)).digest('hex');
const digest=crypto.createHash('sha256');for(const p of files.sort()){digest.update(path.relative(target,p).replaceAll('\\','/')+' '+await sha(p)+'\n');}
console.log(JSON.stringify({files:files.length,sha256:digest.digest('hex'),target},null,2));
