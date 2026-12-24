export function releaseBuildLabel(config=globalThis.window?.UW_CONFIG){
 const value=Number(config?.release?.build);
 return Number.isSafeInteger(value)&&value>0?'KOMBAX '+String(value):'';
}
