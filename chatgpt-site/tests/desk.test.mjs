import test from 'node:test';
import assert from 'node:assert/strict';
import {localBinding} from '../scripts/d1-local.mjs';
import {DeskDB,day} from '../desk/core/db.mjs';
import {staffAction,integration} from '../desk/core/service.mjs';
import {dashboard} from '../desk/core/report.mjs';
import {hmac} from '../desk/security.mjs';
import service from '../dist/server/index.js';
function fixture(t){
 const DB=localBinding();t.after(()=>DB.sql.close());
 const root='https://desk.example.invalid',owner='owner@example.invalid',finance='finance@example.invalid',env={DB,DESK_OWNER_EMAIL:owner,DESK_SESSION_SECRET:'s'.repeat(50),DESK_BOOKING_SECRET:'b'.repeat(50),DESK_AAYUG_SECRET:'a'.repeat(50),DESK_STOREFRONT:'https://store.example.invalid/packages',DESK_WHATSAPP:'10000000000'};
 const call=(path,{email,headers={},method='GET',body}={})=>service.fetch(new Request(root+path,{method,headers:{...(email?{'oai-authenticated-user-id':'account-'+email,'oai-authenticated-user-email':email}:{}),...headers},body}),env);
 const action=async(op,data,email=owner)=>{const r=await call('/api/action',{email,method:'POST',headers:{origin:root,'content-type':'application/json'},body:JSON.stringify({op,data})});const o=await r.json();if(!r.ok)throw Object.assign(Error(o.error),{status:r.status});return o;};
 const api=async(op,data,id='',scope='booking')=>{const body=JSON.stringify({op,data,eventId:id}),stamp=String(Math.floor(Date.now()/1000)),path='/api/integration/'+scope,secret=scope==='booking'?env.DESK_BOOKING_SECRET:env.DESK_AAYUG_SECRET;
 const r=await call(path,{method:'POST',headers:{'content-type':'application/json','x-biou-time':stamp,'x-biou-signature':await hmac(secret,stamp+'\nPOST\n'+path+'\n'+body)},body});const o=await r.json();if(!r.ok)throw Object.assign(Error(o.error),{status:r.status});return o;};
 async function setup(){
  const p=(await action('partner',{name:'Test Studio',kind:'creator',email:'creator@example.invalid'})).partner;
  const c=(await action('campaign',{partner:p,name:'Counter and creator',model:'fixed',fixed:75000,evidence:'CONTRACT-01',start:Date.now()-day,end:Date.now()+30*day})).campaign;
  await action('placement',{campaign:c,code:'REEL01',label:'Reel',platform:'instagram',format:'reel',medium:'social'});return {p,c};
 }
 return {DB,root,owner,finance,env,call,api,action,setup};
}
test('Public example is browsable, date filters change real fixture totals and the live workspace starts empty',async t=>{
 const f=fixture(t);
 const html=await (await f.call('/')).text();assert.match(html,/Partner Desk/);assert.match(html,/type="module"/);
 const sample=await (await f.call('/api/desk?workspace=sample&days=30')).json();
 const week=await (await f.call('/api/desk?workspace=sample&days=7')).json();
 const sum=x=>x.rows.reduce((n,r)=>n+r.visits,0);
 assert.ok(sum(sample)>sum(week));assert.ok(sample.economics.length);assert.equal(sample.partners.length,6);
 assert.equal((await f.call('/api/desk?workspace=live')).status,401);
 const live=await (await f.call('/api/desk?workspace=live',{email:f.owner})).json();assert.deepEqual(live.rows,[]);assert.equal(live.owner,true);
 assert.equal((await f.call('/api/statement')).status,401);
 assert.equal((await f.call('/desk/Bio-U-Partner-BRD.docx')).headers.get('content-type'),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 assert.equal(Buffer.from(await (await f.call('/desk/Bio-U-Partner-BRD.docx')).arrayBuffer()).subarray(0,2).toString(),'PK');
});
test('Applications, organisation membership, assisted views and access to finance are enforced on the server',async t=>{
 const f=fixture(t),{p}=await f.setup(), newcomer='applicant@example.invalid';
 const {partner}=await f.action('apply',{name:'Local collaborator',kind:'social_collaborator'},newcomer);
 await f.action('partner_status',{partner,status:'active',reason:'Checked application'});const info=await (await f.call('/api/desk',{email:newcomer})).json();
 assert.equal(info.role,'partner');assert.equal(info.partners.length,1);assert.notEqual(info.partners[0].id,p);assert.deepEqual(info.rows,[]);assert.equal(info.economics,undefined);
 await assert.rejects(f.action('staff_access',{email:newcomer,level:'finance',reason:'test'},newcomer),x=>x.status===403);
 await f.action('staff_access',{email:f.finance,level:'finance',reason:'Independent reviewer'});
 const fin=await (await f.call('/api/desk',{email:f.finance})).json();assert.equal(fin.canVerify,true);assert.equal(fin.canOperate,false);
});
test('Shared QR and Code 128, opt-in visit deduplication and neutral booking continue from another browser',async t=>{
 const f=fixture(t);await f.setup();
 const p=await (await f.call('/q/REEL01')).text(), token=p.match(/name="token" value="([^"]+)"/)[1];
 assert.match(await (await f.call('/art/REEL01/barcode.svg')).text(),/Code 128 REEL01/);
 assert.match(await (await f.call('/art/REEL01/qr.svg')).text(),/crispEdges/);
 const post=(path,params,cookie)=>f.call(path,{method:'POST',headers:{origin:f.root,cookie:cookie??''},body:new URLSearchParams({token,...params})});
 await post('/open/qr/REEL01',{});let r=await post('/go/qr/REEL01',{to:'website'});assert.equal(new URL(r.headers.get('location')).searchParams.get('bu_ref'),'REEL01');
 r=await post('/visit/qr/REEL01',{},'bu_measure=on');const jar='bu_measure=on; '+r.headers.get('set-cookie').split(';')[0];
 r=await post('/go/qr/REEL01',{to:'website'},jar);assert.ok(new URL(r.headers.get('location')).searchParams.get('bu_visit'));
 await post('/go/qr/REEL01',{to:'whatsapp'},jar);
 const dash=await (await f.call('/api/desk',{email:f.owner})).json();assert.deepEqual([dash.rows[0].pageViews,dash.rows[0].scans,dash.rows[0].websiteClicks,dash.rows[0].whatsappClicks],[1,1,1,1]);
 assert.match(await (await f.call('/sample/q/MIRA-REEL')).text(),/Sample referral/);assert.match(await (await f.call('/q/MIRA-REEL')).text(),/unavailable/);
});
test('Signed checkout and Aayug events persist, replay once, and keep cash, costs and refunds separate',async t=>{
 const f=fixture(t);await f.setup();
 const d={person:'a'.repeat(64),priorCompleted:false,amount:100000,collection:20000,incentiveBudget:0,sku:'CART',catalogVersion:'V1',code:'REEL01',channel:'whatsapp',entryMethod:'whatsapp_code'};
 assert.equal((await f.api('resolve',{code:'reel01'},'','aayug')).valid,true);
 await f.api('lead',{lead:'L1',channel:'whatsapp',code:'REEL01'},'L1','aayug');await f.api('lead',{lead:'L1',channel:'whatsapp',code:'REEL01'},'L1','aayug');
 await assert.rejects(f.api('quote',d,'','aayug'),x=>x.status===403);
 const q=await f.api('quote',d);const body={...d,order:'O1',expectedTotal:q.total,expectedDiscount:q.discount,expectedCode:q.code};
 const a=await f.api('book',body,'B1');assert.deepEqual(a,await f.api('book',body,'B1'));
 for(const [kind,amounts] of [['collection',{}],['complete',{}],['payment',{amount:q.total}],['cost',{amount:30000}],['refund',{packageAmount:10000,collectionAmount:0}]])
   await f.api('order_event',{order:'O1',kind,reference:'R-'+kind,...amounts},'E-'+kind);
 const s=await (await f.call('/api/desk',{email:f.owner})).json();const row=s.rows[0];
 assert.deepEqual([row.bookings,row.leads,row.acquired,row.paidCompleted,row.whatsappCodes,row.receipts,row.cost],[1,1,1,1,1,110000,30000]);
 assert.equal(s.economics[0].contribution,80000);assert.equal(s.orders[0].refund_package,10000);
});
test('Atomic D1 write set handles earned commission, a reviewed correction, refunds, and retention of historic acquisition',async t=>{
 const f=fixture(t),db=new DeskDB(f.DB),now=Date.now(),cfg={performance:true,minimum:1,holdDays:0,cadenceDays:0},staff={ops:true,email:f.owner};
 const act=(op,data)=>staffAction(db,{op,data},staff,now,cfg);
 const api=(op,data,eventId=crypto.randomUUID())=>integration(db,{op,data,eventId},'booking',now,cfg);
 const build=async code=>{const {partner}=await act('partner',{name:code,email:code+'@example.invalid',kind:'gym'});
 const {campaign}=await act('campaign',{partner,name:code,model:'performance',rate:1000,discount:5000,evidence:'contract-'+code,start:now-day,end:now+day});
 await act('placement',{campaign,code,label:code,platform:'offline',format:'counter'});return {partner,campaign};};
 const p=await build('CLUBA'),b=await build('CLUBB');
 const intent={person:'b'.repeat(64),amount:100000,collection:10000,priorCompleted:false,incentiveBudget:30000,code:'CLUBA',sku:'C',catalogVersion:'V',channel:'staff',entryMethod:'barcode'};
 const q=await api('quote',intent);await api('book',{...intent,order:'B',expectedCode:q.code,expectedTotal:q.total,expectedDiscount:q.discount});
 await assert.rejects(api('book',{...intent,order:'B2',expectedCode:q.code,expectedTotal:q.total,expectedDiscount:q.discount}),/reserves/);
 for(const [kind,input] of [['payment',{amount:q.total}],['collection',{}],['complete',{}],['refund',{packageAmount:5000,collectionAmount:10000}]])await api('order_event',{order:'B',kind,reference:kind,...input});
 await act('review',{order:'B',decision:'correct',code:'CLUBB',reason:'Verified credit'});await act('review',{order:'B',decision:'approved',reason:'Checked'});
 const s=await dashboard(db,staff);assert.equal(s.balances.find(x=>x.partner===p.partner).earned,0);assert.equal(s.balances.find(x=>x.partner===b.partner).earned,9000);
 assert.equal(s.rows.find(r=>r.code==='CLUBA').acquired,1);assert.equal((await api('quote',intent)).repeat,true);
});
test('Fixed creator fee settles only once with independent finance and retained evidence',async t=>{
 const f=fixture(t),{c,p}=await f.setup(),db=new DeskDB(f.DB),now=Date.now(),owner={ops:true,email:f.owner};
 await staffAction(db,{op:'deliverable',data:{campaign:c,proof:'evidence:QA-STORY'}},owner,now-10*day,{holdDays:7});
 await assert.rejects(f.action('deliverable',{campaign:c,proof:'evidence:QA-STORY'}),/already accepted/);
 await f.action('partner_status',{partner:p,status:'paused',reason:'Pilot ended'});
 const {batch}=await f.action('prepare_batch',{partner:p});await assert.rejects(f.action('verify_batch',{batch,outcome:'paid',reference:'BANK',reason:'Matched'}),x=>x.status===403);
 await f.action('staff_access',{email:f.finance,level:'finance',reason:'Finance verification'});
 await f.action('verify_batch',{batch,outcome:'paid',reference:'BANK',reason:'Evidence checked'},f.finance);
 const st=await (await f.call('/api/statement?batch='+batch,{email:'creator@example.invalid'})).text();assert.match(st,/75000/);
 const dash=await (await f.call('/api/desk',{email:f.owner})).json();assert.equal(dash.balances[0].paid,75000);
});
test('Independent operating requests cannot duplicate a shared code or leave a partial write set',async t=>{
 const f=fixture(t),{c}=await f.setup();const d={campaign:c,code:'DUP-CODE',label:'Second asset',platform:'instagram',format:'story'};
 const r=await Promise.allSettled([f.action('placement',d),f.action('placement',d)]);
 assert.equal(r.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.DB.sql.prepare("SELECT COUNT(*) n FROM placements WHERE code='DUP-CODE'").get().n,1);
});

