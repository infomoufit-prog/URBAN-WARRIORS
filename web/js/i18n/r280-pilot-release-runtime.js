import { PILOT_CLUB_RELEASE_COPY } from './r298-pilot-club-release-copy.js';
import { PILOT_INVITE_SENDER_COPY } from './r280-pilot-invite-sender-copy.js';
import { PILOT_SPORT_COPY } from './r280-pilot-sport-copy.js';
import { PILOT_ACCOUNT_COPY } from './r280-pilot-account-copy.js';
import { PILOT_NAVIGATION_COPY } from './r280-pilot-navigation-copy.js';
import { PILOT_OWNER_FINANCE_COPY } from './r280-pilot-owner-finance-copy.js';
import { PILOT_PUBLIC_DIRECTORY_COPY } from './r280-pilot-public-directory-copy.js';

const LANGUAGES=['en','fr','pt','it','de','th','fil'];
const rows=Object.assign(Object.create(null),
 Object.fromEntries(PILOT_PUBLIC_DIRECTORY_COPY.map(([source,...details])=>[source,details])),
 PILOT_SPORT_COPY,PILOT_INVITE_SENDER_COPY,PILOT_ACCOUNT_COPY,PILOT_NAVIGATION_COPY,PILOT_OWNER_FINANCE_COPY,PILOT_CLUB_RELEASE_COPY
);
export function localizePilotReleaseCopy(source,locale) {
 const index=LANGUAGES.indexOf(locale);
 return index<0?null:rows[source]?.[index]||null;
}
