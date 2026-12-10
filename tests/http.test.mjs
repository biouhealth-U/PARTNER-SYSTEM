import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { generateKeyPairSync, sign as signToken } from 'node:crypto';
import { createHandler } from '../src/http.mjs';
import { accessVerifier } from '../src/auth.mjs';
import { fixture } from './fixtures.mjs';
import { aayugBridge } from '../integrations/aayug.mjs';
import { checkoutBridge, checkoutIntent } from '../integrations/booking.mjs';
import { customerKey, landingCode, landingTouch, rememberTouch } from '../integrations/client.mjs';
import { barcodeSvg, barcodeSymbols, qrSvg } from '../src/artwork.mjs';
import { csv } from '../src/report.mjs';

async function web(t) {
  const x=fixture(t), cfg=x.cfg, p=x.partner('Studio'),c=x.campaign(p,'Launch');x.asset(c,'REEL01');
  const server=createServer(createHandler(x.db,cfg,{clock:()=>x.now,identity:async h=>{
    if(!h)throw Object.assign(new Error('Sign in'),{status:401});return h;
  }}));
  server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>new Promise(r=>{server.close(r);server.closeAllConnections();}));
  const base='http://127.0.0.1:'+server.address().port;
  const http=(path,opts={})=>fetch(base+path,{redirect:'manual',...opts});
  const headers={origin:cfg.origin,'user-agent':'ordinary browser'};
  const post=(path,data,more={})=>http(path,{method:'POST',headers:{...headers,...more},body:new URLSearchParams(data)});
  return {x,http,post,base,headers,p};
}
test('Shared QR, opted-in visit and storefront reservation through the real signed adapter',async t=>{
  const {x,http,post,base,p}=await web(t);
  const page=await (await http('/q/reel01')).text();assert.match(page,/Use this code on Bio U/);
  const token=page.match(/name="token" value="([^"]+)"/)[1];
  assert.equal((await post('/open/qr/REEL01',{token})).status,204);
  await post('/open/qr/REEL01',{token},{'user-agent':'facebookexternalhit/1'});
  await post('/visit/qr/REEL01',{token});assert.equal(x.db.prepare('SELECT COUNT(*) n FROM visits').get().n,0);
  const direct=await post('/go/qr/REEL01',{token,to:'website'});assert.equal(landingCode(direct.headers.get('location')),'REEL01');
  assert.equal(landingTouch(direct.headers.get('location')),null);
  const mark=await post('/visit/qr/REEL01',{token},{cookie:'bu_measure=on'});
  const jar=mark.headers.getSetCookie().map(h=>h.split(';')[0]).join('; ');
  const go=await post('/go/qr/REEL01',{token,to:'website'},{cookie:jar});
  const url=go.headers.get('location');const touch=landingTouch(url);assert.ok(touch);
  assert.equal(new URL(url).searchParams.get('utm_source'),'instagram');
  const clock=()=>x.now, bridge=checkoutBridge({origin:base,secret:x.cfg.secret,clock});
  const intent=await checkoutIntent({customerSecret:'x'.repeat(32),customerId:'ACCOUNT-1',priorCompleted:false,
    catalog:{sku:'CART-1',version:'V3',packagePaise:210000,collectionPaise:0},cart:rememberTouch(null,touch,x.now)});
  const accepted=await bridge.quote(intent);assert.equal(accepted.code,'REEL01');
  await bridge.reserve('B1',intent,accepted);await bridge.reserve('B1',intent,accepted);
  await bridge.event('B1','collection','COLLECT-1');await bridge.event('B1','complete','FULFIL-1');
  await bridge.event('B1','payment','BILL-1',{amount:210000});
  const response=await http('/api/dashboard',{headers:{'cf-access-jwt-assertion':'studio@example.invalid'}});
  const dash=await response.json();assert.equal(dash.partners[0].id,p);assert.equal(dash.rows[0].paidCompleted,1);
  assert.equal(dash.rows[0].scans,1);assert.equal(dash.rows[0].pageViews,1);assert.equal(dash.rows[0].websiteClicks,1);
  assert.equal(dash.rows[0].visits,1);
  assert.equal((await http('/portal',{headers:{'cf-access-jwt-assertion':'studio@example.invalid'}})).status,200);
  assert.equal((await http('/api/export',{headers:{'cf-access-jwt-assertion':'studio@example.invalid'}})).status,200);
});
test('WhatsApp click, confirmed lead and booking are separate; manual codes survive without analytics consent',async t=>{
  const {x,http,post,base}=await web(t),page=await (await http('/r/REEL01')).text(),token=page.match(/name="token" value="([^"]+)"/)[1];
  const go=await post('/go/link/REEL01',{token,to:'whatsapp'},{'sec-gpc':'1'});
  const text=new URL(go.headers.get('location')).searchParams.get('text');
  const bot=aayugBridge({origin:base,secret:x.cfg.botSecret,clock:()=>x.now});
  const code=await bot.readCode(text);assert.equal(code,'REEL01');
  assert.equal(x.db.prepare('SELECT COUNT(*) n FROM leads').get().n,0);
  await bot.confirmedEnquiry('ENQUIRY-2',code);await bot.confirmedEnquiry('ENQUIRY-2',code);
  assert.equal(x.db.prepare('SELECT COUNT(*) n FROM leads').get().n,1);
  assert.equal(x.db.prepare('SELECT COUNT(*) n FROM orders').get().n,0);
  assert.equal(x.db.prepare('SELECT COUNT(*) n FROM visits').get().n,0);
  const expired=await (await http('/q/UNKNOWN')).text();assert.match(expired,/book directly/i);
  assert.equal((await http('/art/REEL01/qr.svg')).headers.get('content-type'),'image/svg+xml');
  assert.equal((await http('/art/REEL01/barcode.svg')).status,200);
});
test('Private dashboard, finance permissions, signed integrations and scoped exports fail closed',async t=>{
  const {x,http,base}=await web(t);
  assert.equal((await http('/api/dashboard')).status,401);
  const denied=await http('/api/action',{method:'POST',headers:{origin:x.cfg.origin,'cf-access-jwt-assertion':'studio@example.invalid','content-type':'application/json'},body:JSON.stringify({op:'prepare_batch',data:{}})});
  assert.equal(denied.status,403);
  assert.equal((await http('/api/export',{headers:{'cf-access-jwt-assertion':'other@example.invalid'}})).status,403);
  const addr='/api/integration/booking';
  assert.equal((await http(addr,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,401);
  const wrong=checkoutBridge({origin:base,secret:'wrong',clock:()=>x.now});await assert.rejects(wrong.quote(x.intent()),e=>e.status===401);
  const stale=checkoutBridge({origin:base,secret:x.cfg.secret,clock:()=>x.now-600000});await assert.rejects(stale.quote(x.intent()),e=>e.status===401);
  const dash=await (await http('/api/dashboard?from=2026-02-30',{headers:{'cf-access-jwt-assertion':'ops@example.invalid'}})).json();assert.match(dash.error,/date/i);
});
test('Cloudflare identity validates issuer, kid, RSA signature, audience and expiry',async()=>{
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048}),issuer='https://example.invalid',now=Date.now();
  const key={...publicKey.export({format:'jwk'}),kid:'fixture'};
  const check=accessVerifier(issuer,'PORTAL',async()=>Response.json({keys:[key]}));
  const make=(changes={})=>{
    const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
    const unsigned=enc({alg:'RS256',kid:'fixture'})+'.'+enc({iss:issuer,aud:['PORTAL'],email:'Ops@example.invalid',exp:now/1000+100,...changes});
    return unsigned+'.'+signToken('RSA-SHA256',Buffer.from(unsigned),privateKey).toString('base64url');
  };
  assert.equal(await check(make(),now),'ops@example.invalid');
  for(const change of [{iss:'wrong'},{aud:['other']},{exp:now/1000-1},{nbf:now/1000+300}]) await assert.rejects(check(make(change),now),e=>e.status===401);
});
test('Machine readable artwork, CSV cells, first-touch expiry and keyed identities',async()=>{
  assert.deepEqual(barcodeSymbols('ABC'),[104,33,34,35,1,106]);
  assert.match(barcodeSvg('ABC'),/Code 128 ABC/);assert.match(qrSvg('https://example.invalid/q/ABC'),/crispEdges/);
  assert.match(csv([{label:'=formula',amount:-100}]),/"'=formula","-100"/);
  let cart=rememberTouch(null,'v1',1000);cart=rememberTouch(cart,'v2',2000);
  assert.equal(cart.first.id,'v1');assert.equal(cart.last.id,'v2');
  assert.equal(rememberTouch(cart,null,32*86400000).first,null);
  assert.notEqual(await customerKey('s'.repeat(32),'01'),await customerKey('s'.repeat(32),'02'));
});
