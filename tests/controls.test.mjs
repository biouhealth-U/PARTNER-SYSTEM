import test from 'node:test';
import assert from 'node:assert/strict';
import { day } from '../src/db.mjs';
import { fixture } from './fixtures.mjs';
import { configuration } from '../src/config.mjs';
test('A catalogue-provided spend cap preserves margin and attribution at low or unknown headroom',t=>{
  const x=fixture(t,{performance:true}),p=x.partner('Club','gym'),c=x.campaign(p,'Club',{model:'performance',rate:1000,discount:10000,evidence:'CONTRACT'});x.asset(c,'CLUB01');
  for(const budget of [null,18000,19000]) {
    const q=x.api('quote',x.intent({code:'CLUB01',incentiveBudget:budget}));assert.equal(q.code,'CLUB01');
    assert.equal(q.discount,budget===19000?10000:0);assert.equal(q.offerReason,budget===19000?null:'margin_floor');
  }
});
test('Changed prepared statement, failed transfer, retry and bank-matched exception have separate audit records',t=>{
  const x=fixture(t,{minimum:1,performance:true}),p=x.partner('Club','gym'),c=x.campaign(p,'Club',{model:'performance',rate:1000,evidence:'CONTRACT'});x.asset(c,'CLUB01');
  const q=x.book('A',x.intent({code:'CLUB01'}));x.complete('A',q.total);x.ops('review',{order:'A',decision:'approved',reason:'Checked'});
  x.now+=7*day;const b=x.ops('prepare_batch',{partner:p});x.verify({batch:b.batch,outcome:'failed',reason:'Bank rejected; no debit'});
  const b2=x.ops('prepare_batch',{partner:p});x.event('A','refund',{packageAmount:20000,collectionAmount:0});
  assert.throws(()=>x.verify({batch:b2.batch,outcome:'paid',reference:'UTR1',reason:'Review'}),/Liability changed/);
  x.verify({batch:b2.batch,outcome:'paid',reference:'UTR1',reason:'Statement matched amount before refund',bankMatched:true});
  assert.equal(x.db.prepare("SELECT COUNT(*) n FROM audit WHERE action='bank_matched_after_adjustment'").get().n,1);
});
test('Production config requires distinct secrets, HTTPS and an independent verifier',()=>{
  const env={PUBLIC_ORIGIN:'https://partner.example.invalid',STOREFRONT_URL:'https://store.example.invalid',WHATSAPP_NUMBER:'10000000000',
    CF_ACCESS_ISSUER:'https://example.cloudflareaccess.com',CF_ACCESS_AUD:'app',OPS_EMAILS:'one@example.invalid',FINANCE_EMAILS:'two@example.invalid',
    BOOKING_SECRET:'b'.repeat(40),AAYUG_SECRET:'a'.repeat(40),SESSION_SECRET:'s'.repeat(40)};
  assert.equal(configuration(env).performance,false);assert.throws(()=>configuration({...env,SESSION_SECRET:env.AAYUG_SECRET}));
  assert.throws(()=>configuration({...env,FINANCE_EMAILS:env.OPS_EMAILS}));assert.throws(()=>configuration({...env,PUBLIC_ORIGIN:'http://localhost'}));
});
