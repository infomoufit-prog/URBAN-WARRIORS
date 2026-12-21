// Read back the public projection, never promote content or bypass publishing permissions.
const valid=id=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(String(id||''));
export async function readPublicVisibility(api,kind,id){
  if(!valid(id)||!['showcase','events'].includes(kind))return {visible:false,verified:false};
  try{
    const rows=kind==='showcase'?await api.publicRpc('app_kx_public_showcase_browse_r335',{p_id:id,p_query:'',p_categoria:null,p_cursor:null,p_cursor_id:null,p_limit:1}):await api.publicRpc('app_kx_public_event_visuals_r335',{p_id:id,p_query:'',p_type:'',p_limit:1,p_offset:0});
    if(!Array.isArray(rows))return {visible:false,verified:false};
    const row=rows.find(x=>x?.id===id);
    return {visible:Boolean(row),verified:true,actionable:kind==='showcase'&&row?.can_continue===true&&row?.demo!==true};
  }catch{return {visible:false,verified:false};}
}
export function publicationFeedback(kind,result){
  const label=kind==='events'?'Evento':'Ficha';
  if(!result.verified)return label+' guardado. No se pudo comprobar aún su visibilidad pública.';
  if(!result.visible)return label+' guardado, pero todavía no aparece en Explorar. Revisa publicación, permisos y seguridad.';
  if(kind==='showcase'&&!result.actionable)return 'Ficha visible en Explorar como catálogo informativo; compra o contacto no habilitados en esta ficha.';
  return label+' visible en Explorar sin registro.';
}
