// All amounts are in whole rupees. These policies are examples, not live Bio U terms.
export const catalogue=[
 {id:'basic',name:'Full Body Basic',price:1570,cost:310},
 {id:'advance',name:'Full Body Advanced',price:2099,cost:600},
 {id:'complete',name:'Full Body Comprehensive',price:3499,cost:1260},
 {id:'metabolic',name:'Diabetes & Kidney Checkup',price:1699,cost:480},
 {id:'heart',name:'Heart Health Checkup',price:1799,cost:480}
];
export const types=['Gym','Pharmacy','Doctor','Creator','Housing society','Corporate'];
export const channels=['Referral link','QR code','Promo code','Staff entry','WhatsApp'];
export const dateKey=(ms=Date.now())=>new Date(ms+19800000).toISOString().slice(0,10);
export const day=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const tracking=type=>['Doctor','Pharmacy'].includes(type);
export const sum=(rows,key)=>rows.reduce((t,r)=>t+(typeof key==='function'?key(r):r[key]||0),0);
const safe=(v,n=50)=>String(v??'').trim().replace(/\s+/g,' ').slice(0,n);
const rule=(v,m)=>{if(!v)throw new Error(m)};
const num=(v,max)=>{rule(v!==''&&v!=null&&Number.isSafeInteger(+v)&&+v>=0&&+v<=max,'Use a whole number between 0 and '+max+'.');return +v};
const find=(items,id)=>{const r=items.find(x=>x.id===id);rule(r,'That record is no longer available. Refresh and try again.');return r};
export function offer(p,repeat=false){
 const eligible=!tracking(p.type)&&(!repeat||p.repeat);
 return {rate:eligible?p.rate:0,discount:eligible?p.discount:0};
}
export function calc(o){
 const sales=o.state==='Completed'?o.collected:0;
 const base=Math.max(0,sales-o.extra);
 const earned=o.declined?0:Math.round(base*o.rate/100);
 const potential=!o.declined&&['Booked','Collected'].includes(o.state)?Math.round((o.total-o.extra)*o.rate/100):0;
 const due=earned-o.settled;
 const status=o.state==='Cancelled'?'Cancelled':o.state==='Refunded'?'Refunded':o.hold?'On hold':o.declined?'Declined':!o.rate?'Tracked':o.state!=='Completed'?'Pending':due===0?'Paid':due<0?'Adjustment':o.approved?'Approved':'In review';
 return {status,earned,potential,sales,base,due,ready:!o.hold&&o.approved?due:Math.min(0,due),net:sales-earned-(['Completed','Refunded'].includes(o.state)?o.cost+300:0)};
}
function order(p,item,buyer,source,channel,date,id,index,repeat=false,extra=0){
 const {rate,discount}=offer(p,repeat);
 return {id,partner:p.id,code:p.code,buyer,source,channel,date,index,repeat,item:item.id,price:item.price,cost:item.cost,extra,discount,total:item.price-discount+extra,rate,
 state:'Booked',collected:0,approved:false,settled:0,hold:'',refunded:0};
}
export function initial(today=dateKey()){
 const partners=[
 ['peak','Peak Fitness','Arjun Kulkarni','Gym','Dharampeth','PEAK100',12,100,'Active'],
 ['pulse','Pulse Studio','Neha Joshi','Gym','Bajaj Nagar','PULSE75',10,75,'Active'],
 ['green','Green Cross Pharmacy','Ritika Kale','Pharmacy','Sadar','GREENRX',0,0,'Active'],
 ['fit','Fit with Meera','Meera Naik','Creator','Manish Nagar','MEERAFIT',15,100,'Active'],
 ['lotus','Lotus Residency','Aaditya Roy','Housing society','Wardha Road','LOTUS50',10,50,'Active'],
 ['care','Prakash Clinic','Dr. V. Rao','Doctor','Ramdaspeth','CARENGP',0,0,'Active'],
 ['forge','Forge Fitness','Rohan Patil','Gym','Sitabuldi','FORGE',12,100,'Paused'],
 ['edge','Edge Athletics','Rhea Das','Gym','Civil Lines','EDGEFIT',10,50,'Pending'],
 ['work','Worknest Nagpur','Vivek Shah','Corporate','Hingna','WORK100',10,100,'Pending']
 ].map(([id,name,contact,type,area,code,rate,discount,state],i)=>({id,name,contact,type,area,code,rate,discount,state,repeat:id==='pulse',since:day(today,i<7?-151:-2),method:i%2?'Bank transfer':'UPI',account:!i?'peak•••@upi':'Demo account ••'+(22+i)}));
 const s={partners,orders:[],payouts:[],traffic:[],events:[],tickets:[],seq:8100,seen:{},receipts:[],version:1};
 let random=811;const rnd=()=>((random=(1664525*random+1013904223)>>>0)/4294967296);
 const peak=[2,2,3,1,2,3,4,2,1,3,3,2,4,3,2,2,3,4,5,3,2,3,2,4,3,5,4,3,5,4];
 for(let n=119;n>=0;n--){
  const date=day(today,-n);
  for(const [i,p] of partners.slice(0,7).entries()){
   if(i===6&&n<16)continue;
   const count=i===0&&n<30?peak[29-n]:Math.floor((i===0?4:i===1?3:2)*rnd());
   const link=Math.floor(rnd()*7+count*2+(i?0:3)),qr=Math.floor(rnd()*5+count+(i?0:2));
   s.traffic.push({date,partner:p.id,link,qr});
   for(let k=0;k<count;k++){
    const seq=++s.seq; const channel=channels[Math.floor(rnd()*5)];
    const o=order(p,catalogue[Math.floor(rnd()*catalogue.length)],'seed-'+seq,channel,channel==='Staff entry'?'Staff':channel==='WhatsApp'?'WhatsApp':'Website',date,'BU-'+seq,seq);
    // Some acquired customers later book again, sometimes through a different partner.
    const earlier=seq%6===0?s.orders.findLast(x=>x.date<=day(today,-n-25)&&!x.repeat&&x.state==='Completed'&&(seq%12===0?x.partner!==p.id:x.partner===p.id)):null;
    if(earlier){
     o.repeat=true;o.buyer=earlier.buyer;o.acquisition=earlier.code;
     Object.assign(o,offer(p,true));o.total=o.price-o.discount+o.extra;
    }
    const chance=rnd(); o.state=chance<0.048?'Cancelled':n<3&&chance<.34?'Booked':n<4&&chance<.46?'Collected':'Completed';
    if(i===0&&n===0){o.source=channels[[2,1,0,1][k]];o.channel='Website';o.state=['Completed','Collected','Booked','Completed'][k]}
    if(['Completed','Collected'].includes(o.state))o.collected=o.total;
    if(o.state==='Completed'&&o.rate){o.approved=n>=4;if(n===5&&i===0&&!s.orders.some(x=>x.hold)){o.hold='Check the referral source';o.approved=false}}
    s.orders.push(o);
   }
  }
 }
 s.orders.reverse();
 for(const p of partners){
  if(!p.rate)continue;
  for(const cutoff of [91,61,31,10]){
   const items=s.orders.filter(o=>o.partner===p.id&&o.date<=day(today,-cutoff)&&calc(o).ready>0);
   if(items.length) settlement(s,p,items,day(today,-cutoff+1),'DEMO'+(920000+s.payouts.length));
  }
 }
 for(const p of partners.filter(p=>p.state==='Active')){
  const pay=s.payouts.find(r=>r.partner===p.id);
  if(pay)s.events.push({id:'p-'+p.id,date:pay.date,partner:p.id,by:'Bio U',label:'Payout recorded',detail:pay.id+' · ₹'+pay.amount.toLocaleString('en-IN')});
 }
 s.events.unshift({id:'start',date:today,partner:'peak',by:'Bio U',label:'New referral',detail:s.orders.find(o=>o.partner==='peak').id+' · QR code'});
 return s;
}
function settlement(s,p,items,date,ref){
 const amount=sum(items,o=>calc(o).ready);
 rule(amount>0,'No positive balance to pay.');
 rule(!s.payouts.some(x=>x.ref===ref),'That reference is already recorded.');
 const lines=items.map(o=>({id:o.id,amount:calc(o).ready}));
 const payout={id:'PS-'+(4021+s.payouts.length),partner:p.id,date,ref,method:p.method,account:p.account,amount,lines};
 items.forEach((o,i)=>o.settled+=lines[i].amount);
 s.payouts.unshift(payout);return payout;
}
export function view(s,role,id){
 const returningAvailable=!!s.lastBuyer&&s.orders.some(o=>o.buyer===s.lastBuyer&&!['Cancelled','Refunded'].includes(o.state));
 const admin=role==='admin',pid=id||'peak',p=find(s.partners,pid);
 const list=xs=>admin?xs:xs.filter(x=>x.partner===pid);
 const options=s.partners.filter(x=>x.state==='Active'||x.id===pid).map(({id,name,code,state,type,area,discount,rate,repeat})=>({id,name,code,state,type,area,discount,rate,repeat}));
 const key=admin?'admin':pid;
 if(role==='customer')return {returningAvailable,options,partners:[],orders:[],events:[],traffic:[],tickets:[],payouts:[],catalogue:catalogue.map(({cost,...item})=>item)};
 return {returningAvailable,options,partners:admin?s.partners:[p],orders:list(s.orders).map(o=>{
  const data={...o,...calc(o)};
  if(admin)return data;
  const {buyer,cost,net,item,hold,decisionNote,acquisition,firstCode,...rest}=data;
  return {...rest,hold:hold?'Under review':''};
 }),payouts:list(s.payouts),traffic:list(s.traffic),events:list(s.events).filter(e=>admin||!e.private).slice(0,120),
 seen:s.seen[key]||'',tickets:list(s.tickets),catalogue:catalogue.map(({cost,...item})=>item)};
}

