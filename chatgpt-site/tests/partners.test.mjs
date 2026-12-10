import assert from 'node:assert/strict';
import test from 'node:test';
import {initial,act,calc,view,sum} from '../src/model.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import service from '../dist/server/index.js';
const fixtures=()=>{const s=initial();s.orders=[];s.payouts=[];s.events=[];return s};
const book=(s,patch={})=>act(s,{type:'book',code:'PEAK100',item:'advance',customer:'new',source:'QR code',...patch},'customer','peak');
const op=(s,order,op,extra={})=>act(s,{type:'order',op,order,...extra},'admin','peak');
const admin=(s,a)=>act(s,a,'admin','peak');
const earn=(s,order)=>['collect','complete','approve'].forEach(step=>op(s,order,step));
const transfer=(s,amount)=>admin(s,{type:'payout',amount,partner:'peak'});
test('discount before commission, no commission on collection and no retroactive repricing',()=>{
 const s=fixtures(),{order,total,commission}=book(s,{extra:true});
 assert.equal(total,2299);assert.equal(commission,240);
 admin(s,{type:'setTerms',partner:'peak',rate:15,discount:0});
 assert.equal(calc(s.orders[0]).earned,0);assert.throws(()=>op(s,order,'approve'));
 op(s,order,'collect');assert.equal(calc(s.orders[0]).earned,0);
 op(s,order,'complete');assert.throws(()=>transfer(s,240));
 op(s,order,'approve');assert.equal(calc(s.orders[0]).ready,240);assert.equal(book(s).commission,315);
});
test('settled copy remains auditable, later refunds offset a new payout exactly once',()=>{
 const s=fixtures(),a=book(s);earn(s,a.order);transfer(s,240);
 assert.throws(()=>transfer(s,240));
 op(s,a.order,'refund',{amount:500});assert.equal(calc(s.orders[0]).ready,-60);
 const b=book(s);earn(s,b.order);transfer(s,180);
 assert.equal(s.payouts[0].amount,180);assert.equal(s.payouts[1].lines[0].amount,240);
 assert.equal(sum(s.orders,o=>calc(o).ready),0);
 assert.equal(sum(s.orders,o=>calc(o).earned),sum(s.payouts,'amount'));
 op(s,a.order,'refund',{amount:1499});assert.equal(calc(s.orders[1]).ready,-180);assert.throws(()=>op(s,a.order,'refund',{amount:1}));
});
test('cross-channel booking credits one partner, flags code changes and separates acquisition',()=>{
 const s=fixtures();const a=book(s,{channel:'WhatsApp',firstCode:'PULSE75',source:'Promo code'});
 assert.equal(s.orders[0].acquisition,'PULSE75');assert.equal(s.orders[0].partner,'peak');assert.equal(s.orders[0].channel,'WhatsApp');
 op(s,a.order,'collect');op(s,a.order,'complete');assert.throws(()=>op(s,a.order,'approve'));
 op(s,a.order,'release');op(s,a.order,'approve');assert.equal(calc(s.orders[0]).ready,240);
 const b=book(s,{code:'MEERAFIT',customer:'returning'});assert.equal(b.repeat,true);assert.equal(b.commission,0);assert.equal(s.orders[0].acquisition,'PULSE75');
});
test('same-day duplicate, suspension, cancellation and non-paying categories',()=>{
 const s=fixtures();admin(s,{type:'setTerms',partner:'peak',rate:12,discount:100,repeat:true});
 const first=book(s);book(s,{customer:'returning'});assert.equal(calc(s.orders[0]).status,'On hold');
 admin(s,{type:'changeState',partner:'peak',state:'Paused'});assert.throws(()=>book(s));
 op(s,first.order,'cancel');assert.equal(calc(s.orders[1]).earned,0);assert.throws(()=>op(s,first.order,'collect'));
 for(const code of ['GREENRX','CARENGP']){const r=book(s,{code});assert.equal(r.total,2099);assert.equal(r.commission,0);assert.throws(()=>admin(s,{type:'setTerms',partner:r.partner,rate:15,discount:150}))}
});
test('applicant must be approved; codes are unique, partner activity and tickets scoped',()=>{
 const s=fixtures(),payload={type:'apply',name:'West Gym',contact:'Noor Verma',area:'Sadar',code:'west90',kind:'Gym'};
 const p=act(s,payload,'customer','peak').partner;assert.throws(()=>book(s,{code:'WEST90'}));
 assert.throws(()=>act(s,{...payload,name:'East Gym'},'customer','peak'));
 admin(s,{type:'changeState',partner:p,state:'Active'});const r=book(s,{code:'WEST90'});
 const v=view(s,'partner',p);assert.equal(v.orders.length,1);
 for(const key of ['buyer','cost','item','net','acquisition'])assert.ok(!(key in v.orders[0]));
 assert.equal(view(s,'partner','peak').orders.length,0);
 assert.throws(()=>act(s,{type:'support',order:r.order,note:'Wrong partner'},'partner','peak'));
 const {ticket}=act(s,{type:'support',order:r.order,note:'Check amount'},'partner',p);
 admin(s,{type:'reply',id:ticket,note:'Checked.'});assert.equal(view(s,'partner',p).tickets[0].reply,'Checked.');
});
test('seed ledger balances match settlements and unapproved commissions for every partner',()=>{
 const s=initial();
 for(const p of s.partners){
  const rows=s.orders.filter(o=>o.partner===p.id);
  assert.equal(sum(rows,o=>calc(o).earned),sum(s.payouts.filter(x=>x.partner===p.id),'amount')+sum(rows,o=>calc(o).ready)+sum(rows.filter(o=>!o.approved),o=>calc(o).earned));
 }
});
test('Worker: signed-in and guest isolation, replay, stale revisions, cross-origin writes and role limits',async()=>{
 const db=new DatabaseSync(':memory:');db.exec(readFileSync('drizzle/0000_partner_sandbox.sql','utf8'));
 const env={DB:{prepare:q=>({bind:(...args)=>({first:()=>db.prepare(q).get(...args),run:()=>({meta:db.prepare(q).run(...args)})})})}};
 const fetchDemo=async({owner='owner',role='partner',body,cookie,origin='https://example.test'}={})=>{
  const headers={'content-type':'application/json',origin};if(owner)headers['oai-authenticated-user-id']=owner;
  if(cookie)headers.cookie=cookie;
  const res=await service.fetch(new Request('https://example.test/api/workspace?role='+role+'&partner=peak',{method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined}),env);
  return {status:res.status,setCookie:res.headers.get('set-cookie'),...await res.json()}
 };
 const checkout=await service.fetch(new Request('https://example.test/p/PEAK100?via=qr'),env);
 assert.equal(checkout.status,200);
 assert.match(await checkout.text(),/Opening partner workspace/);
 const guest=await fetchDemo({owner:null});
 assert.equal(guest.status,200);
 assert.equal(guest.revision,0);
 assert.match(guest.setCookie,/^__Host-biou-partners-guest=[\da-f-]+; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
 const cookie=guest.setCookie.split(';')[0];
 const payload={revision:0,key:crypto.randomUUID(),action:{type:'book',code:'PEAK100',item:'basic',source:'Referral link'}};
 assert.equal((await fetchDemo({owner:null,body:payload})).status,400);
 const guestBooking=await fetchDemo({owner:null,cookie,role:'customer',body:payload});
 assert.equal(guestBooking.status,200);
 assert.equal((await fetchDemo({owner:null,cookie,role:'admin'})).revision,1);
 const newGuest=await fetchDemo({owner:null});
 assert.equal(newGuest.revision,0);
 assert.notEqual(newGuest.setCookie,guest.setCookie);
 assert.equal((await fetchDemo({cookie})).revision,0);
 assert.equal((await fetchDemo({body:payload,origin:'https://outside.test'})).status,403);
 const once=await fetchDemo({body:payload,role:'customer'});assert.equal(once.status,200);
 const retry=await fetchDemo({body:payload,role:'customer'});assert.equal(retry.result.order,once.result.order);assert.equal(retry.revision,1);
 assert.equal((await fetchDemo({body:{...payload,key:crypto.randomUUID()}})).status,409);
 assert.equal((await fetchDemo({body:{revision:1,key:crypto.randomUUID(),action:{type:'reset'}}})).status,403);
 const mine=await fetchDemo(),other=await fetchDemo({owner:'other'});assert.equal(mine.data.orders.length,other.data.orders.length+1);
 assert.equal((await fetchDemo({role:'admin',body:{revision:1,key:crypto.randomUUID(),action:{type:'reset'}}})).status,200);
 assert.equal((await fetchDemo()).data.orders.length,other.data.orders.length);
 db.close();
});

test('a disputed referral can be denied without cancelling service or sharing internal notes',()=>{
 const s=fixtures(),a=book(s,{firstCode:'PULSE75'});
 const o=s.orders[0];
 assert.throws(()=>op(s,a.order,'decline',{reason:''}));
 op(s,a.order,'decline',{reason:'Unverified source for referral'});
 assert.equal(calc(o).potential,0);
 op(s,a.order,'collect');op(s,a.order,'complete');
 assert.equal(calc(o).sales,1999);assert.equal(calc(o).earned,0);assert.equal(calc(o).status,'Declined');
 assert.throws(()=>op(s,a.order,'approve'));assert.throws(()=>transfer(s,240));
 assert.equal(JSON.stringify(view(s,'partner','peak')).includes('Unverified source'),false);
 assert.equal(view(s,'admin','peak').orders[0].decisionNote,'Unverified source for referral');
});