test('A public referral rehearses its own placement and a sample statement contains just the selected batch',async t=>{
 const f=fixture(t);
 assert.match(await (await f.call('/sample/r/MIRA-REEL')).text(),/href="\/sample\/checkout\/MIRA-REEL"/);
 const checkout=await (await f.call('/sample/checkout/MIRA-REEL')).text();
 assert.match(checkout,/data-code="MIRA-REEL"/);assert.match(checkout,/rehearsal.js/);
 assert.equal((await f.call('/desk/rehearsal.js')).status,200);
 assert.equal((await f.call('/sample/checkout/NO-SUCH-CODE')).status,404);
 const sample=await (await f.call('/api/desk?workspace=sample')).json();
 const batches=[...new Set(sample.statement.map(r=>r.batch))];assert.ok(batches.length>1);
 const download=await (await f.call('/api/statement?workspace=sample&batch='+batches[0])).text();
 assert.ok(download.includes(batches[0]));assert.ok(!download.includes(batches[1]));
 const state=await (await f.call('/api/desk',{email:f.owner})).json();assert.deepEqual(state.orders,[]);
});
test('A new measured visit expires old browser matching identifiers and retains aggregate activity',async t=>{
 const f=fixture(t);await f.setup();const old=Date.now()-32*day;
 f.DB.sql.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?)').run('old','REEL01','link','old-private-match',old,old);
 const page=await (await f.call('/r/REEL01')).text(),token=page.match(/name="token" value="([^"]+)"/)[1];
 const r=await f.call('/visit/link/REEL01',{method:'POST',headers:{origin:f.root,cookie:'bu_measure=on'},body:new URLSearchParams({token})});
 assert.equal(r.status,204);assert.deepEqual({...f.DB.sql.prepare("SELECT code,visitor FROM visits WHERE id='old'").get()},{code:'REEL01',visitor:''});
});

