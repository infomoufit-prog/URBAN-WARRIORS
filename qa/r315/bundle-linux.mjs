import path from 'node:path';import {pathToFileURL} from 'node:url';
const root=path.resolve(import.meta.dirname,'../..'),stage=path.join(root,'qa/r315/linux-target'),out=path.join(root,'qa/r315/linux-bundle');
const tool=process.env.KX_NETLIFY_ZISI;if(!tool)throw Error('KX_NETLIFY_ZISI missing');const {zipFunctions}=await import(pathToFileURL(tool));
const result=await zipFunctions(path.join(stage,'netlify/functions'),out,{basePath:stage,repositoryRoot:stage,config:{'kx-group-images-r313':{nodeBundler:'esbuild',externalNodeModules:['sharp'],nodeVersion:'22'}},manifest:path.join(out,'manifest.json')});console.log(JSON.stringify(result.map(x=>({name:x.name,path:x.path,runtime:x.runtime,bundler:x.bundler})),null,2));
