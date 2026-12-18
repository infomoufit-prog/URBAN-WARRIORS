// Static teaching models, signed-in Discover only. No account IDs, publication, catalogue, or contacts.
const license=(discipline,status)=>({issuer:'Federación de demostración · ficticia',discipline,kind:'competitor',status,season:'2026',valid_until:status==='expired'?'2025-12-31':'2027-12-31'});
export const SPORT_CARD_GUIDE=Object.freeze([
 {example:true,name:'Lucía «La Costa» Vega',zone:'Club de demostración',portrait:'./assets/brand/sport-card-guide/modelo-1.png',fights:10,wins:6,losses:3,draws:1,licenses:[license('Muay Thai','verified')]},
 {example:true,name:'Álex «Norte» Vidal',zone:'Club de demostración',portrait:'./assets/brand/sport-card-guide/modelo-2.png',fights:18,wins:12,losses:5,draws:1,licenses:[license('MMA','verified'),license('Kickboxing','expired')]},
 {example:true,name:'Samira «Punto Sur» León',zone:'Muay Thai · Club de demostración · Social desactivado · Historial no publicado',portrait:'./assets/brand/sport-card-guide/modelo-3.png',fights:null,wins:null,losses:null,draws:null,social_id:null,licenses:[]}
]);
