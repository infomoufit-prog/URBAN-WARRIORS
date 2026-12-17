import {t} from '../i18n/index.js';
// Release declarations are write/UI guards, never an authorization boundary.
export function releaseReady(name){
  return globalThis.window?.UW_CONFIG?.release?.backendCapabilities?.[name]===true;
}
export function requireRelease(name){
  if(!releaseReady(name))throw new Error(t('errors.generic'));
}
export function examplesAllowed(){
  return ['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname)&&globalThis.window?.UW_CONFIG?.features?.localExamples===true;
}
