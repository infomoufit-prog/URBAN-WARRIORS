import {getLocale} from '../i18n/index.js';
import {esc} from '../core/utils.js';
import {PLATFORM_LEGAL_VERSIONS} from '../core/platform-legal-intent.js';
import {platformLegalNoticeCopy} from '../i18n/platform-legal-notice-copy.js';
export const platformLegalNoticeLabels=()=>platformLegalNoticeCopy(getLocale());
export function platformLegalNoticeHtml(versions=PLATFORM_LEGAL_VERSIONS){
 const C=platformLegalNoticeLabels();
 return `<section class="registration-legal-links field full" data-platform-first-registration-notice><strong>${esc(C[0])}</strong><p>${esc(C[1])}</p><p>${esc(C[2])}</p><div class="row-actions"><a class="btn btn-ghost btn-sm" href="./terms.html" target="_blank" rel="noopener noreferrer">${esc(C[3])} · ${esc(versions.terms_version)}</a><a class="btn btn-ghost btn-sm" href="./privacy.html" target="_blank" rel="noopener noreferrer">${esc(C[4])} · ${esc(versions.privacy_version)}</a></div></section>`;
}
// Show first-layer notice and links before, not after, the checkboxes.
export function mountPlatformLegalNotice(form,versions=PLATFORM_LEGAL_VERSIONS){
 const terms=form?.elements?.terms?.closest('.field');if(terms)terms.insertAdjacentHTML('beforebegin',platformLegalNoticeHtml(versions));else form?.querySelector('.form-grid')?.insertAdjacentHTML('beforeend',platformLegalNoticeHtml(versions));
}
