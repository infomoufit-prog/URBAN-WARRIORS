window.UW_CONFIG={supabase:{url:location.origin+'/disabled',anonKey:'qa-only'}};
const {backend}=await import('/js/core/backend.js');
const {openSportsOrganizationDrafts,openSportAthleteOrganizationInbox,insertSportAffiliations}=await import('/js/modules/sport-card-organizations.js');
const id='10000000-0000-4000-8000-000000000001', org='10000000-0000-4000-8000-000000000002', proposed='10000000-0000-4000-8000-000000000003';
const inbox=[];
window.sportQaTrace=[];
backend.globalReadRpc=async (name,args={})=>{sportQaTrace.push({name,args});
 if(name==='kx_sport_card_roster_r287')return args.p_kind==='club'?[{id,display_name:'Atleta prueba',can_propose:!inbox.length},{id:org,display_name:'No elegible',can_propose:false}]:[];
 if(name==='kx_sport_card_proposals_r287')return inbox;
 throw Error('Read not permitted in demo');
};
backend.globalWriteRpc=async (name,args={})=>{sportQaTrace.push({name,args});
 if(name==='kx_sport_card_propose_r287'&&args.p_competitor===id&&!inbox.length){inbox.push({id:proposed,org_name:'Club de prueba',org_kind:'club',status:'requested',show_on_card:false});return proposed;}
 if(name==='kx_sport_card_decide_r287'&&args.p_proposal===proposed){inbox[0].status=args.p_action;inbox[0].show_on_card=false;return id;}
 if(name==='kx_sport_card_visibility_r287'&&args.p_proposal===proposed&&inbox[0].status==='accepted'){inbox[0].show_on_card=args.p_show;return true;}
 throw Error('Write not permitted in demo');
};
document.querySelector('#club-card').onclick=()=>openSportsOrganizationDrafts(org,'club');
document.querySelector('#fed-card').onclick=()=>openSportsOrganizationDrafts(org,'federacion');
document.querySelector('#athlete-inbox').onclick=()=>openSportAthleteOrganizationInbox();
window.sportQaProject=()=>insertSportAffiliations(document.querySelector('#public-meta'),inbox[0]?.show_on_card?{creation_origin:{name:'Club de prueba'},collaborating_clubs:[{name:'Club de prueba'}]}:{});

document.body.dataset.sportQaReady='true';