test('Actual attendance is scoped, accepted once across staff and the booking service and independent of web visits or sales',async t=>{
 const f=fixture(t),{p}=await f.setup(),d={reference:'CAMP-057',setting:'camp',method:'barcode',code:'reel01'};
 await f.action('checkin',d);await f.api('checkin',{...d,code:'https://desk.example.invalid/q/REEL01'},'SOURCE-057');
 await assert.rejects(f.action('checkin',{...d,setting:'counter'}),e=>e.status===409);
 await assert.rejects(f.action('checkin',d,'creator@example.invalid'),e=>e.status===403);
 await assert.rejects(f.api('checkin',d,'BOT-057','aayug'),e=>e.status===403);
 const s=await (await f.call('/api/desk',{email:'creator@example.invalid'})).json();
 assert.deepEqual([s.rows[0].attendedVisits,s.rows[0].visits,s.rows[0].leads,s.rows[0].bookings],[1,0,0,0]);
 assert.equal(s.timeline.find(x=>x.kind==='attended').n,1);assert.ok(!JSON.stringify(s).includes('CAMP-057'));
 await f.action('partner_status',{partner:p,status:'paused',reason:'End of promotion'});
 await assert.rejects(f.action('checkin',{...d,reference:'CAMP-058'}),e=>e.status===409);
 const example=await (await f.call('/api/desk?workspace=sample')).json();assert.ok(example.rows.some(r=>r.attendedVisits>0));
});
