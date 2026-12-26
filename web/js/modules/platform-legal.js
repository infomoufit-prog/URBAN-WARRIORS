import {platformLegalNoticeHtml,platformLegalNoticeLabels} from '../ui/platform-legal-notice.js';
import {esc} from '../core/utils.js';
import { backend } from '../core/backend.js';
import { state } from '../core/state.js';
import { openDetail, closeModal, toast, setError } from '../ui/components.js';

export function showPlatformLegalGate({onAccepted,onExit}={}){
  if(state.session?.platform_legal_required!==true){onAccepted?.();return null;}
  const termsVersion=String(state.session?.platform_legal?.terms_version||'vigente');
  const privacyVersion=String(state.session?.platform_legal?.privacy_version||'vigente');
  const versions={terms_version:termsVersion,privacy_version:privacyVersion},C=platformLegalNoticeLabels();
  const {wrap}=openDetail({
    title:'Antes de continuar en KOMBAX',
    subtitle:`Condiciones ${termsVersion} · Privacidad ${privacyVersion}`,
    width:'760px',
    body:`<div class="kx-platform-legal-gate">
      ${platformLegalNoticeHtml(versions)}
      <label class="checkbox-row"><input type="checkbox" id="kx-platform-terms-ok"><span>${esc(C[5])}</span></label>
      <label class="checkbox-row"><input type="checkbox" id="kx-platform-privacy-ok"><span>${esc(C[6])}</span></label>
    </div>`,
    actions:'<button type="button" class="btn btn-ghost" id="kx-platform-legal-exit">Salir</button><button type="button" class="btn btn-primary" id="kx-platform-legal-accept">Aceptar y continuar</button>'
  });
  const accept=wrap.querySelector('#kx-platform-legal-accept');
  accept?.addEventListener('click',async()=>{
    if(!wrap.querySelector('#kx-platform-terms-ok')?.checked||!wrap.querySelector('#kx-platform-privacy-ok')?.checked){toast('Debes aceptar las Condiciones y confirmar que has leído la Política de Privacidad.','error');return;}
    accept.disabled=true;
    try{await backend.acceptPlatformLegal(versions,true,true);closeModal();toast('Condiciones KOMBAX registradas');await onAccepted?.();}
    catch(error){accept.disabled=false;setError(error);}
  });
  wrap.querySelector('#kx-platform-legal-exit')?.addEventListener('click',async()=>{
    try{await backend.signOut();}catch{}
    closeModal();await onExit?.();
  });
  return wrap;
}
