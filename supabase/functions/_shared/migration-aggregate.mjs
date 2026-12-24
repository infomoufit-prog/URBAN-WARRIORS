// Only bounded numeric counters can cross from the existing migration registry
// to the external model. Never include a filename, row ID, summary or field.
export function migrationAggregate(data){
  const count=key=>{const value=data?.[key];return typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.min(1000000,Math.floor(value)):null;};
  return {available:Boolean(data&&typeof data==='object'&&!Array.isArray(data)),files_total:count('files_total'),files_analyzed:count('files_analyzed'),files_pending:count('files_pending'),needs_review:count('needs_review'),detected_records:count('detected_records')};
}
