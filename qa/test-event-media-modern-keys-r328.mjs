import test from 'node:test';
import assert from 'node:assert/strict';
import {eventMediaGateway} from '../server/event-media-r324/netlify-adapter.mjs';
const web='https://kombax.es',project='https://poggsobhtutbuagjiydc.supabase.co';
const fakeId=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=fakeId(1),event=fakeId(2),room=fakeId(3),media=fakeId(4);
const userAuth='Bearer user_fixture_token_000000', png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+2y0AAAAASUVORK5CYII=','base64');
const env={KX_EVENTS_MEDIA_WEB_ORIGIN:web,KX_EVENTS_MEDIA_SUPABASE_URL:project,
 KX_EVENTS_MEDIA_PUBLISHABLE_KEY:'fixture-publishable',KX_EVENTS_MEDIA_EVENT_IDS:event,KX_EVENTS_MEDIA_ENABLED:'true'};
for(const [kind,service] of [['modern','sb_secret_FAKE_LOCAL_TEST_ONLY'],['legacy','legacy.fixture.jwt']]){
 test(kind+' key preserves scoped private media reads and user identity',async()=>{
  const calls=[];
  const gate=eventMediaGateway({...env,KX_EVENTS_MEDIA_SERVICE_ROLE_KEY:service},{codec:async()=>null,fetchImpl:async(url,{headers})=>{
   assert.equal(new URL(url).origin,project);
   calls.push(new URL(url).pathname);
   if(url.endsWith('/auth/v1/user')){
    assert.equal(headers.Authorization,userAuth);
    assert.equal(headers.apikey,env.KX_EVENTS_MEDIA_PUBLISHABLE_KEY);
    return Response.json({id:actor,email_confirmed_at:'confirmed',is_anonymous:false});
   }
   assert.equal(headers.apikey,service);
   assert.equal(headers.Authorization,kind==='modern'?undefined:'Bearer '+service);
   if(url.includes('/rest/v1/rpc/'))return Response.json(true);
   return new Response(png,{headers:{'content-type':'image/png'}});
  }});
  const res=await gate(new Request(web+'/.netlify/functions/kx-event-media-r324?eventId='+event+'&room='+room+'&id='+media,{headers:{authorization:userAuth}}));
  assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-store');
  assert.match(calls[1],/\/rest\/v1\/rpc\/app_kx_event_media_r321$/);
  assert.match(calls[2],/^\/storage\/v1\/object\/authenticated\/kx-private-event-media-r322\//);
  assert.equal(calls[3],calls[1]);assert.equal(calls.length,4);
 });
}