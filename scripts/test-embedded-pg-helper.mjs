// A real PostgreSQL check is optional and starts a fresh local loopback-only instance.
// This helper never connects to a DB URL supplied by users or production configuration.
import assert from 'node:assert/strict';
export async function openIsolatedPg({label='kx-pg',embeddedModule=process.env.KX_EMBEDDED_PG_MODULE}={}){
 // All business-day fixtures run with Madrid civil dates, even on a UTC runner.
 if(!embeddedModule){const {PGlite}=await import('@electric-sql/pglite');const db=new PGlite();await db.exec("set time zone 'Europe/Madrid'");return {db,secondConnection:null};}
 const [{default:EmbeddedPostgres},{mkdtemp,rm},{tmpdir},{join},{randomBytes},{createServer}]=await Promise.all([
  import(embeddedModule),import('node:fs/promises'),import('node:os'),import('node:path'),import('node:crypto'),import('node:net')]);
 const probe=createServer();await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve)});const {port}=probe.address();await new Promise(resolve=>probe.close(resolve));
 const dir=await mkdtemp(join(tmpdir(),label+'-'));const pg=new EmbeddedPostgres({databaseDir:join(dir,'db'),user:'postgres',password:randomBytes(24).toString('hex'),port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:e=>console.error(e)});
 let primary,secondConnection;
 try{await pg.initialise();await pg.start();primary=pg.getPgClient();await primary.connect();secondConnection=pg.getPgClient();await secondConnection.connect();await Promise.all([primary.query("set time zone 'Europe/Madrid'"),secondConnection.query("set time zone 'Europe/Madrid'")]);const version=(await primary.query('show server_version_num')).rows[0].server_version_num;assert.ok(Number(version)>=170000&&Number(version)<180000);console.log('Real PostgreSQL '+version+' loopback / two sessions');
  const db={exec:sql=>primary.query(sql),query:(sql,params)=>primary.query(sql,params),close:async()=>{try{await Promise.allSettled([secondConnection.end(),primary.end()]);}finally{await pg.stop();await rm(dir,{recursive:true,force:true});}}};return {db,secondConnection};
 }catch(error){await Promise.allSettled([primary?.end(),secondConnection?.end(),pg.stop()]);await rm(dir,{recursive:true,force:true});throw error;}
}
export async function waitForLock(db,connection){for(let i=0;i<80;i++){await db.query('select pg_stat_clear_snapshot()');const row=(await db.query('select wait_event_type from pg_stat_activity where pid=$1',[connection.processID])).rows[0];if(row?.wait_event_type==='Lock')return true;await new Promise(r=>setTimeout(r,15));}return false;}
