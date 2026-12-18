import {spawnSync} from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(import.meta.dirname,'../..');const local=path.join(root,'qa/r315/cli-private');fs.mkdirSync(local,{recursive:true});
const cli=process.env.KX_NETLIFY_CLI;if(!cli)throw Error('KX_NETLIFY_CLI missing');
// Child process only: isolate Windows config/cache, never use account credentials or linked projects.
const result=spawnSync(process.execPath,[cli,'functions:build','--src','netlify/functions','--functions','qa/r315/cli-bundle'],{cwd:root,env:{...process.env,APPDATA:path.join(local,'roaming'),LOCALAPPDATA:path.join(local,'local'),NETLIFY_AUTH_TOKEN:'',NETLIFY_SITE_ID:'',NETLIFY_CLI_TELEMETRY_DISABLED:'1',NO_UPDATE_NOTIFIER:'1'},stdio:'inherit',timeout:120000});
if(result.error)throw result.error;process.exitCode=result.status??1;
