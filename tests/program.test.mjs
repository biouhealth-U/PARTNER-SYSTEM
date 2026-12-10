import test from 'node:test';
import assert from 'node:assert/strict';
import { day } from '../src/db.mjs';
import { available } from '../src/finance.mjs';
import { dashboard } from '../src/report.mjs';
import { visit } from '../src/program.mjs';
import { fixture } from './fixtures.mjs';
const perf={performance:true,minimum:1};
function commercial(x,code='GYMONE') {
  const partner=x.partner(code,'gym'), campaign=x.campaign(partner,code,{model:'performance',rate:1000,discount:10000,evidence:'AGREEMENT'});
  x.asset(campaign,code);
  return {partner,campaign,code};
}
test('One creator, placements per platform and a joint campaign with one payee',t=>{
  const x=fixture(t),p=x.partner('Studio'),other=x.partner('Guest','social_collaborator');
  const c=x.campaign(p,'Launch',{model:'fixed',fixed:75000,evidence:'BRIEF-A'});
  x.asset(c,'REEL01',{assist:other});x.asset(c,'BIO001',{format:'bio'});
  assert.throws(()=>x.asset(c,'reel01'),/already exists/);
  const a=visit(x.db,'REEL01','link','anon',x.now), b=visit(x.db,'REEL01','link','anon',x.now+20);
  assert.equal(a,b); assert.notEqual(visit(x.db,'REEL01','qr','anon',x.now),a);
  const direct=x.book('B1',x.intent({code:'bio001',firstVisit:a,lastVisit:a}));assert.equal(direct.code,'BIO001');assert.equal(direct.origin,'REEL01');
  x.complete('B1',direct.total);
  x.ops('metric',{code:'REEL01',day:'2026-01-01',impressions:5000,reach:2200,source:'creator_reported'});
  x.ops('deliverable',{campaign:c,proof:'https://example.invalid/reel/1'});
  assert.throws(()=>x.ops('deliverable',{campaign:c,proof:'https://example.invalid/reel/1'}),/already accepted/);
  const g=dashboard(x.db,{partner:other}), s=dashboard(x.db,{ops:true});
  assert.equal(g.rows.length,1);assert.equal(g.rows[0].credit,'assist only');assert.deepEqual(g.balances,[]);
  assert.equal(g.rows[0].acquired,1);assert.equal(g.rows[0].impressions,5000);assert.equal(g.rows[0].paidCompleted,0);
  assert.equal(s.rows.find(r=>r.code==='BIO001').paidCompleted,1);assert.equal(s.economics[0].partnerFees,75000);
  assert.equal('economics' in g,false);assert.equal('orders' in g,false);assert.equal('receipts' in g.rows[0],false);
});
test('Creator and clinical categories cannot enter per-booking programmes; global switch closes new earning',t=>{
  const x=fixture(t,perf);
  for(const kind of ['creator','social_collaborator','agency','clinician','pharmacy']) {
    const p=x.partner(kind,kind);
    assert.throws(()=>x.campaign(p,'Perf',{model:'performance',rate:900,evidence:'REF'}));
    if(['pharmacy','clinician'].includes(kind)) assert.throws(()=>x.campaign(p,'Fee',{model:'fixed',fixed:100,evidence:'REF'}));
  }
  const {code}=commercial(x);
  x.cfg.performance=false;assert.equal(x.api('quote',x.intent({code})).rate,0);
});
test('Abandonment, cancellation, service before capture and repeat status govern first offer',t=>{
  const x=fixture(t,perf),{code}=commercial(x);
  const d=x.intent({code}), q=x.book('FIRST',d);
  assert.equal(q.total,110000);assert.throws(()=>x.book('OTHER',d),/reserves/);
  x.event('FIRST','cancel');const second=x.book('SECOND',d);assert.equal(second.discount,10000);
  x.event('SECOND','collection');x.event('SECOND','complete');
  assert.throws(()=>x.book('PARALLEL',d),/reserves/);
  x.event('SECOND','payment',{amount:110000});
  assert.equal(x.api('quote',d).discount,0);assert.equal(x.api('quote',d).repeat,true);
  assert.equal(x.api('quote',x.intent({person:'b'.repeat(64),code,priorCompleted:true})).discount,0);
});
test('Exact request replay and provider duplicate do not double-book, double-charge or double-count costs',t=>{
  const x=fixture(t),d=x.intent(),q=x.api('quote',d);
  const data={...d,order:'B',expectedTotal:q.total,expectedDiscount:0,expectedCode:null};
  const first=x.api('book',data,'intent1');assert.deepEqual(x.api('book',data,'intent1'),first);
  assert.throws(()=>x.api('book',{...data,amount:1},'intent1'),/reused/);
  x.event('B','payment',{amount:120000},'BANK-1');assert.equal(x.event('B','payment',{amount:120000},'BANK-1').duplicate,true);
  x.event('B','cost',{amount:30000},'LAB-1');x.event('B','cost',{amount:30000},'LAB-1');
  assert.throws(()=>x.event('B','cost',{amount:100},'LAB-1'),/conflicts/);
  assert.equal(x.db.prepare('SELECT cost FROM orders').get().cost,30000);
});
test('Locked quote, manual barcode, WhatsApp entry, expired links, campaign costs and channel scope',t=>{
  const x=fixture(t),p=x.partner('Local'),c=x.campaign(p,'Print',{discount:500});x.asset(c,'COUNTER');
  const d=x.intent({code:'counter',entryMethod:'barcode',channel:'staff'}),q=x.api('quote',d);
  assert.throws(()=>x.api('book',{...d,order:'B',expectedTotal:q.total+1,expectedDiscount:q.discount,expectedCode:q.code}),/Quote changed/);
  x.book('B',d);const order=x.book('W',x.intent({person:'b'.repeat(64),code:'COUNTER',entryMethod:'whatsapp_code',channel:'whatsapp'}));
  x.complete('W',order.total);
  x.api('lead',{lead:'ENQ1',channel:'whatsapp',code:'COUNTER'},'L1','aayug');
  assert.throws(()=>x.api('order_event',{},'F1','aayug'),/cannot perform/);
  x.ops('expense',{campaign:c,reference:'INVOICE1',amount:10000,reason:'Print'});
  const s=dashboard(x.db,{ops:true});assert.equal(s.rows[0].barcodeBookings,1);assert.equal(s.rows[0].whatsappCodes,1);
  assert.equal(s.rows[0].visits,0);assert.equal(s.rows[0].leads,1);assert.equal(s.economics[0].contribution,109500);
  x.ops('close_campaign',{campaign:c,reason:'Finished'});
  assert.equal(x.api('resolve',{code:'counter'}).valid,false);assert.throws(()=>x.api('quote',d),/expired or paused/);
});
test('Only settled net package receipts affect commission; refunded fees and unincurred costs stay separate',t=>{
  const x=fixture(t,perf),p=commercial(x),q=x.book('B',x.intent({code:p.code}));
  x.complete('B',q.total);x.ops('review',{order:'B',decision:'approved',reason:'Verified'});
  x.event('B','refund',{packageAmount:0,collectionAmount:20000},'R1');
  assert.equal(x.db.prepare('SELECT SUM(amount) s FROM adjustments').get().s,9000);
  x.event('B','refund',{packageAmount:10000,collectionAmount:0},'R2');
  x.event('B','cost',{amount:12000});
  assert.deepEqual(available(x.db,p.partner,x.now),[]);x.now+=7*day;
  assert.equal(available(x.db,p.partner,x.now).reduce((s,r)=>s+r.amount,0),8000);
  const row=dashboard(x.db,{ops:true}).economics[0];assert.equal(row.netReceipts,80000);assert.equal(row.incurredCost,12000);assert.equal(row.contribution,60000);
});
test('Paused partner settles earned money with independent bank verification and post-payment reversal',t=>{
  const x=fixture(t,perf),p=commercial(x),q=x.book('A',x.intent({code:p.code}));x.complete('A',q.total);
  x.ops('review',{order:'A',decision:'approved',reason:'Reconciled'});x.ops('partner_status',{partner:p.partner,status:'paused',reason:'End recruitment'});
  assert.throws(()=>x.ops('prepare_batch',{partner:p.partner}),/minimum/);x.now+=7*day;
  const b=x.ops('prepare_batch',{partner:p.partner});assert.equal(b.total,9000);
  assert.throws(()=>x.verify({batch:b.batch,outcome:'paid',reason:'bank',reference:'X'},{email:'ops@example.invalid',finance:true}),/second named person/);
  x.verify({batch:b.batch,outcome:'paid',reference:'BANK1',reason:'Statement matched'});
  x.event('A','refund',{packageAmount:90000,collectionAmount:0});
  assert.equal(available(x.db,p.partner,x.now).reduce((s,a)=>s+a.amount,0),-9000);
  assert.throws(()=>x.ops('prepare_batch',{partner:p.partner}),/interval/);
});
test('Correction moves earnings once and preserves acquisition and charged price',t=>{
  const x=fixture(t,perf),a=commercial(x,'ORIGIN'),b=commercial(x,'CREDIT'),q=x.book('A',x.intent({code:a.code}));
  x.complete('A',q.total);x.ops('review',{order:'A',decision:'correct',code:b.code,reason:'Documented correction'});
  const totals=x.db.prepare('SELECT partner,SUM(amount) n FROM adjustments GROUP BY partner').all();
  assert.equal(totals.find(r=>r.partner===a.partner).n,0);assert.equal(totals.find(r=>r.partner===b.partner).n,9000);
  assert.equal(x.db.prepare('SELECT origin FROM customers').get().origin,'ORIGIN');
  const c=x.campaign(b.partner,'Different',{discount:1});x.asset(c,'NEWAMT');
  assert.throws(()=>x.ops('review',{order:'A',decision:'correct',code:'NEWAMT',reason:'Review'}),/Different customer price/);
});
test('Pre-service full refunds release the first offer; refunded unpaid commission does not reduce unrelated balances',t=>{
  const x=fixture(t,perf),a=commercial(x),d=x.intent({code:a.code});const q=x.book('FIRST',d);
  x.event('FIRST','payment',{amount:q.total});x.event('FIRST','refund',{packageAmount:90000,collectionAmount:20000});
  const follow=x.book('AGAIN',d);x.complete('AGAIN',follow.total);x.event('AGAIN','refund',{packageAmount:45000,collectionAmount:0});
  x.ops('review',{order:'AGAIN',decision:'held',reason:'Reconcile'});
  assert.deepEqual(available(x.db,a.partner,x.now+10*day),[]);
});
test('Applications, partner support and staff response stay scoped',t=>{
  const x=fixture(t);const email='pending@example.invalid',actor={email};
  const {partner}=x.ops('apply',{name:'Applicant',kind:'social_collaborator',email:'ignored@example.invalid'},actor);
  assert.equal(x.db.prepare('SELECT email FROM memberships').get().email,email);
  assert.throws(()=>x.campaign(partner,'Too soon'),/Activate/);x.ops('partner_status',{partner,status:'active',reason:'Approved'});
  const {ticket}=x.ops('ticket',{subject:'Replace artwork'},{email,partner});
  x.ops('answer_ticket',{ticket,response:'New asset ready.'});
  assert.equal(dashboard(x.db,{partner}).tickets[0].response,'New asset ready.');
  assert.throws(()=>x.ops('metric',{}, {email,partner}),/Operations access/);
});