export function act(s,a,role,pid,now=Date.now()){
 const today=dateKey(now),admin=role==='admin';
 const uid=()=>String(++s.seq);
 const log=(partner,label,detail,priv=false)=>{s.events.unshift({id:'E'+uid(),date:today,by:admin?'Bio U':role==='customer'?'Checkout':'Partner',partner,label,detail,private:priv});s.events=s.events.slice(0,600)};
 const partner=()=>find(s.partners,admin?(a.partner||pid):pid);
 const ensureAdmin=()=>rule(admin,'Only Bio U can make this change.');
 const byCode=code=>s.partners.find(p=>p.code===safe(code,16).toUpperCase()&&p.state==='Active');
 if(a.type==='seen'){s.seen[admin?'admin':pid]=s.events.find(e=>admin||(e.partner===pid&&!e.private))?.id||'';return}
 if(a.type==='visit'){
  const p=byCode(a.code);rule(p,'This referral is unavailable.');
  let t=s.traffic.find(x=>x.partner===p.id&&x.date===today);
  if(!t){t={date:today,partner:p.id,link:0,qr:0};s.traffic.push(t)}
  t[a.via==='qr'?'qr':'link']++;return;
 }
 if(a.type==='apply'||a.type==='create'){
  if(a.type==='create')ensureAdmin();
  const type=a.kind,code=safe(a.code,22).toUpperCase(),name=safe(a.name),area=safe(a.area,35),contact=safe(a.contact);
  rule(types.includes(type)&&name.length>=2&&contact.length>=2&&area.length>=2,'Add the business, contact, category and locality.');
  rule(/^[A-Z0-9]{4,15}$/.test(code),'Use 4–15 letters or numbers for the code.');
  rule(!s.partners.some(p=>p.code===code||p.name.toLowerCase()===name.toLowerCase()),'This partner or referral code already exists.');
  const applied=a.type==='apply',disabled=tracking(type);
  const p={id:'p'+uid(),name,area,contact,type,code,rate:disabled?0:applied?10:num(a.rate,20),discount:disabled?0:applied?50:num(a.discount,300),repeat:!disabled&&!applied&&!!a.repeat,state:applied?'Pending':'Active',since:today,method:'UPI',account:'Demo account ••'+String(s.seq).slice(-2)};
  s.partners.unshift(p);log(p.id,applied?'Application received':'Partner added',p.name+' · '+type);
  return {partner:p.id};
 }
 if(a.type==='setTerms'||a.type==='changeState'){
  ensureAdmin();const p=partner();
  if(a.type==='setTerms'){
   const old=p.rate+'% / ₹'+p.discount;
   rule(!tracking(p.type),'This category supports tracking only.');
   p.rate=num(a.rate,20);p.discount=num(a.discount,300);p.repeat=!!a.repeat;
   log(p.id,'Terms updated',old+' to '+p.rate+'% / ₹'+p.discount+' · '+(p.repeat?'Every booking':'First booking only'));
  }else{
   rule(({Active:['Paused'],Pending:['Active','Declined'],Paused:['Active'],Declined:['Pending']})[p.state]?.includes(a.state),'Choose a valid partner action.');
   p.state=a.state;log(p.id,'Partner status changed',p.name+' · '+p.state);
  }return;
 }
 if(a.type==='book'){
  const p=byCode(a.code);rule(p,'Enter an active partner code.');
  const item=find(catalogue,a.item);
  const src=channels.includes(a.source)?a.source:'Promo code';
  if(src==='Staff entry')ensureAdmin();
  const known=a.customer==='repeat';const buyer=known?'demo-existing':a.customer==='returning'&&s.lastBuyer?s.lastBuyer:'demo-'+uid();
  const previous=s.orders.filter(o=>o.buyer===buyer&&!['Cancelled','Refunded'].includes(o.state));
  const repeat=known||previous.length>0;
  const ix=Number(uid());const o=order(p,item,buyer,src,admin?'Staff':a.channel==='WhatsApp'?'WhatsApp':'Website',today,'BU-'+ix,ix,repeat,a.extra?300:0);
  if(a.firstCode&&byCode(a.firstCode))o.firstCode=byCode(a.firstCode).code;
  o.acquisition=previous.at(-1)?.acquisition||previous.at(-1)?.code||(known?'Direct':o.firstCode||o.code);
  if(!known)s.lastBuyer=buyer;
  if(o.firstCode&&o.firstCode!==p.code)o.hold='Entered code differs from the original referral. Confirm ownership.';
  if(a.flagged&&admin)o.hold='Manual check requested by staff.';
  if(repeat&&o.rate&&previous.some(item=>item.partner===p.id&&item.date===today&&item.item===o.item))o.hold='Possible duplicate: same customer, package and partner today.';
  if(a.quotedTotal!==undefined)rule(a.quotedTotal===o.total,'Offer changed. Refresh to review the new total.');
  s.orders.unshift(o);log(p.id,'Booking received',o.id+' · '+src);
  return {order:o.id,partner:p.id,total:o.total,repeat,commission:calc(o).potential};
 }
 if(a.type==='order'){
  ensureAdmin();const o=find(s.orders,a.order),op=a.op;const c=calc(o);
  let label='';
  if(op==='collect'){rule(o.state==='Booked','Only an open booking can be collected.');o.state='Collected';o.collected=o.total;label='Payment collected'}
  else if(op==='complete'){rule(o.state==='Collected'&&o.collected===o.total,'Record the full payment first.');o.state='Completed';label='Service completed'}
  else if(op==='approve'){rule(c.status==='In review','Only completed, paid referrals can be approved.');o.approved=true;label='Commission approved'}
  else if(op==='cancel'){rule(o.state==='Booked','Refund a paid booking instead.');o.state='Cancelled';o.hold='';label='Booking cancelled'}
  else if(op==='hold'){rule(['In review','Approved','Pending'].includes(c.status),'This commission cannot be held.');o.hold=safe(a.reason,140);rule(o.hold.length>=3,'Enter a reason for the hold.');o.approved=false;label='Commission on hold'}
  else if(op==='release'){rule(o.hold,'This referral is not on hold.');o.hold='';o.approved=false;label='Hold cleared'}
  else if(op==='decline'){
   rule(o.hold&&o.rate&&!o.settled,'Only a disputed, unsettled commission can be declined.');
   const note=safe(a.reason,140);rule(note.length>=3,'Record why the commission is not eligible.');
   o.declined=true;o.approved=false;o.decisionNote=note;o.hold='';label='Commission declined';
   log(o.partner,'Review decision',o.id+' · '+note,true);
  }
  else if(op==='refund'){
   rule(['Collected','Completed'].includes(o.state),'There is no payment to refund.');
   const amount=num(a.amount,o.collected);rule(amount>0,'Enter an amount to refund.');
   rule(o.state==='Completed'||amount===o.collected,'Before completion, refund the full payment.');
   o.refunded+=amount;o.collected-=amount;
   if(!o.collected){o.state='Refunded';o.hold=''}
   if(!o.settled)o.approved=false;
   label='Refund recorded · ₹'+amount;
  }else throw Error('Unknown order action.');
  log(o.partner,label,o.id+' · '+calc(o).status);return {order:o.id};
 }
 if(a.type==='payout'){
  ensureAdmin();const p=partner();
  const items=s.orders.filter(o=>o.partner===p.id&&calc(o).ready!==0);
  rule(p.state==='Active','Resume this partner before settling the balance.');
  rule(items.length&&sum(items,o=>calc(o).ready)===a.amount,'The payout amount has changed. Review the balance again.');
  const po=settlement(s,p,items,today,'SIM'+uid());log(p.id,'Payout recorded',po.id+' · ₹'+po.amount.toLocaleString('en-IN'));return {payout:po.id};
 }
 if(a.type==='support'){
  const p=partner(),note=safe(a.note,240);rule(note.length>=4,'Add a short description.');
  if(a.order)rule(find(s.orders,a.order).partner===p.id,'Choose your own referral.');
  const ticket={id:'Q-'+uid(),partner:p.id,order:a.order||'',note,date:today,reply:''};
  s.tickets.unshift(ticket);log(p.id,'Support request opened',ticket.id+(a.order?' · '+a.order:''));return {ticket:ticket.id};
 }
 if(a.type==='reply'){ensureAdmin();const t=find(s.tickets,a.id);rule(!t.reply,'Already resolved.');t.reply=safe(a.note,240);rule(t.reply.length>=3,'Enter a response.');log(t.partner,'Support request resolved',t.id);return}
 if(a.type==='method'){
  const p=partner();rule(['UPI','Bank transfer'].includes(a.method),'Select a payout method.');
  p.method=a.method;p.account=(a.method==='UPI'?'Demo UPI ••':'Demo bank ••')+p.id.slice(-2).toUpperCase();
  log(p.id,'Payout method updated',p.method);return;
 }
 if(a.type==='reset'){ensureAdmin();Object.assign(s,initial(today),{lastBuyer:null});return}
 throw Error('Action unavailable.');
}

