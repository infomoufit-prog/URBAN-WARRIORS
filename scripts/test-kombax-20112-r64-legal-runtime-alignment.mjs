import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=process.cwd();
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const backend=read('web/js/core/backend.js');
const gate=read('web/js/modules/platform-legal.js');

assert.match(backend,/const active=await platformLegalStatus\(\)/,'La aceptación debe consultar primero el contrato legal activo del backend.');
assert.match(backend,/matchingPlatformLegalIntent\(intent,viewer.email,active\)/,'La versión leída debe coincidir con la activa, sin aceptación por fallback.');
assert.match(backend,/p_privacy_version:intent.privacy_version/,'La versión enviada debe ser la leída y coincidir con el contrato activo.');
assert.match(gate,/platform_legal\?\.terms_version/,'La interfaz debe mostrar la versión de Condiciones realmente exigida.');
assert.match(gate,/platform_legal\?\.privacy_version/,'La interfaz debe mostrar la versión de Privacidad realmente exigida.');
console.log('KOMBAX R64 legal runtime alignment: PASS (5/5)');