test('Staff-confirmed counter and camp visits count without a booking and cannot be duplicated or credited twice', t=>{
 const x=fixture(t),p=x.partner('host'),c=x.campaign(p,'Public camp');x.asset(c,'SOCIAL01');
 const d={reference:'REG-97',code:'https://desk.example.invalid/q/SOCIAL01',setting:'camp',method:'qr'};
 assert.deepEqual(x.ops('checkin',d),{reference:'REG-97',code:'SOCIAL01'});
 assert.deepEqual(x.ops('checkin',d),x.api('checkin',d,'EV-97'));
 assert.throws(()=>x.ops('checkin',{...d,setting:'counter'}),/different details/);
 assert.throws(()=>x.api('checkin',d,'EV-BOT','aayug'),/cannot perform/);
 assert.throws(()=>x.ops('checkin',d,{partner:p,email:'host@example.invalid'}),/Operations/);
 const row=dashboard(x.db,{partner:p}).rows[0];assert.deepEqual([row.attendedVisits,row.visits,row.leads,row.bookings],[1,0,0,0]);
 x.ops('partner_status',{partner:p,status:'paused',reason:'End of promotion'});
 assert.throws(()=>x.ops('checkin',{...d,reference:'REG-98'}),/inactive/);
 assert.equal(x.ops('checkin',d).reference,'REG-97');
});
