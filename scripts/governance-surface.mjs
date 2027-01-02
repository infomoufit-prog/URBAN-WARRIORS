import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import crypto from 'node:crypto';
const roots=root=>Array.isArray(root)?root:[root];
const resolve=(root,p)=>roots(root).map(r=>path.join(r,p)).find(f=>fs.existsSync(f))||path.join(roots(root).at(-1),p);
export const read=(root,p)=>fs.readFileSync(resolve(root,p),'utf8');
export const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
export const fileHash=(root,p)=>digest(fs.readFileSync(resolve(root,p)));
export const listFiles=(root,dir)=>{if(Array.isArray(root))return [...new Set(root.flatMap(r=>listFiles(r,dir)))].sort();const location=path.join(root,dir);if(!fs.existsSync(location))return [];return fs.readdirSync(location,{withFileTypes:true}).flatMap(x=>x.isDirectory()?listFiles(root,dir+'/'+x.name):x.isFile()?[dir+'/'+x.name]:[]).sort();};
// Parse only the frozen, object-literal declarations. A changed form must be deliberately supported; do not silently ignore new keys.
export function objectLiteralKeys(source,marker){
 const idx=source.indexOf(marker);if(idx<0)throw Error('Missing declaration '+marker);
 const start=source.indexOf('{',idx+marker.length);if(start<0)throw Error('Missing object '+marker);
 let stack=['{'],quote='',escaped=false,startKey=true,keys=[];
 for(let i=start+1;i<source.length;i++){
  const ch=source[i];
  if(quote){if(escaped){escaped=false;continue;}if(ch==='\\'){escaped=true;continue;}if(ch===quote)quote='';continue;}
  if(ch==='/'&&source[i+1]==='/'){const end=source.indexOf('\n',i);i=end<0?source.length:end;continue;}
  if(ch==='/'&&source[i+1]==='*'){const end=source.indexOf('*/',i+2);if(end<0)throw Error('Unclosed comment');i=end+1;continue;}
  if(stack.length===1&&startKey&&!/\s/.test(ch)){
   if(ch==='}')return keys.sort();
   const m=source.slice(i).match(/^(?:(['"])([\w-]+)\1|([\w-]+))\s*:/);
   if(!m)throw Error('Unsupported key in '+marker+' near '+source.slice(i,i+35));
   keys.push(m[2]||m[3]);i+=m[0].length-1;startKey=false;continue;
  }
  if(ch==='"'||ch==="'"||ch==='`'){quote=ch;continue;}
  if('{[('.includes(ch)){stack.push(ch);continue;}
  if('}])'.includes(ch)){const expected={'}':'{',']':'[',')':'('}[ch];if(stack.pop()!==expected)throw Error('Invalid declaration '+marker);if(!stack.length)return keys.sort();continue;}
  if(ch===','&&stack.length===1)startKey=true;
 }
 throw Error('Unterminated '+marker);
}
const quotedList=(source,re,name)=>{const m=source.match(re);if(!m)throw Error('Missing '+name);const values=[...m[1].matchAll(/['"]([\w-]+)['"]/g)].map(x=>x[1]);if(!values.length)throw Error('Empty '+name);return [...new Set(values)].sort();};
export function extractSurfaces(root){
 const app=read(root,'web/js/app.js'),managed=read(root,'web/js/modules/managed-profile-hub.js'),permissions=read(root,'web/js/core/permissions.js'),config=read(root,'web/config.js'),ctx={window:{}};vm.runInNewContext(config,ctx);
 const owner=read(root,'web/js/ui/owner-command-center.js');
 const routes=objectLiteralKeys(app,'const routes='),modules=objectLiteralKeys(managed,'const MODULE_LABELS='),actionable=quotedList(managed,/const ACTIONABLE=new Set\(\[([\s\S]*?)\]\)/,'managed actionables'),permissionKeys=objectLiteralKeys(permissions,'export const PERMISSIONS = Object.freeze(');
 const identities=objectLiteralKeys(managed,'const HUB_META=');
 // Legacy section group keys and explicit section IDs; forbid unfamiliar representations.
 const sectionDecl=owner.match(/const groups=Object\.freeze\(\{([\s\S]*?)\}\);/);if(!sectionDecl)throw Error('Owner group declaration missing');
 const ownerSections=[...new Set([...sectionDecl[1].matchAll(/['"](owner-[\w-]+)['"]/g)].map(x=>x[1]))].sort();
 const clubRoles=quotedList(read(root,'web/js/core/club-workspaces.js'),/CLUB_ROLE_PRIORITY=Object\.freeze\(\[([\s\S]*?)\]\)/,'club roles');
 return {routes,modules,actionable,permissionKeys,identities,ownerSections,clubRoles,gates:Object.fromEntries(Object.entries(ctx.window.UW_CONFIG.release.backendCapabilities).sort(([a],[b])=>a.localeCompare(b)))};
}
export function governedFilePaths(root){
 // Hash all deploy contracts, reversible/rollback contracts, Edge source and central route/role/capability declarations.
 // Ordinary visuals may change outside these files; a new runtime module or RPC literal is separately an explicit surface.
 const paths=[...listFiles(root,'supabase/deploy').filter(p=>p.endsWith('.sql')),...listFiles(root,'supabase/rollbacks').filter(p=>p.endsWith('.sql')),...listFiles(root,'supabase/rollback').filter(p=>p.endsWith('.sql')),...listFiles(root,'supabase/migrations').filter(p=>p.endsWith('.sql')),...listFiles(root,'docs/review').filter(p=>/\.sql(?:\.reference)?$/.test(p)),...listFiles(root,'review').filter(p=>/\.sql(?:\.reference)?$/.test(p)),...listFiles(root,'supabase/functions').filter(p=>/\.(?:ts|mjs|js|json)$/.test(p)),...listFiles(root,'web/js/modules').filter(p=>p.endsWith('.js')),
 'web/js/app.js','web/js/core/permissions.js','web/js/core/club-workspaces.js','web/js/core/workspace-access.js','web/js/core/identity-services.js','web/js/core/capability-resolver.js','web/js/core/commercial-pricing.js','web/js/core/club-navigation.js','web/js/core/kombax-quick-access.js','web/js/core/release-readiness.js','web/js/core/repositories.js','web/js/core/backend.js','web/js/ui/managed-profile-navigation.js','web/js/ui/personal-navigation.js','web/js/ui/owner-command-center.js','web/js/ui/owner-contracts-dossier.js','web/js/ui/owner-ticket-courtesy.js','web/js/i18n/owner-ticket-courtesy-copy.js','web/js/ui/event-publication-courtesy.js','web/js/i18n/event-courtesy-copy.js','web/js/ui/owner-privacy-review.js','web/js/i18n/owner-privacy-review-copy.js','web/js/ui/owner-selected-event-controls.js','web/js/i18n/owner-selected-event-controls-copy.js','docs/AUDITORIA_MODULOS_R278.json','web/assets/guides/usage-help-r272.json','web/assets/guides/usage-help-master-r278.json','web/js/ui/usage-help.js','web/js/core/usage-help-knowledge.js','web/js/i18n/owner-authority-inventory.js','web/js/ui/owner-commercial-operations.js','web/js/ui/owner-catalog-courtesy.js','web/js/i18n/owner-catalog-courtesy-copy.js','web/js/i18n/owner-team-controls-copy.js','web/js/ui/owner-work-center.js','web/js/i18n/owner-work-center-copy.js','web/js/ui/owner-media-credentials.js','web/js/i18n/owner-media-credentials-copy.js','web/js/ui/owner-account-index-review.js','web/js/ui/member-sport-age-review.js','web/js/ui/member-sport-doc-age-review.js','web/js/core/owner-assist-governance-registry.js','web/js/core/assist-governance-guide.js','web/js/ui/owner-governance-registry.js','web/js/i18n/owner-assist-governance-copy.js','web/js/i18n/legacy-runtime.js','.github/workflows/kx-public-arena-entry-20257.yml','docs/ASSIST_CAPABILITY_CONTRACT.json','docs/OWNER_ASSIST_CANONICAL_PLAN_SNAPSHOT.json','docs/OWNER_ASSIST_IDENTITY_CAPABILITY_SNAPSHOT.json','docs/OWNER_ASSIST_CONSUMER_CATALOG_SNAPSHOT.json'];
 return [...new Set(paths)].sort();
}
export const archiveManifest=root=>{const paths=listFiles(root,'supabase/migration_archive').filter(p=>p.endsWith('.sql'));return {count:paths.length,sha256:digest(paths.map(p=>p+'\0'+fileHash(root,p)).join('\n'))};};
// Static API literals anywhere in browser source. Hash-based contracts and module snapshots also catch dynamic/renamed calls.
export function rpcSurface(root){const files=listFiles(root,'web/js').filter(p=>p.endsWith('.js')&&p!=='web/js/core/owner-assist-governance-registry.js');const map={};for(const p of files){const s=read(root,p);for(const m of s.matchAll(/['"](app_(?:kombax|kx|stripe|showcase|sport|puede|perfil|member)[a-zA-Z0-9_]*|kx_[a-zA-Z0-9_]+)['"]/g)){const id=m[1];(map[id]||=new Set()).add(p);}}return Object.fromEntries(Object.keys(map).sort().map(k=>[k,[...map[k]].sort()]));}
