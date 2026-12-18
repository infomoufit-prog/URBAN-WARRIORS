import test from 'node:test';
import assert from 'node:assert/strict';
import {clubGroupAccess} from '../web/js/modules/club-group-access.js';
const club='a1234567-0000-4000-8000-000000000001',member='a1234567-0000-4000-8000-000000000002',room='a1234567-0000-4000-8000-000000000003',notice='a1234567-0000-4000-8000-000000000004';
test('exact source routes offers to R329 only while notices remain R299',async()=>{
 let phase='pending';
 const ops=[];
 const rpc={
 globalReadRpc:async(name,req)=>{
   ops.push([name,req]);
   if(name==='app_kx_group_available_r306')return true;
   if(name==='app_kx_group_command_r299')return {canManage:false,rooms:[{id:notice,kind:'notices'}]};
   assert.equal(name,'app_kx_club_private_rooms_r329');
   assert.equal(req.p_club,club);
   if(req.p_action==='list')return {rooms:phase==='accepted'?[{id:room,title:'Private'}]:[],invitations:phase==='pending'?[{id:room,title:'Private'}]:[]};
   if(req.p_action==='history'){if(phase!=='accepted')throw Error('denied'); return [{author_id:member,body:'Yo'}];}
   throw Error('unexpected '+name);
 },
 globalWriteRpc: async(name,req)=>{
   assert.equal(name,'app_kx_club_private_rooms_r329');
   assert.equal(req.p.roomId,room);
   assert.equal(req.p_club,club);
   ops.push([name,req]);
   phase=req.p_action==='accept'?'accepted':'pending';return {ok:true};
 }};
 const a=clubGroupAccess(club,rpc,member);
 assert.equal(await a.available(),true);
 const pending=await a.command('rooms');
 assert.deepEqual(pending.rooms.map(x=>x.id),[notice]);
 assert.deepEqual(pending.invitations,[{id:room,title:'Private'}]);
 await a.command('accept_invitation',{roomId:room});
 assert.equal(ops.at(-1)[1].p_action,'accept');
 assert.equal((await a.command('rooms')).rooms.at(-1).privateProtocol,'r329');
 assert.equal((await a.command('history',{roomId:room})).messages[0].mine,true);
 phase='revoked';
 assert.deepEqual((await a.command('rooms')).rooms.map(x=>x.id),[notice]);
 await assert.rejects(a.command('history',{roomId:room}),/denied/);
 assert.equal(ops.at(-1)[0],'app_kx_club_private_rooms_r329');
 phase='pending';
 await a.command('decline_invitation',{roomId:room});
 assert.equal(ops.at(-1)[1].p_action,'decline');
});
