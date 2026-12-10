import fs from 'node:fs';
import {localBinding} from './d1-local.mjs';
import {DeskDB,day} from '../desk/core/db.mjs';
import {dashboard,report} from '../desk/core/report.mjs';
import {fields,dayStart,istDay} from '../desk/analytics.mjs';
const binding=localBinding(), sql=binding.sql, db=new DeskDB(binding);
const anchor=dayStart(Date.parse('2026-12-10T12:00:00Z')), first=anchor-89*day,end=anchor+day;
const run=(query,...args)=>sql.prepare(query).run(...args);
let sequence=217;
function random(){sequence=(Math.imul(sequence,1664525)+1013904223)>>>0;return sequence/4294967296;}
const partners=[
 ['mira','Mira Movement','creator','Dharampeth'],['stride','Stride Fitness','gym','Ramdaspeth'],
 ['olive','Olive Pharmacy','pharmacy','Civil Lines'],['loop','Loop Studio','social_collaborator','Bajaj Nagar'],
 ['terrace','Terrace Society','society','Pratap Nagar'],['work','Northfield Works','employer','Wardha Road']];
const assets=[
 ['mira','MIRA-REEL','Morning routine Reel','instagram','reel','@mira.example',1.15],['mira','MIRA-STORY','Q&A Story','instagram','story','@mira.example',.58],
 ['stride','STRIDE-CARD','Front desk card','offline','counter','',.78],['olive','OLIVE-QR','Pharmacy counter','offline','counter','',.63],
 ['loop','LOOP-VIDEO','Creator interview','youtube','video','@loop.example',.85],['loop','LOOP-BIO','Profile link','instagram','bio','@loop.example',.39],
 ['terrace','TERRACE-GROUP','Resident group','whatsapp','group','',.43],['work','NORTH-MAIL','Employee bulletin','website','post','',.31]];
