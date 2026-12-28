import {state} from '../core/state.js';
// Kept as a cache-busted compatibility entry point. The route now selects
// Premium directly; a DOM observer cannot distinguish shared finance navigation.
// Finanzas Premium necesita una actualización is shown by the bound legacy fallback.
addEventListener('uw-finance-v2-retry',async()=>{if(state.route!=='finance')return;const session=state.session;const {renderFinance}=await import('./finance.js');if(state.route==='finance'&&state.session===session)await renderFinance();});
