import {interclubCopy as C} from '../i18n/interclub-copy-20249.js';
import {esc} from './utils.js';
export const interclubManagerView=s=>Boolean(s?.id&&s.club_id&&!s.support_mode&&!s.platform_legal_required&&!s.birth_date_required&&['direccion','secretaria','coordinacion'].includes(s.rol)&&(!s.active_club_role||s.active_club_role===s.rol));
export const interclubIsPreview=()=>globalThis.window?.UW_CONFIG?.release?.interclubPreview20249===true;
export const interclubPreviewBadge=()=>interclubIsPreview()?'<span class="badge badge-warn" data-ic-preview>'+esc(C('previewOnly'))+'</span>':'';
export function interclubUnavailableHtml({failed=false}={}){return '<section class="event-panel kx-interclub" data-ic-unavailable><div class="event-section-head"><h3>'+esc(C('title'))+'</h3><span class="badge badge-neutral">'+esc(C('unavailableTitle'))+'</span></div><p role="status">'+esc(C(failed?'unavailableError':'unavailableMessage'))+'</p>'+interclubPreviewBadge()+'<button type="button" class="btn btn-ghost" data-event-jump="event-roster">'+esc(C('participants'))+'</button></section>';}