const names=['Everyday health stories','Club member check-ins','Neighbourhood counter','Nagpur creator series','Resident wellness week','Employee wellness'];
sql.exec('BEGIN');
for(const [i,[key,name,kind,area]] of partners.entries()){
 run('INSERT INTO partners VALUES(?,?,?,?,?,?)',key,name,kind,area,'active',first-10*day);
 const model=['mira','loop'].includes(key)?'fixed':'tracking';
 run('INSERT INTO campaigns(id,partner,name,model,fixed,rate,discount,repeats,evidence,start,end,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
 'C-'+key,key,names[i],model,model==='fixed'?250000:0,0,0,0,model==='fixed'?'EXAMPLE-'+key:'',first-2*day,end+40*day,'active',first-3*day);
}
for(const [key,code,label,platform,format,handle] of assets)run('INSERT INTO placements VALUES(?,?,?,?,?,?,?,?,?)',code,'C-'+key,label,platform,format,handle,platform==='offline'?'print':'social',code==='MIRA-REEL'?'loop':null,first);
let seq=0,booking=0;
for(let n=0;n<90;n++){
 const date=first+n*day,at=date+10*3600000,trend=.65+n/125+.14*Math.sin(n*.39);
 for(const [key,code,,platform,,,weight] of assets){
  const views=Math.round((10+random()*18)*weight*trend*(n%7===5?1.18:1)), qr=platform==='offline';
  const v=Math.max(1,Math.floor(views*(.58+random()*.25))),leads=Math.floor(v*(.19+random()*.24)),orders=Math.min(leads,Math.floor(leads*(.5+random()*.55)));
  run('INSERT INTO opens VALUES(?,?,?,?)',code,qr?'qr':'link',date,views);
  for(let j=0;j<v;j++){const id='V'+(++seq);run('INSERT INTO visits VALUES(?,?,?,?,?,?)',id,code,qr?'qr':'link','example-'+seq,at,at);
   if(random()<.72)run('INSERT INTO actions VALUES(?,?,?)',id,random()<.34?'whatsapp':'website',at);}
  for(let j=0;j<leads;j++)run('INSERT INTO leads VALUES(?,?,?,?)','L'+(++seq),code,random()<.48?'whatsapp':'website',at);
  for(let j=0;j<Math.floor(leads*(qr?.82:.55));j++) run('INSERT INTO checkins VALUES(?,?,?,?,?)','DEMO-'+code+'-'+n+'-'+j,code,qr?'counter':'camp',qr?'barcode':'typed',at);
  for(let j=0;j<orders;j++){
   const oid='SP-'+String(++booking).padStart(5,'0'), completed=random()<.78,cancel=!completed&&random()<.32;
   const amount=[129900,179900,229900][Math.floor(random()*3)], fee=random()<.18?15000:0, paid=completed?amount+fee:0;
   const channel=qr?(random()<.7?'staff':'website'):random()<.4?'whatsapp':'website';
   const mode=channel==='staff'?'barcode':channel==='whatsapp'?'whatsapp_code':random()<.15?'manual':'visit';
   const refund=completed&&random()<.035?Math.round(amount/5):0, nnew=completed&&random()<.84;
   run('INSERT INTO orders(id,person,code,origin,channel,mode,sku,catalog_version,amount,collection,discount,rate,repeat,captured,collected,completed,cancelled,refund_package,refund_collection,cost,review,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
   oid,'fixture-'+oid,code,code,channel,mode,'EXAMPLE','S1',amount,fee,0,0,nnew?0:1,paid,completed?at:null,completed?at:null,cancel?at:null,refund,0,completed?Math.round(amount*.48):0,'open',at);
   if(nnew)run('INSERT INTO customers(person,origin,first_completed,first_order) VALUES(?,?,?,?)','fixture-'+oid,code,at,oid);
  }
  if(['instagram','youtube'].includes(platform)){const impressions=views*(17+Math.round(random()*21));run('INSERT INTO metrics VALUES(?,?,?,?,?)',code,istDay(date),impressions,Math.floor(impressions*.76),'creator_reported');}
 }
}
for(const [i,key] of ['mira','loop'].entries()){
 const time=anchor-(i===0?14:9)*day,a='A-'+key;
 run('INSERT INTO deliverables VALUES(?,?,?,?)','C-'+key,'evidence:EXAMPLE-'+key,'sample operations',time);
 run('INSERT INTO adjustments VALUES(?,?,?,?,?,?,?,?)',a,key,'C-'+key,null,250000,time+7*day,'accepted sponsorship deliverable',time);
 run('INSERT INTO expenses VALUES(?,?,?,?,?)','E-'+key,'C-'+key,(i+1)*35000,'Campaign materials',time);
 run('INSERT INTO batches(id,partner,total,status,prepared_by,confirmed_by,reference,note,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)',
 'S-'+key,key,250000,i?'prepared':'paid','sample operations',i?null:'sample finance',i?null:'EXAMPLE-SETTLED','Sample statement',time+7*day,time+7*day);
 run('INSERT INTO batch_items VALUES(?,?)','S-'+key,a);
}
run('INSERT INTO tickets VALUES(?,?,?,?,?)','T-101','olive','Replacement counter artwork','Printable QR is available in Placements.',anchor-2*day);
for(const [i,x] of [['create_placement','MIRA-STORY'],['record_native_metric','MIRA-REEL'],['prepare_settlement','S-loop'],['accept_deliverable','C-mira']].entries())
 run('INSERT INTO audit(actor,action,entity,detail,created) VALUES(?,?,?,?,?)','Sample operations',x[0],x[1],'Example programme activity',anchor-(i+1)*day);
sql.exec('COMMIT');
const state=await dashboard(db,{ops:true,finance:false});
state.orders=sql.prepare('SELECT id,created,code,channel,mode,amount,collection,discount,captured,completed,cancelled,review,reason,refund_package,refund_collection FROM orders ORDER BY created DESC,id DESC').all();
const days=[];
for(let i=0;i<90;i++){const t=first+i*day;for(const r of await report(db,null,t,t+day))days.push([istDay(t),r.code,...fields.map(k=>r[k])]);}
const fees=sql.prepare('SELECT campaign,created time,amount FROM adjustments').all(),expenses=sql.prepare('SELECT * FROM expenses').all();
fs.writeFileSync('desk/fixtures/example.json',JSON.stringify({anchor,state,days,fees,expenses}));
console.log('Prepared synthetic example with',state.partners.length,'partners and',state.orders.length,'bookings.');
sql.close();
