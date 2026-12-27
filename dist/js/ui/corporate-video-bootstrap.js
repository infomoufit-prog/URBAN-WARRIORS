import {installCorporateVideo} from './corporate-video.js';
import {introVideoCopy} from '../i18n/gateway-intro-r329-copy.js';
// A single observer owns the media lifecycle throughout identity and route switches.
installCorporateVideo(document.getElementById('app'),{copy:introVideoCopy});
