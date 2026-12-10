import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { stageIntent, reserveStaged, commitReservationStatement, releaseExpired } from '../integrations/reservations.mjs';
import { fixture } from './fixtures.mjs';
import { drainOutbox, outboxStatement } from '../integrations/outbox.mjs';
function adapter(t) {
  const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());
  sql.exec(readFileSync(new URL('../integrations/outbox.sql',import.meta.url),'utf8'));
  return {sql,prepare:query=>({bind:(...args)=>({run:async()=>sql.prepare(query).run(...args),first:async()=>sql.prepare(query).get(...args),all:async()=>({results:sql.prepare(query).all(...args)})})})};
}
test('Durable outbox retries transient failures, preserves per-order order and isolates a blocked order',async t=>{
  const db=adapter(t);
  for(const [key,event] of [['O1','E1'],['O1','E2'],['O2','E3']]) await outboxStatement(db,key,event,'order_event',{kind:event}).run();
  const calls=[],now=1000000, transient=Object.assign(new Error(),{status:503});
  const first=await drainOutbox(db,async(_o,_d,id)=>{calls.push(id);if(id==='E1')throw transient;},{now});
  assert.equal(first.retry,1);assert.deepEqual(calls,['E1','E3']);
  await drainOutbox(db,async(_o,_d,id)=>{calls.push(id);},{now:now+15000});
  assert.deepEqual(calls,['E1','E3','E1','E2']);
  await outboxStatement(db,'O3','E4','order_event',{kind:'payment'}).run();
  const r=await drainOutbox(db,async()=>{throw Object.assign(new Error(),{status:409});},{now:now+15000});assert.equal(r.blocked,1);
});
test('Overlapping dispatchers share leases; source write and outbox insert roll back together',async t=>{
  const db=adapter(t);db.sql.exec('CREATE TABLE local_booking(id TEXT PRIMARY KEY); BEGIN; INSERT INTO local_booking VALUES(\'A\')');
  await outboxStatement(db,'A','E1','book',{}).run();db.sql.exec('ROLLBACK');
  assert.equal(db.sql.prepare('SELECT COUNT(*) n FROM partner_outbox').get().n,0);
  await outboxStatement(db,'A','E2','book',{}).run();const ids=[];
  await Promise.all([1,2].map(()=>drainOutbox(db,async(_op,_d,id)=>{ids.push(id);await Promise.resolve();},{now:1000})));
  assert.deepEqual(ids,['E2']);
});
test('Two-database reservation survives timeout, expires uncommitted offers and protects committed bookings',async t=>{
  const local=adapter(t),x=fixture(t),p=x.partner('Local'),c=x.campaign(p,'Deal',{discount:1000});x.asset(c,'LAUNCH');
  const intent=x.intent({code:'LAUNCH'}),accepted=x.api('quote',intent);
  const bridge={reserve:(order,d,q)=>x.api('book',{...d,order,expectedTotal:q.total,expectedCode:q.code,expectedDiscount:q.discount},'book:'+order),
    release:order=>x.api('release_reservation',{order},'release:'+order)};
  await stageIntent(local,'A',intent,accepted,1000);await stageIntent(local,'A',intent,accepted,1000);
  await assert.rejects(stageIntent(local,'A',{...intent,amount:1},accepted,1000));
  await reserveStaged(local,bridge,'A');await reserveStaged(local,bridge,'A');
  assert.equal((await releaseExpired(local,bridge,{now:1001})).released,1);
  assert.ok(x.db.prepare('SELECT cancelled FROM orders WHERE id=?').get('A').cancelled);
  await stageIntent(local,'B',intent,accepted,2000);await reserveStaged(local,bridge,'B');await commitReservationStatement(local,'B').run();
  assert.equal((await releaseExpired(local,bridge,{now:3000})).released,0);
  assert.equal(x.db.prepare('SELECT cancelled FROM orders WHERE id=?').get('B').cancelled,null);
  bridge.release('never-booked');
  assert.throws(()=>bridge.reserve('never-booked',intent,accepted),/released/);
});
