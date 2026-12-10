import {ic} from './icons.js';
import {chart,spark,waves,qr,showPoint,save,exportCsv} from './visuals.js';
const $=s=>document.querySelector(s),root=$('#root'),modal=$('#modal'),notice=$('#toast');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=v=>(v<0?'−':'')+'₹'+Math.abs(v).toLocaleString('en-IN',{maximumFractionDigits:0});
const pct=n=>Number(n.toFixed(1))+'%';
const plus=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const date=(d,long=false)=>new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',...(long?{year:'numeric'}:{}),timeZone:'UTC'});
const sum=(list,get)=>list.reduce((s,r)=>s+(typeof get==='function'?get(r):r[get]||0),0);
const group=(arr,key)=>Object.groupBy(arr,x=>x[key]);
const initials=name=>esc(name.split(' ').filter(Boolean).map(x=>x[0]).slice(0,2).join('').toUpperCase());
const pidKey='biou-preview-partner',getLocal=(k)=>{try{return localStorage.getItem(k)}catch{return null}},putLocal=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const savedId=getLocal(pidKey),getPath=()=>location.pathname.match(/^\/p\/([A-Z0-9]{4,15})\/?$/i)?.[1]?.toUpperCase();
const channelIcons={'Referral link':'link','Promo code':'tag','QR code':'qr','Staff entry':'user','WhatsApp':'msg'};
const types=['Gym','Pharmacy','Doctor','Creator','Housing society','Corporate'];
const locked=t=>['Doctor','Pharmacy'].includes(t);
const demoCustomer=getPath();
const roleFromHash=()=>location.hash.startsWith('#admin')?'admin':location.hash==='#checkout'?'customer':'partner';
let role=demoCustomer?'customer':roleFromHash(),pid=demoCustomer?'peak':savedId||'peak',page=location.hash.slice(1).split('/')[1]||'overview';
let data,rev,today,period=30,metric='earned',listPage=0,query='',filter='All',sourceFilter='All',person='All',busy=false,drawer='',timer,partnerState='All',payTab='Ready',sort='Newest',loadingId=0;
let directCode=demoCustomer||'',via=new URLSearchParams(location.search).get('via')==='qr'?'QR code':'Referral link',firstCode=directCode,offline=false;
const navs={partner:[['overview','overview','Overview'],['referrals','people','Referrals'],['payouts','wallet','Payouts'],['promote','megaphone','Promote']],admin:[['overview','overview','Overview'],['partners','store','Partners'],['referrals','people','Referrals'],['payouts','wallet','Payouts'],['activity','activity','Activity']]};
const A=()=>role==='admin',me=()=>data.partners.find(x=>x.id===pid)||data.partners[0],who=id=>data.partners.find(p=>p.id===id)||data.options.find(p=>p.id===id);
const trackingView=()=>role==='partner'&&locked(me()?.type);
const visibleNav=()=>navs[role].filter(([key])=>key!=='payouts'||!trackingView());
const active=()=>me()?.state==='Active',scope=()=>A()?'Bio U':me().name;
const toast=(msg)=>{clearTimeout(timer);(modal.open?modal:document.body).append(notice);notice.innerText=msg;notice.classList.add('show');timer=setTimeout(()=>notice.classList.remove('show'),3100)};
const btn=(act,txt,icon='',cls='btn',attrs='')=>`<button type="button" class="${cls}" data-act="${act}" ${attrs}>${icon?ic(icon,18):''}${txt}</button>`;
const iconBtn=(act,icon,label,cls='iconbtn')=>btn(act,'',icon,cls,`aria-label="${esc(label)}" title="${esc(label)}"`);
const badge=(status)=>`<span class="badge ${['Active','Approved','Completed','Resolved','Paid'].includes(status)?(status==='Paid'?'teal':'green'):['Collected','Tracked','In review'].includes(status)?'blue':['On hold','Refunded','Adjustment','Declined'].includes(status)?'rust':['Pending','Booked','Open'].includes(status)?'gold':'gray'}">${esc(status)}</span>`;
const options=(pairs,selected)=>pairs.map(pair=>{let [v,l]=Array.isArray(pair)?pair:[pair,pair];return `<option value="${esc(v)}" ${String(v)===String(selected)?'selected':''}>${esc(l)}</option>`}).join('');
const select=(name,pairs,selected,label,icon='')=>`<label class="select ${icon?'with-icon':''}">${icon?ic(icon,17):''}<select name="${name}" aria-label="${esc(label)}">${options(pairs,selected)}</select>${ic('down',16)}</label>`;
const periodSelect=()=>select('period',[[7,'Last 7 days'],[30,'Last 30 days'],[60,'Last 60 days'],[120,'Last 120 days']],period,'Reporting period','calendar');
const empty=(label,desc='',act='',ct='')=>`<div class="empty">${ic('file',26)}<b>${label}</b>${desc?`<p>${desc}</p>`:''}${act?btn(act,ct,'','btn outline'):''}</div>`;
const num=(n)=>n.toLocaleString('en-IN');
const help=(s)=>`<div class="info">${ic('info',17)}<span>${s}</span></div>`;
const logo=()=>`<span class="brand"><img src="/bio-u-logo.svg" alt="Bio U"><span></span>Partners</span>`;
const referralUrl=(p=me(),source='link')=>location.origin+'/p/'+p.code+(source==='qr'?'?via=qr':'');
const range=offset=>{const end=plus(today,-offset*period);return [plus(end,1-period),end]};
function records(list,offset=0){const [start,end]=range(offset);return list.filter(x=>x.date>=start&&x.date<=end)}
const summary=(orders,traffic)=>{
 const visits=sum(traffic,t=>t.link+t.qr),live=orders.filter(o=>!['Cancelled','Refunded'].includes(o.state));
 const linkBookings=live.filter(o=>['QR code','Referral link'].includes(o.source)).length;
 return {earned:sum(orders,'earned'),sales:sum(orders,'sales'),visits,bookings:live.length,completed:live.filter(o=>o.state==='Completed').length,rate:visits?100*linkBookings/visits:0,net:sum(orders,'net'),ready:sum(orders,'ready'),customers:new Set(live.map(o=>o.buyer)).size};
};
const format=(key,n)=>key==='rate'?pct(n):['visits','bookings','customers','completed'].includes(key)?num(n):rs(n);
function series(offset=0){
 const start=range(offset)[0],step=period===7?1:period/15;
 const orders=group(records(data.orders,offset),'date'),traffic=group(records(data.traffic,offset),'date');
 return Array.from({length:period/step},(_,i)=>{
  let first=plus(start,i*step);let d=Array.from({length:step},(_,k)=>plus(first,k));
  return {label:step===1?date(first):date(first)+'–'+date(d.at(-1)),...summary(d.flatMap(k=>orders[k]||[]),d.flatMap(k=>traffic[k]||[]))};
 });
}
const api=()=>'/api/workspace?'+new URLSearchParams({role,partner:pid});
async function request(action=null){
 const key=crypto.randomUUID(),body=action?JSON.stringify({action,key,revision:rev}):null;
 const config=action?{method:'POST',body,headers:{'Content-Type':'application/json'}}:{cache:'no-store'};
 let response;
 try{response=await fetch(api(),config)}catch{response=await fetch(api(),config)}
 const r=await response.json();
 if(!response.ok){if(response.status===409){close();await reload()}if(response.status===404&&pid!=='peak'){pid='peak';putLocal(pidKey,pid);await reload()}throw Error(r.error||'Could not load the demo.')}
 return r;
}
function apply(r){data=r.data;rev=r.revision;today=r.today}
async function reload(){
 const key=++loadingId;
 try{const r=await request();if(key!==loadingId)return;apply(r);render()}
 catch(e){if(key!==loadingId)return;root.innerHTML=`<div class="loading">${logo()}<p>${esc(e.message)}</p>${btn('reload','Try again','restart')}</div>`}
}
async function mutate(action,after,success=''){
 if(busy)return;busy=true;document.body.classList.add('busy');
 const err=$('#formerror');if(err)err.textContent='';
 try{
  const r=await request(action);apply(r);close();if(action.type!=='reset')render();
  if(after)await after(r.result||{});
  if(success)toast(success);
 }catch(e){const f=$('#formerror');if(f)f.textContent=e.message;else toast(e.message)}
 finally{busy=false;document.body.classList.remove('busy')}
}
function resetFilters(){filter=sourceFilter=person=partnerState='All';listPage=0;query='';sort='Newest';payTab='Ready'}
async function go(dest,newRole=role,newPid=pid,opts={}){
 close();const changed=role!==newRole||pid!==newPid;
 role=newRole;pid=newPid;page=dest;
 if(newRole==='partner')putLocal(pidKey,pid);
 resetFilters();metric=A()?'sales':'earned';
 if(opts.filter)filter=opts.filter;
 if(opts.person)person=opts.person;
 if(opts.partnerState)partnerState=opts.partnerState;
 if(opts.tab)payTab=opts.tab;
 if(opts.period)period=opts.period;
 const destUrl=role==='customer'&&directCode?'/p/'+directCode+(via==='QR code'?'?via=qr':''):'/prototype#'+(role==='customer'?'checkout':role+'/'+page);
 if(location.pathname+location.search+location.hash!==destUrl)history.pushState({pid,role,page},'',destUrl);
 if(changed){root.innerHTML='<div class="loading">Opening workspace…</div>';await reload()}else render();
 window.scrollTo({top:0,behavior:'instant'});
}
function topbar(){
 const p=me(),unread=data.events[0]&&data.events[0].id!==data.seen;
 return `<header class="mast"><div class="frame header-inner"><button class="no-btn" aria-label="Bio U Partners overview" data-act="nav:overview">${logo()}</button>
 <nav class="mainnav" aria-label="Main sections">${visibleNav().map(([id,i,l])=>btn('nav:'+id,l,i,'navitem '+(page===id?'current':''),page===id?'aria-current="page"':'')).join('')}</nav>
 <div class="account">${btn('switch',`<span>${A()?'Admin':'Partner'}<span class="hide-sm"> view</span></span>${ic('down',15)}`,'','role-switch','aria-label="Switch preview: partner or Bio U admin"')}
 <button class="notice" aria-label="Notifications" data-act="notifications">${ic('bell',21)}${unread?'<i></i>':''}</button>
 <button class="avatar" aria-label="Account and demo settings" data-act="profile">${A()?'BU':initials(p.contact)}</button></div></div></header>`;
}
function heading(title,sub,buttons,cls=''){
 return `<div class="heading ${cls}"><div><h1>${title}</h1><div class="subtitle">${sub}</div></div><div class="actions">${buttons}</div></div>`;
}
function overview(){
 const p=me(),admin=A();
 const values=summary(records(data.orders),records(data.traffic)),past=summary(records(data.orders,1),records(data.traffic,1));
 const curr=series(),last=series(1);
 const metrics=admin?[['sales','Net sales','rupee','mint'],['bookings','Bookings','booking','blue'],['earned','Commission','wallet','lilac'],['net','Contribution','trend','apricot']]:trackingView()?[['visits','Referral visits','cursor','mint'],['bookings','Bookings','booking','blue'],['completed','Completed','check','lilac'],['rate','Conversion rate','target','apricot']]:[['earned','Total earnings','wallet','mint'],['visits','Referral visits','cursor','blue'],['bookings','Bookings','booking','lilac'],['rate','Conversion rate','target','apricot']];
 const hero=admin?heading('Partner overview',`${data.partners.filter(x=>x.state==='Active').length} active partners <span class="middot">·</span> Nagpur ${demoTag()}`,periodSelect()+btn('create','Add partner','plus')):heading(`Welcome back, ${esc(p.contact.split(' ')[0])}`,`<span class="business">${ic('store',16)}${esc(p.name)}</span><span class="middot">·</span><span>${esc(p.area)}, Nagpur</span> ${demoTag()}`,periodSelect()+btn('share','Share referral','share','btn solid',!active()?'disabled':''));
 return hero+`<div class="kpis">${metrics.map(([key,name,icon,color])=>{
  const v=values[key],prev=past[key],diff=prev?(v-prev)/Math.abs(prev)*100:0;
  return `<button class="kpi panel ${color}" data-act="kpi:${key}" aria-label="${name} ${format(key,v)}. View breakdown">
   <span class="k-top"><span class="swatch">${ic(icon,19)}</span>${name}</span><span class="k-value" ${format(key,v).length>7?'data-large':''}>${format(key,v)}</span>
   <span class="compare">${period===120?'<span>All demo activity</span>':prev?`<b class="${diff<0?'negative':''}">${ic(diff<0?'fall':'trend',15)}${pct(Math.abs(diff))}</b> <span>vs prior ${period}d</span>`:'<span>No prior activity</span>'}</span>
   ${spark(curr.map(x=>x[key]),key)}</button>`
 }).join('')}</div>
 <section class="split"><div class="panel graph"><div class="panel-heading"><h2>Performance</h2><div class="seg">${[admin?['sales','Sales']:trackingView()?['visits','Visits']:['earned','Earnings'],['bookings','Bookings']].map(([k,l])=>btn('metric:'+k,l,'',metric===k?'selected':'',`aria-pressed="${metric===k}"`)).join('')}</div></div>
 <div class="legend"><span><i></i>Last ${period} days</span>${period!==120?`<span><i class="dash"></i>Previous ${period} days</span>`:''}</div>
 ${chart(curr.map(x=>x[metric]),last.map(x=>x[metric]),curr.map(x=>x.label),n=>format(metric,n),['earned','sales'].includes(metric))}
 </div>${admin?queueCard():kit(p)}</section>
 ${admin?ranking():referrals(true)}
 ${admin?referrals(true):''}`;
}
function demoTag(){return '<button class="demotag" data-act="switch">Demo</button>'}
function kit(p){
 let trackingOnly=locked(p.type);
 if(p.state!=='Active')return `<section class="kit">${waves()}<h2>Referrals paused</h2><p>You can still review past activity. Contact Bio U to resume sharing.</p>${btn('support','Contact Bio U','msg','btn white')}</section>`;
 return `<section class="kit">${waves()}<div class="kit-top"><div class="kit-name">${ic('gift',21)}<h2>Refer &amp; ${trackingOnly?'share':'earn'}</h2></div>${iconBtn('terms','info','View referral terms','iconbtn light')}</div><p>${trackingOnly?'Track referrals to Bio U with your unique link.':`${p.discount?'Give <b>'+rs(p.discount)+' off.</b> Earn':'Earn'} <b>${p.rate}%</b> on ${p.repeat?'every eligible booking.':'the first booking.'}`}</p>
 <div class="code-row"><div><span>Your referral code</span><div class="code">${esc(p.code)}${iconBtn('copycode','copy','Copy referral code','iconbtn light')}</div></div>
 <button data-act="qr" class="qrmini" aria-label="Enlarge referral QR code">${qr(referralUrl(p,'qr'))}</button></div>
 <div class="kit-bottom">${btn('copylink','Copy referral link','link','btn white')}${iconBtn('downloadqr','download','Download QR code','download-btn')}</div></section>`;
}
function queueCard(){
 const waiting=data.partners.filter(p=>p.state==='Pending').length,held=data.orders.filter(o=>o.hold).length,questions=data.tickets.filter(t=>!t.reply).length;
 return `<aside class="kit queue">${waves()}<div class="kit-name">${ic('activity',21)}<h2>Needs attention</h2></div><p>All dates · across your partner network</p>
 ${[['applications','Applications',waiting],['holds','Flagged referrals',held],['review','Commission reviews',data.orders.filter(o=>o.status==='In review').length],['support','Open queries',questions]].map(([a,l,n])=>`<button data-act="${a}"><span>${l}</span><b>${n}</b>${ic('right',16)}</button>`).join('')}</aside>`
}

const itemName=o=>data.catalogue.find(x=>x.id===o.item)?.name||'Health package';
function rowsFor(){
 const q=query.trim().toLowerCase();
 const rows=records(data.orders).filter(o=>(filter==='All'||o.status===filter||o.state===filter||(filter==='Eligible'&&o.earned>0))&&(person==='All'||o.partner===person)&&(sourceFilter==='All'||o.source===sourceFilter)&&[o.id,o.code,o.source,who(o.partner)?.name,o.status].join(' ').toLowerCase().includes(q));
 if(sort==='Oldest')rows.reverse();
 if(sort==='Highest value')rows.sort((a,b)=>b.total-a.total);
 if(sort==='Highest commission')rows.sort((a,b)=>b.earned+b.potential-a.earned-a.potential);
 return rows;
}
function searchBox(placeholder){return `<label class="search">${ic('search',17)}<input type="search" id="search" autocomplete="off" placeholder="${placeholder}" aria-label="${placeholder}" value="${esc(query)}"></label>`}
function referrals(short=false){
 const rows=short?records(data.orders).slice(0,5):rowsFor(),isAdmin=A();
 const head=short?`<div class="panel-heading"><h2>Recent referrals</h2>${btn('nav:referrals','View all','','textbtn')}</div>`:heading('Referrals',trackingView()?'Track bookings and service status.':'Track bookings and commission status.',periodSelect()+btn('sources','Sources','activity','btn outline')+btn('export','Export CSV','download','btn outline')+(isAdmin?btn('staff','New booking','plus'):''))+
 `<div class="filters">${searchBox(isAdmin?'Search ID or partner':'Search referral ID')}${select('filter',[['All','All statuses'],'Booked','Collected','Completed','Pending','In review','Approved','Paid','On hold','Cancelled','Refunded','Adjustment','Tracked','Declined','Eligible'],filter,'Filter by status')}${select('source',[['All','All sources'],...Object.keys(channelIcons)],sourceFilter,'Referral source')}${isAdmin?select('person',[['All','All partners'],...data.partners.map(p=>[p.id,p.name])],person,'Choose partner'):''}${select('sort',['Newest','Oldest','Highest value','Highest commission'],sort,'Sort referrals')}${btn('clear','Clear','','textbtn')}</div>`;
 return (short?'':head)+`<section class="panel tablepanel">${short?head:''}<div id="tablebody">${refTable(rows,short)}</div></section>`;
}
function refTable(rows,short=false){
 if(!rows.length)return empty('No referrals found',short?'New bookings will appear here.':'Try a wider period or different filters.',short?'':'clear','Clear filters');
 const items=short?rows:rows.slice(listPage*10,listPage*10+10);
 return `<div class="table-scroll"><table class="records"><thead><tr><th>Referral ID</th>${A()?'<th>Partner</th>':''}<th>Date</th><th>Source</th><th class="num">Booking value</th><th class="num">${trackingView()?'Service':'Commission'}</th><th>Status</th><th aria-label="View details"></th></tr></thead><tbody>${items.map(o=>`<tr data-act="order:${o.id}"><td><button class="tablelink" data-act="order:${o.id}">${o.id}</button><small class="mobile-only">${A()?esc(who(o.partner).name)+' · ':''}${date(o.date)} · ${o.source}</small></td>${A()?`<td>${esc(who(o.partner).name)}</td>`:''}<td>${date(o.date,true)}</td><td><span class="source">${ic(channelIcons[o.source],16)}${o.source}</span></td><td class="num">${rs(o.total)}</td><td class="num weight">${trackingView()?o.state:o.rate?rs(o.earned||o.potential):'—'}</td><td>${badge(o.status)}</td><td>${ic('right',16)}</td></tr>`).join('')}</tbody></table></div>${short?'':pager(rows.length)}`;
}
function pager(n){return `<div class="pager"><span>${n?listPage*10+1:0}–${Math.min(listPage*10+10,n)} of ${n}</span><div>${btn('prev','Previous','','btn mini outline',listPage===0?'disabled':'')}${btn('next','Next','','btn mini outline',(listPage+1)*10>=n?'disabled':'')}</div></div>`}
function ranked(){
 return data.partners.map(p=>({p,...summary(records(data.orders).filter(o=>o.partner===p.id),records(data.traffic).filter(v=>v.partner===p.id))})).sort((a,b)=>b.sales-a.sales);
}
function ranking(){const sorted=ranked().filter(x=>x.bookings>0).slice(0,5);
 return `<section class="panel tablepanel"><div class="panel-heading"><h2>Top partners</h2>${btn('nav:partners','All partners','','textbtn')}</div>${sorted.length?`<div class="table-scroll"><table><thead><tr><th>Partner</th><th>Bookings</th><th>Net sales</th><th>Commission</th><th>Contribution</th><th></th></tr></thead><tbody>${sorted.map(({p,bookings,sales,earned,net})=>`<tr data-act="partner:${p.id}"><td>${biz(p)}</td><td>${bookings}</td><td>${rs(sales)}</td><td>${rs(earned)}</td><td class="weight">${rs(net)}</td><td>${ic('right',16)}</td></tr>`).join('')}</tbody></table></div>`:empty('No activity in this period')}</section>`;
}
const biz=p=>`<button data-act="partner:${p.id}" class="biz"><span class="tiny-avatar">${initials(p.name)}</span><span>${esc(p.name)}<small>${esc(p.area)} · ${esc(p.type)}</small></span></button>`;
function partners(){
 return heading('Partners',`${data.partners.length} partners and applications in Nagpur`,periodSelect()+btn('create','Add partner','plus'))+`<div class="filters">${searchBox('Search name, locality or code')}${select('partnerstate',[['All','All statuses'],'Active','Pending','Paused','Declined'],partnerState,'Partner status')}${btn('apply','Preview application','file','btn outline')}${btn('partnerscsv','Export CSV','download','btn outline')}</div><section class="panel tablepanel"><div id="tablebody">${partnerTable()}</div></section>`
}
function partnerRows(){return ranked().filter(({p})=>(partnerState==='All'||p.state===partnerState)&&[p.area,p.name,p.type,p.code,p.contact].join(' ').toLowerCase().includes(query.trim().toLowerCase()))}
function partnerTable(){
 const filtered=partnerRows();
 return !filtered.length?empty('No partners match','Change the status or search term.','clear','Clear filters'):`<div class="table-scroll"><table class="companies"><thead><tr><th>Business</th><th>Referral code</th><th>Rate</th><th>Bookings</th><th>Sales</th><th>Status</th><th></th></tr></thead><tbody>${filtered.slice(listPage*10,listPage*10+10).map(({p,bookings,sales})=>`<tr data-act="partner:${p.id}"><td>${biz(p)}</td><td>${p.code}</td><td>${locked(p.type)?'Tracking only':p.rate+'%'}</td><td>${bookings}</td><td>${rs(sales)}</td><td>${badge(p.state)}</td><td>${ic('right',16)}</td></tr>`).join('')}</tbody></table></div>${pager(filtered.length)}`;
}
const balance=id=>sum(data.orders.filter(o=>o.partner===id),'ready');
function tiles(list){
 return `<div class="balances">${list.map(([l,v,sub])=>`<div class="panel"><span>${l}</span><strong>${v}</strong><small>${sub}</small></div>`).join('')}</div>`;
}
function payouts(){
 const approved=sum(data.partners,p=>Math.max(0,balance(p.id))),adjustment=sum(data.partners,p=>Math.min(0,balance(p.id)));
 const pending=sum(data.orders.filter(o=>!o.approved),'earned'),paid=sum(data.payouts,'amount');
 const groups=data.partners.map(p=>({p,amount:balance(p.id),count:data.orders.filter(o=>o.partner===p.id&&o.ready).length})).filter(x=>x.count);
 let body;
 if(payTab==='Ready')body=groups.length?groups.map(({p,amount,count})=>`<div class="payline"><div>${A()?biz(p):`<b>${p.method}</b><small>${esc(p.account)}</small>`}</div><div><b>${rs(amount)}</b><small>${count} entries</small></div>${btn('settle:'+p.id,A()&&amount>0?'Review payout':'Breakdown','','btn outline mini')}</div>`).join(''):empty('No balance ready','Approved commissions and adjustments will appear here.');
 else if(payTab==='History')body=data.payouts.length?data.payouts.map(x=>`<button class="payline history" data-act="receipt:${x.id}"><span><b>${A()?esc(who(x.partner).name):x.id}</b><small>${date(x.date,true)} · ${x.method}</small></span><span><b>${rs(x.amount)}</b><small>${x.ref}</small></span>${ic('right',18)}</button>`).join(''):empty('No payouts recorded');
 else body=refTable(data.orders.filter(o=>o.earned&&!o.approved));
 return heading('Payouts','All dates · Amounts in INR',btn('paycsv','Export statement','download','btn outline')+(A()?'':btn('method','Payout method','card')))+tiles([['Ready for payout',rs(approved),adjustment?'Carry-forward: '+rs(adjustment):'Approved, including adjustments'],['Awaiting review',rs(pending),'Completed and paid bookings'],['Paid to date',rs(paid),'Simulated settlements']])+
 `<section class="panel tablepanel"><div class="panel-heading"><div class="seg">${['Ready','Review','History'].map(t=>btn('paytab:'+t,t,'',payTab===t?'selected':'')).join('')}</div>${iconBtn('payhelp','help','How payouts work')}</div>${body}</section>`+help('This demo records settlements without moving money. Refunds reduce unpaid earnings or appear as an adjustment to the next payout.');
}
function activity(){
 return heading('Activity','Partner changes, booking actions and settlements.',btn('support',`Support (${data.tickets.filter(t=>!t.reply).length})`,'msg')+btn('logcsv','Export log','download','btn outline'))+
 `<div class="filters">${select('person',[['All','All partners'],...data.partners.map(p=>[p.id,p.name])],person,'Activity for partner')}</div><section class="panel tablepanel">${events(data.events.filter(e=>person==='All'||e.partner===person),true)}</section>`
}
function events(list,full=false){
 if(!list.length)return empty('All caught up','New activity will appear here.');
 return list.slice(0,full?120:12).map(x=>`<div class="event"><span class="tiny-avatar">${ic(x.label.includes('Payout')?'wallet':x.label.includes('artner')?'store':'activity')}</span><div><b>${esc(x.label)}</b><small>${A()?esc(who(x.partner)?.name)+' · ':''}${esc(x.detail)}</small></div><small>${date(x.date,true)}</small></div>`).join('');
}
function promote(){
 const p=me();
 return heading('Promote','Your links, QR code and promotional material.',active()?btn('share','Share referral','share'):'')+`<div class="split promo">${kit(p)}
 <div class="panel padded"><h2>How your offer works</h2>
 ${locked(p.type)?help('This partner tracks referrals only. Discounts and commissions are disabled.'):kv([['Customer discount',rs(p.discount)],['Commission rate',p.rate+'%'],['Applies to',p.repeat?'All eligible bookings':'First eligible booking'],['Home collection fee','Excluded']])}
 <div class="actions wrap">${btn('terms','View terms','file','btn outline')}${active()?btn('checkout','Try a booking','booking'):''}</div></div></div>
 ${active()?`<div class="panel padded tablepanel"><h2>Share with customers</h2><div class="promo-row"><div class="promoart"><img src="/bio-u-logo.svg" alt="Bio U"><strong>Health tests<br>at home.</strong><small>${p.discount?'Save '+rs(p.discount)+' with '+p.code:'Book with '+p.code}</small><div>${qr(referralUrl(p,'qr'))}</div></div><div><h3>Counter poster</h3><p>Display your unique QR code at the reception desk or gym entrance.</p>${btn('poster','Download poster','download','btn outline')}</div><div><h3>Referral message</h3><p>${esc(message(p,false))}</p>${btn('copymessage','Copy message','copy','btn outline')}</div></div></div>`:''}`;
}
function message(p,link=true){return `Book a Bio U health test at home in Nagpur. ${p.discount?'Use '+p.code+' for '+rs(p.discount)+' off '+(p.repeat?'an eligible booking.':'your first eligible booking.'):'Use referral code '+p.code+'.'}${link?' '+referralUrl(p):''}`}
function render(){
 if(!data)return;
 if(role==='customer'){root.innerHTML=checkout();updateQuote();return}
 if(!visibleNav().some(n=>n[0]===page))page='overview';
 if(trackingView()&&metric==='earned')metric='visits';
 const screen={overview,referrals:()=>referrals(),partners,payouts,activity,promote}[page];
 root.innerHTML=topbar()+`<main class="frame" id="main">${screen()}</main><footer class="frame foot"><span>Bio U Partners · Simulated data</span><div>${btn('switch',A()?'Partner view':'Bio U admin','switch','textbtn')}${btn('support','Support','help','textbtn')}${btn('profile','Settings','settings','textbtn')}</div></footer>`;
}

function close(){
 if(modal.open)modal.close();document.body.append(notice);drawer='';modal.innerHTML='';document.body.classList.remove('dialog-open');
}
function open(title,html,id='',sub=''){
 document.body.append(notice);drawer=id;modal.innerHTML=`<div class="modalhead"><h2 id="dialogtitle">${title}</h2>${iconBtn('close','close','Close')}</div><div class="modalbody">${sub?`<p class="intro">${sub}</p>`:''}${html}<p id="formerror" role="alert"></p></div>`;
 modal.setAttribute('aria-labelledby','dialogtitle');if(!modal.open)modal.showModal();modal.scrollTop=0;document.body.classList.add('dialog-open');
}
function kv(rows){return `<dl class="kv">${rows.filter(Boolean).map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`}
const menuItem=(a,i,title,note='',selected=false)=>`<button class="menuitem" data-act="${a}"><span class="tiny-avatar">${ic(i,19)}</span><span><b>${esc(title)}</b>${note?`<small>${esc(note)}</small>`:''}</span>${ic(selected?'check':'right',17)}</button>`;
const form=(task,body,submit,extra='')=>`<form data-task="${task}" class="form">${body}<div class="formactions">${extra}<button type="submit" class="btn solid">${submit}</button></div></form>`;
const input=(label,name,placeholder='',value='',attr='')=>`<label class="field">${label}<input name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" required ${attr}></label>`;
const field=(label,name,opts,value)=>`<label class="field">${label}<span class="select"><select name="${name}" required>${options(opts,value)}</select>${ic('down',16)}</span></label>`;
const multiline=label=>`<label class="field">${label}<textarea name="note" maxlength="240" minlength="4" required rows="3" placeholder="Use demo details only"></textarea></label>`;
const actions=str=>`<div class="actions wrap">${str}</div>`;
const full=(a,l,i,extra='')=>btn(a,l,i,'btn wide '+extra);
function switcher(){
 const activePartners=data.options.filter(p=>p.state==='Active');
 open('Switch preview',`<div class="menulist">
 ${menuItem('admin','shield','Bio U admin','Manage partners, referrals and payouts',A())}
 ${menuItem('choose','people','Partner dashboard',who(pid)?.name||activePartners[0]?.name||'Select a partner',!A()&&role!=='customer')}
 ${menuItem('checkout','booking','Try a customer booking','Simulate a website or WhatsApp referral')}
 ${menuItem('signin','user','Partner sign-in','Try a demo verification code')}
 ${menuItem('apply','store','Apply as a partner','Try the partner onboarding flow')}
 </div>${help('All people, bookings and transfers are simulated. Changes stay in your demo workspace.')}`,'switch');
}
function choosePartner(){
 open('Choose a partner',`<div class="menulist">${data.options.filter(p=>p.state==='Active').map(p=>menuItem('as:'+p.id,'store',p.name,p.type+' · '+p.area,p.id===pid&&!A())).join('')||empty('No active partners','Activate a partner in Bio U admin.')}</div>`);
}
function profile(){
 const p=me();
 open(A()?'Admin settings':'Partner profile',`${A()?help('Owner preview · Bio U Partners V1. Only the data in this prototype can be changed.'):kv([['Business',esc(p.name)],['Contact',esc(p.contact)],['Location',esc(p.area)+', Nagpur'],['Type',esc(p.type)],['Partner code',p.code],['Status',badge(p.state)]])}
 <div class="menulist">${menuItem('switch','switch','Switch preview','Partner, admin or booking')}
 ${A()?menuItem('reset','restart','Reset demo data','Restore the original sample activity'):menuItem('terms','file','Referral terms')+(trackingView()?'':menuItem('method','card','Payout preference',p.method))}
 ${menuItem('support','msg','Support')+menuItem('how','help','How to test this prototype')}</div>`);
}
function how(){
 open('Try the full referral journey',`<ol class="guide"><li><b>Make a booking.</b> Use any active partner code to create a simulated order.</li><li><b>Open Bio U admin.</b> Record payment and mark the service complete.</li><li><b>Approve the commission.</b> Check the referral source first. Clear any holds.</li><li><b>Record the payout.</b> Review the partner’s balance and confirm the simulated settlement.</li><li><b>Check the partner view.</b> The payout and referral history update together.</li></ol>${full('checkout','Try a booking','booking')}`);
}
function terms(){
 const p=me();
 open('Referral terms',`${kv([['Partner',esc(p.name)],['Code',p.code],['Customer saving',rs(p.discount)],['Commission',p.rate+'%'],['Eligibility',locked(p.type)?'Tracking only':p.repeat?'Every eligible booking':'First eligible booking']])}
 ${locked(p.type)?help('Doctors and pharmacies are tracking-only in this demo. No payouts or customer discounts apply.'):`<p>Commission is calculated on the package amount after discounts. Collection fees are excluded. Amounts are rounded to whole rupees.</p><p>Example: a ₹1,570 package with ${rs(p.discount)} off earns ${rs(Math.round((1570-p.discount)*p.rate/100))} when the service is completed and paid.</p>`}
 <p>A code entered at checkout takes priority over a referral link. Conflicts go to Bio U for review. A refund can reduce a future payout.</p>${help('These are editable prototype terms. No real offers or transfers are created.')}`);
}
function kpi(key){
 const v=summary(records(data.orders),records(data.traffic)),r=records(data.orders),t=records(data.traffic);
 const content={
 earned:['Commission breakdown',[['Approved & unsettled',rs(sum(r,'ready'))],['Awaiting review',rs(sum(r.filter(o=>!o.approved),'earned'))],['Already settled',rs(sum(r,'settled'))],['Total earned',rs(v.earned)],['Potential from open bookings',rs(sum(r,'potential'))]],'Earnings count only completed, paid services, after refunds. Open bookings are shown separately.'],
 visits:['Referral visits',[['Link opens',num(sum(t,'link'))],['QR scans',num(sum(t,'qr'))],['Total visits',num(v.visits)]],'Visits count opens, including repeat visits. Manual codes are tracked on the booking itself.'],
 completed:['Completed bookings',[['Net bookings',v.bookings],['Service completed',v.completed],['Still open',v.bookings-v.completed]],'Fully refunded and cancelled bookings are excluded.'],
 bookings:['Booking breakdown',[['All bookings',r.length],['Cancelled or fully refunded',r.length-v.bookings],['Net bookings',v.bookings],['Completed',r.filter(o=>o.state==='Completed').length]],'Counts bookings, not the number of individual tests.'],
 rate:['Conversion rate',[['QR and link bookings',r.filter(o=>['Referral link','QR code'].includes(o.source)&&!['Cancelled','Refunded'].includes(o.state)).length],['Referral visits',v.visits],['Conversion',pct(v.rate)]],'Bookings from links and QR codes divided by visits in the same period. Manual codes, staff and simulated WhatsApp referrals are excluded.'],
 sales:['Net sales',[['Completed payments',rs(v.sales+sum(r.filter(o=>o.state==='Completed'),'refunded'))],['Partial refunds',rs(sum(r.filter(o=>o.state==='Completed'),'refunded'))],['Net sales',rs(v.sales)]],'Only completed bookings count towards sales. Fully refunded and cancelled bookings contribute no sales.'],
 net:['Estimated contribution',[['Net sales',rs(v.sales)],['Commission',rs(v.earned)],['Lab & collection cost',rs(v.sales-v.earned-v.net)],['Contribution',rs(v.net)]],'Uses illustrative package costs and ₹300 per fulfilled collection, including later refunds. Excludes overhead and taxes.']
 }[key];open(content[0],kv(content[1])+help(content[2])+full('nav:referrals','View referrals','people'),'kpi','Last '+period+' days · by booking date');
}
function kitModal(zoom=false){
 const p=me();if(!active())return toast('This partner is not active.');
 open(zoom?'Referral QR code':'Share your referral',`<div class="qrpreview"><div>${qr(referralUrl(p,'qr'))}</div><b>${esc(p.name)}</b><span>${p.code} ${iconBtn('copycode','copy','Copy code')}</span></div>
 <div class="linkbox"><span>${esc(referralUrl(p))}</span>${iconBtn('copylink','copy','Copy referral URL')}</div>
 <div class="btn-grid">${btn('copylink','Copy link','link')+btn('downloadqr','Save QR','download','btn outline')+btn('copymessage','Copy message','copy','btn outline')+btn('poster','Save poster','file','btn outline')}</div>
 ${help('The link and QR open a simulated checkout. Partners and codes you add are available in your demo workspace.')}${full('checkout','Try this referral','booking','outline')}`,'kit');
}
async function copy(s){
 try{await navigator.clipboard.writeText(s);toast('Copied to clipboard')}
 catch{open('Copy manually',`<label class="field">Select and copy<textarea readonly rows="4">${esc(s)}</textarea></label>`);modal.querySelector('textarea').select()}
}
function poster(){
 const p=me();const inner=qr(referralUrl(p,'qr')).replace('<svg ','<svg width="365" height="365" x="115" y="295" ');
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1190" height="1684" viewBox="0 0 595 842"><rect width="595" height="842" fill="#f7f5ef"/><rect x="25" y="25" width="545" height="792" rx="26" fill="#0f2742"/><g text-anchor="middle" font-family="Arial,sans-serif" fill="white"><text x="297" y="88" letter-spacing="5" font-weight="bold" font-size="24">BIO U</text><text x="297" y="161" font-size="45" font-weight="bold">Health tests at home</text><text x="297" y="205" font-size="21">Scan to explore health packages in Nagpur</text><text x="297" y="264" font-size="23" fill="#b1e9d9">${p.discount?esc(rs(p.discount))+' off '+(p.repeat?'eligible bookings':'your first eligible booking'):'Your referral link'}</text>${inner}<text x="297" y="709" font-size="29" font-weight="bold">${p.code}</text><text x="297" y="749" font-size="18">${esc(p.name.slice(0,37))}</text><text fill="#b1e9d9" x="297" y="789" font-size="14">PRIVATE DEMO · NO LIVE BOOKINGS</text></g></svg>`;
 save(p.code+'-poster.svg',svg,'image/svg+xml');
}
function seeOrder(id){
 const o=data.orders.find(x=>x.id===id);if(!o)return toast('Referral not available');
 const p=who(o.partner),c=o.status;
 const controls=[];
 const action=(op,label,icon,style='')=>btn('step:'+id+':'+op,label,icon,'btn '+style);
 if(A()){
  if(o.state==='Booked')controls.push(action('collect','Record full payment','wallet'),action('cancel','Cancel booking','','outline'));
  if(o.state==='Collected')controls.push(action('complete','Complete service','check'));
  if(c==='In review')controls.push(action('approve','Approve commission','check'));
  if(o.hold){
   controls.push(action('release','Clear hold','shield','outline'));
   if(o.rate&&!o.settled)controls.push(action('decline','Decline commission','','outline'));
  }
  else if(['In review','Approved','Pending'].includes(c))controls.push(action('hold','Place on hold','time','outline'));
  if(o.collected>0)controls.push(action('refund','Refund','','outline'));
  if(o.ready>0)controls.push(btn('settle:'+p.id,'Review payout','wallet'));
 }else controls.push(btn('ticket:'+o.id,'Ask about this referral','msg','btn outline'));
 const logs=data.events.filter(e=>e.detail.startsWith(o.id)).slice(0,5);
 open(id,`<div class="short-head">${badge(c)}<span>${date(o.date,true)}</span></div>
 ${o.hold?help(esc(o.hold)):''}${o.declined?help('Commission declined.'+(A()?' '+esc(o.decisionNote):' Contact Bio U if you need a review.')):''}${kv([A()&&['Partner',esc(p.name)],['Source',o.source],['Booked through',o.channel],['Referral code',o.code],A()&&o.firstCode&&o.firstCode!==o.code&&['Original link',esc(o.firstCode)],['Customer',o.repeat?'Returning':'First booking'],A()&&['First acquired through',esc(o.acquisition||o.code)],['Service',o.state],A()&&['Package',esc(itemName(o))],['Package price',rs(o.price)],['Customer saving','−'+rs(o.discount)],o.extra>0&&['Collection fee',rs(o.extra)],['Booking total',rs(o.total)],['Payment received',rs(o.collected)],o.refunded>0&&['Refunded',rs(o.refunded)],['Commission rate',o.rate+'%'],[o.potential?'Potential earnings':'Earned commission',rs(o.potential||o.earned)],!!o.settled&&['Already paid',rs(o.settled)],o.due<0&&['Next payout adjustment',rs(o.due)],A()&&['Est. contribution',rs(o.net)]])}
 ${o.declined?'':o.rate?help((o.potential?'After payment and completion: ':'')+rs(o.potential?o.total-o.extra:o.base)+' × '+o.rate+'% = '+rs(o.earned||o.potential)+'. Collection fees are excluded.'):help(o.repeat?'Repeat bookings do not earn under these terms.':'This is a tracking-only referral.')}
 ${actions(controls.join(''))}${logs.length?'<h3 class="space">Recent activity</h3>'+events(logs):''}`,'order');
}
function step(id,op){
 const o=data.orders.find(x=>x.id===id);
 const labels={decline:'Decline commission',refund:'Record refund',collect:'Record payment',complete:'Complete service',approve:'Approve commission',cancel:'Cancel booking',hold:'Hold commission',release:'Clear hold'};
 const details={decline:'The booking and customer discount stay in place. The commission will be excluded from payouts. This decision is final in the demo. Only Bio U sees your reason.',refund:'The commission will be recalculated. Overpayments will be deducted from the next payout.',collect:'Record a simulated payment of '+rs(o.total)+' at collection.',complete:'Confirm that the service was delivered. This will recognise eligible earnings.',approve:'Make '+rs(o.earned)+' available in the next settlement.',cancel:'This booking will earn no commission.',hold:'The partner will see “On hold”. The reason is private to Bio U.',release:'Confirm that you have checked the source. Further approval is required before payout.'};
 const fieldHtml=op==='refund'?input('Refund in ₹','amount','',o.collected,'type="number" min="1" max="'+o.collected+'"'):['hold','decline'].includes(op)?input('Reason','reason','e.g. Check referral ownership','','minlength="3" maxlength="140"'):'';
 open(labels[op],`<p>${id} · ${esc(who(o.partner).name)}</p>${help(details[op])}${form('order:'+id+':'+op,fieldHtml,labels[op],btn('order:'+id,'Back','','btn outline'))}`);
}

function partnerDetail(id){
 const p=who(id),r=data.orders.filter(o=>o.partner===id),m=summary(r,data.traffic.filter(x=>x.partner===id));
 const next={Active:'Paused',Paused:'Active',Pending:'Active',Declined:'Pending'}[p.state];
 const label={Active:'Pause partner',Paused:'Reactivate',Pending:'Approve partner',Declined:'Reopen application'}[p.state];
 open(esc(p.name),`<div class="short-head">${badge(p.state)}<span>${esc(p.type)}</span></div>
 ${kv([['Contact',esc(p.contact)],['Locality',esc(p.area)],['Referral code',p.code],['Added',date(p.since,true)],['Terms',locked(p.type)?'Tracking only':p.rate+'% · '+rs(p.discount)+' off'],!locked(p.type)&&['Eligibility',p.repeat?'All eligible orders':'First booking only'],['Bookings to date',m.bookings],['Net sales',rs(m.sales)],['Est. contribution',rs(m.net)],['Ready to settle',rs(m.ready)]])}
 ${locked(p.type)?help('This partner category is tracking only. Commissions and customer offers are disabled.'):''}
 ${actions([!locked(p.type)&&btn('edit:'+id,'Edit terms','settings','btn outline'),btn('state:'+id+':'+next,label,'',p.state==='Active'?'btn outline':'btn'),p.state==='Pending'&&btn('state:'+id+':Declined','Decline','','btn outline'),p.state==='Active'&&btn('as:'+id,'View as partner','user','btn outline'),r.length>0&&btn('partnerrefs:'+id,'Referrals','people','btn outline')].filter(Boolean).join(''))}`)
}
function termFields(p={}){
 return `<div class="terms-fields"><div class="fieldpair">${input('Commission %','rate','',p.rate??10,'type="number" min="0" max="20"')}${input('Discount in ₹','discount','',p.discount??50,'type="number" min="0" max="300"')}</div>
 ${field('Eligibility','repeat',[['no','First eligible booking only'],['yes','All eligible bookings']],p.repeat?'yes':'no')}
 <div class="estimate"></div></div><div class="locked-terms" hidden>${help('Tracking only. No commission or customer discount applies to this category.')}</div>`;
}
function margin(){
 if(!$('.terms-fields'))return;
 const current=modal.querySelector('select[name=kind]')?.value;
 const hold=locked(current);
 $('.terms-fields').hidden=hold;$('.locked-terms').hidden=!hold;
 for(const field of modal.querySelectorAll('.terms-fields input,.terms-fields select'))field.disabled=hold;
 const rate=+modal.querySelector('[name=rate]').value,discount=+modal.querySelector('[name=discount]').value;
 const sale=1570-discount,pay=Math.round(sale*rate/100);
 $('.estimate').innerHTML=help(`Full Body Basic example: ${rs(sale)} customer price · ${rs(pay)} commission · ${rs(sale-pay-310-300)} estimated contribution after lab and collection costs.`);
}
function enrollment(kind,id){
 const p=id?who(id):{},edit=kind==='edit',create=kind==='create';
 const inputs=edit?'':input('Business name','name','e.g. Northside Fitness','','maxlength="50" minlength="2"')+field('Category','kind',types,'Gym')+input('Contact name','contact','Use a fictional name','','maxlength="40" minlength="2"')+input('Nagpur locality','area','e.g. Sadar','','maxlength="35" minlength="2"')+input('Unique referral code','code','e.g. NORTH100','','pattern="[A-Za-z0-9]{4,15}" maxlength="15" minlength="4" autocomplete="off"');
 open(edit?'Edit partner terms':create?'Add partner':'Partner application',form(edit?'edit:'+id:kind,inputs+(create||edit?termFields(p):help('Bio U will review this demo application. Please use fictional details.')),edit?'Save terms':create?'Create partner':'Submit application'),'enrol',edit?'Changes apply to future bookings only.':'');
 margin();
}
function settlement(id){
 const p=who(id),items=data.orders.filter(o=>o.partner===id&&o.ready!==0),amount=sum(items,'ready');
 open('Payout breakdown',`<div class="payment-hero"><small>${esc(p.name)} · ${items.length} entries</small><strong>${rs(amount)}</strong><span>${p.method} · ${esc(p.account)}</span></div>
 ${items.map(o=>`<button data-act="order:${o.id}" class="detailrow"><span>${o.id} · ${date(o.date)}</span><b>${rs(o.ready)}</b>${ic('right',16)}</button>`).join('')}
 ${help('All approved unpaid commissions are included, less any refund adjustments. No money will be transferred.')}
 ${A()&&amount>0&&(p.state==='Active')?form('pay:'+id,`<label class="checkline"><input type="checkbox" required> I reviewed the balance and adjustments.</label>`,'Record simulated payout'):A()&&p.state!=='Active'?help('Resume this partner to record a payout.'):''}`);
}
function receipt(id){
 const p=data.payouts.find(x=>x.id===id);
 open('Payout statement',`<div class="payment-hero"><small>${p.id} · ${date(p.date,true)}</small><strong>${rs(p.amount)}</strong><span>${esc(who(p.partner).name)} · ${p.method}</span></div>${kv([['Reference',p.ref],['Destination',esc(p.account)],['Transfer','Simulated']])}
 ${full('statement:'+id,'Download CSV','download','outline')}<h3 class="space">Commission entries</h3>${p.lines.map(l=>`<button data-act="order:${l.id}" class="detailrow"><span>${l.id}</span><b>${rs(l.amount)}</b>${ic('right',16)}</button>`).join('')}`);
}
function support(){
 open(A()?'Partner queries':'Support',`${!A()?full('ticket','Ask Bio U a question','msg'):''}
 ${data.tickets.length?data.tickets.map(t=>`<article class="ticket"><div class="short-head"><b>${t.id} · ${esc(who(t.partner).name)}</b>${badge(t.reply?'Resolved':'Open')}</div><small>${date(t.date,true)} ${t.order?'· '+t.order:''}</small><p>${esc(t.note)}</p>${t.reply?help('Bio U: '+esc(t.reply)):A()?form('reply:'+t.id,multiline('Response'),'Resolve'):'Awaiting Bio U review'}</article>`).join(''):empty('No support requests','Questions about referrals and payments will appear here.')}${menuItem('how','help','How to test the prototype')+menuItem('payhelp','wallet','How payouts work')}`);
}
function ticket(id=''){open('Ask Bio U',form('support:'+id,multiline('Your question')+help('This stays inside the prototype. Do not enter customer names, phone numbers or health details.'),'Submit request'),'ticket',id?'Referral '+id:'')}
function bookingFields(p,staff=false){
 const eligible=data.options.filter(x=>x.state==='Active');
 return `${staff?field('Partner','code',eligible.map(x=>[x.code,x.name+' · '+x.code]),p?.code):`<label class="field">Partner code<input name="code" value="${esc(p?.code||directCode)}" required maxlength="15" pattern="[a-zA-Z0-9]{4,15}" autocomplete="off" placeholder="Enter a partner code"></label>`}
 ${field('Package','item',data.catalogue.map(x=>[x.id,x.name+' · '+rs(x.price)]),'advance')}
 ${field('Demo customer','customer',[['new','New customer'],['repeat','Existing customer'],...(data.returningAvailable?[['returning','Reuse last demo customer']]:[])],'new')}
 ${staff?'':field('Booking channel','channel',[['Website','Website'],['WhatsApp','WhatsApp simulation']],'Website')}
 <label class="checkline"><input name="extra" type="checkbox"> Add a ₹300 collection fee to this example</label>
 ${staff?'<label class="checkline"><input name="flagged" type="checkbox"> Flag for a manual source check</label>':''}
 <div id="quote"></div>`;
}
function quote(form){
 const a=Object.fromEntries(new FormData(form));const code=String(a.code||'').trim().toUpperCase();
 const p=data.options.find(x=>x.code===code&&x.state==='Active');if(!p)return null;
 const item=data.catalogue.find(x=>x.id===a.item),repeat=a.customer!=='new';
 const discount=repeat&&!p.repeat?0:p.discount;const extra=a.extra?300:0;
 const source=code===firstCode?via:'Promo code';
 return {p,item,discount,extra,repeat,total:item.price-discount+extra,source};
}
function updateQuote(){
 const area=modal.querySelector('#quote')||$('#quote');if(!area)return;
 const f=area.closest('form'),q=quote(f);const submit=f.querySelector('[type=submit]');submit.disabled=!q;
 if(!q){area.innerHTML=help('Enter an active referral code to continue.');return}
 area.innerHTML=`<div class="quote"><strong>${esc(q.p.name)}</strong><small>${f.dataset.task==='staff'?'Staff entry':q.source} · ${q.p.code}</small>${kv([['Package',rs(q.item.price)],['Discount','−'+rs(q.discount)],!!q.extra&&['Collection',rs(q.extra)],['Total',rs(q.total)]])}${q.repeat&&!q.p.repeat?'<small>The first-booking discount does not apply.</small>':''}</div>`;
}
function checkout(){
 const p=data.options.find(x=>x.code===directCode&&x.state==='Active');
 return `<div class="customer"><div class="customer-header">${logo()}${btn('switch','Switch view','switch','btn outline mini')}</div><main id="main" class="checkout panel"><div class="checkout-title">${waves()}<span>DEMO CHECKOUT</span><h1>Book a health test</h1><p>Try a referral without placing a real order.</p></div><div class="padded">
 ${demoCustomer&&!p?help('This partner link is invalid or paused. Choose a different code or switch view.'):''}
 ${form('booking',bookingFields(p),'Create demo booking')}<p class="muted mini-text">Simulated checkout only. No messages or payments are sent.</p></div></main></div>`;
}
async function tryCheckout(){
 const p=who(pid)?.state==='Active'?who(pid):data.options.find(x=>x.state==='Active');if(!p)return toast('Activate a partner first.');
 directCode=firstCode=p.code;via='Referral link';
 await go('checkout','customer',p.id);
 if(data?.options)await mutate({type:'visit',code:directCode,via:'link'},()=>{try{sessionStorage.setItem('visit-'+directCode+'-'+via,String(Date.now()))}catch{}});
}
function bookingSuccess(result){
 open('Demo booking created',`<div class="success-mark">${ic('check',32)}</div><div class="center"><h3>${result.order}</h3><p>${rs(result.total)} due at collection</p></div>
 ${help('No real order was placed. Open the admin view to simulate payment, complete the service and review the commission.')}
 ${full('manage:'+result.order+':'+result.partner,'Process in Bio U admin','shield')}${full('as:'+result.partner,'Open partner view','user','outline')}`,'success');
}
function downloadReport(kind,id){
 const stamp=today+'.csv';
 if(kind==='export')return exportCsv('referrals-'+stamp,[['Referral','Partner code','Booking date','Source','Booking channel','Value INR','Customer discount INR','Commission INR','Potential INR','Service','Commission status',...(A()?['First acquisition','Customer type']:[])],...rowsFor().map(o=>[o.id,o.code,o.date,o.source,o.channel,o.total,o.discount,o.earned,o.potential,o.state,o.status,...(A()?[o.acquisition||o.code,o.repeat?'Repeat':'New']:[])])]);
 if(kind==='paycsv')return exportCsv('payouts-'+stamp,[['Statement','Partner','Date','Amount INR','Method','Simulated reference'],...data.payouts.map(p=>[p.id,who(p.partner).name,p.date,p.amount,p.method,p.ref])]);
 if(kind==='partnerscsv')return exportCsv('partners-'+stamp,[['Business','Type','Area','Status','Code','Commission %','Discount INR','Bookings','Net sales INR','Commission INR','Contribution INR'],...partnerRows().map(({p,bookings,sales,earned,net})=>[p.name,p.type,p.area,p.state,p.code,p.rate,p.discount,bookings,sales,earned,net])]);
 if(kind==='logcsv')return exportCsv('activity-'+stamp,[['Date','Actor','Partner','Action','Detail'],...data.events.filter(e=>person==='All'||e.partner===person).map(e=>[e.date,e.by,who(e.partner)?.name,e.label,e.detail])]);
 if(kind==='statement'){const p=data.payouts.find(x=>x.id===id);return exportCsv(id+'.csv',[['Payout','Reference','Date','Referral','Amount INR'],...p.lines.map(l=>[id,p.ref,p.date,l.id,l.amount]),['','','','Total',p.amount]])}
}

async function click(raw){
 if(busy)return;
 const [a,id,value]=raw.split(':');
 const p=me();
 switch(a){
  case 'nav':return go(id);
  case 'admin':return go('overview','admin');
  case 'as':return go('overview','partner',id);
  case 'switch':return switcher();
  case 'choose':return choosePartner();
  case 'close':return close();
  case 'profile':return profile();
  case 'how':return how();
  case 'terms':return terms();
  case 'share':case 'qr':return kitModal(a==='qr');
  case 'poster':return poster();
  case 'copycode':return copy(p.code);
  case 'copylink':return copy(referralUrl());
  case 'copymessage':return copy(message(p));
  case 'downloadqr':return save(p.code+'-QR.svg',qr(referralUrl(p,'qr')).replace('<svg ','<svg width="900" height="900" '),'image/svg+xml');
  case 'notifications':{
   const list=data.events.slice(0,12);
   if(list[0]?.id&&list[0].id!==data.seen)await mutate({type:'seen'});
   return open('Notifications',events(list));
  }
  case 'kpi':return kpi(id);
  case 'metric':metric=id;return render();
  case 'clear':resetFilters();return render();
  case 'prev':listPage=Math.max(0,listPage-1);return render();
  case 'next':listPage++;return render();
  case 'partner':return partnerDetail(id);
  case 'create':case 'edit':case 'apply':return enrollment(a,id);
  case 'state':return open(value==='Active'?'Activate partner':'Change partner status',form('state:'+id+':'+value,help(esc(who(id).name)+' will be marked '+value.toLowerCase()+'. '+(value==='Paused'?'New referrals will stop. Earlier bookings and balances will be kept.':'Existing orders will keep their original terms.')),'Confirm',btn('partner:'+id,'Back','','btn outline')));
  case 'applications':return go('partners','admin',pid,{partnerState:'Pending'});
  case 'holds':case 'review':return go('referrals','admin',pid,{filter:a==='holds'?'On hold':'In review',period:120});
  case 'partnerrefs':return go('referrals','admin',pid,{person:id,period:120});
  case 'paytab':payTab=id;listPage=0;return render();
  case 'payhelp':return open('How payouts work',`<ol class="guide"><li>Bio U records the payment and completes the service.</li><li>The commission is reviewed against the partner terms saved at booking.</li><li>Approved earnings are grouped into one payout per partner. There is no minimum in this demo.</li><li>Refunds reduce earnings. If money has already been settled, the next payout includes a deduction.</li></ol>${help('Every settlement here is simulated. No bank or UPI transaction is sent.')}`);
  case 'settle':return settlement(id);
  case 'receipt':return receipt(id);
  case 'method':return open('Payout preference',form('method',field('Preferred method','method',['UPI','Bank transfer'],p.method)+help('This preview uses a masked demo destination. No bank details are needed.'),'Save preference'));
  case 'order':return seeOrder(id);
  case 'step':return step(id,value);
  case 'support':return support();
  case 'ticket':return ticket(id);
  case 'staff':open('Staff booking',form('staff',bookingFields(data.options.find(x=>x.state==='Active'),true),'Create demo booking'),'staff');return updateQuote();
  case 'checkout':return tryCheckout();
  case 'signin':return demoSignIn();
  case 'sources':return sourceAnalysis();
  case 'channel':{close();sourceFilter=Object.keys(channelIcons)[Number(id)];listPage=0;filter='All';query='';render();return}
  case 'manage':await go('referrals','admin',value,{period:30});return seeOrder(id);
  case 'reset':return open('Reset this prototype?',form('reset',help('This removes all your demo bookings, partners and edits, and restores the original sample records. It cannot be undone.'),'Reset demo',btn('close','Cancel','','btn outline')));
  case 'export':case 'paycsv':case 'statement':case 'partnerscsv':case 'logcsv':return downloadReport(a,id);
  case 'reload':return location.reload();
 }
}
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-act]');if(t){e.preventDefault();click(t.dataset.act).catch(x=>toast(x.message))}
 else if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}
});
modal.addEventListener('cancel',e=>{e.preventDefault();close()});
document.addEventListener('input',e=>{
 if(e.target.id==='search'){query=e.target.value;listPage=0;$('#tablebody').innerHTML=page==='partners'?partnerTable():refTable(rowsFor());return}
 if(e.target.closest('form')){margin();updateQuote()}
});
document.addEventListener('change',e=>{
 const t=e.target;if(t.closest('form')){updateQuote();margin();return}
 if(t.tagName!=='SELECT')return;
 const v=t.value;listPage=0;
 switch(t.name){case 'period':period=Number(v);break;case 'filter':filter=v;break;case 'person':person=v;break;case 'sort':sort=v;break;case 'source':sourceFilter=v;break;case 'partnerstate':partnerState=v;break}
 render();
});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;const f=e.target,b=Object.fromEntries(new FormData(f)),[task,id,value]=f.dataset.task.split(':');
 const terms={rate:b.rate,discount:b.discount,repeat:b.repeat==='yes'};
 switch(task){
  case 'signin':{const partner=data.options.find(x=>x.code===b.code.trim().toUpperCase()&&x.state==='Active');if(!partner){$('#formerror').textContent='Enter an active demo code.';return}return demoVerify(partner)}
  case 'verify':{if(!challenge||challenge.id!==id||Date.now()>challenge.expires||challenge.tries>=3){$('#formerror').textContent='Code expired. Request a fresh demo code.';return}if(b.pin!==challenge.pin){challenge.tries++;$('#formerror').textContent='Incorrect code. '+(3-challenge.tries)+' attempts left.';return}challenge=null;await go('overview','partner',id);return toast('Demo verification complete')}
  case 'create':case 'apply':return mutate({...b,...terms,type:task},r=>task==='create'?partnerDetail(r.partner):open('Application received',help('The application is waiting for review in Bio U admin.')+full('applications','Review applications','shield')),'');
  case 'edit':return mutate({type:'setTerms',partner:id,...terms},()=>partnerDetail(id),'Terms saved');
  case 'state':return mutate({type:'changeState',partner:id,state:value},()=>partnerDetail(id),'Partner updated');
  case 'order':return mutate({type:'order',order:id,op:value,...b},()=>seeOrder(id),'Referral updated');
  case 'pay':return mutate({type:'payout',partner:id,amount:balance(id)},r=>receipt(r.payout),'Simulated payout recorded');
  case 'reply':return mutate({type:'reply',id,note:b.note},support,'Query resolved');
  case 'support':return mutate({type:'support',order:id,note:b.note},support,'Request saved');
  case 'method':return mutate({type:'method',method:b.method},null,'Preference saved');
  case 'reset':return mutate({type:'reset'},async()=>{pid='peak';putLocal(pidKey,pid);period=30;await go('overview','partner','peak')},'Demo reset');
  case 'staff':case 'booking':{
   const q=quote(f);if(!q)return toast('Choose an active referral code.');
   const staff=task==='staff';
   return mutate({type:'book',code:q.p.code,source:staff?'Staff entry':q.source,channel:b.channel,item:b.item,customer:b.customer,extra:!!b.extra,quotedTotal:q.total,firstCode:staff?'':firstCode,flagged:!!b.flagged},r=>staff?seeOrder(r.order):bookingSuccess(r));
  }
 }
});
function hideHint(){for(const e of document.querySelectorAll('.hint,.crosshair'))e.hidden=true}
for(const event of ['pointerover','focusin','pointerdown'])document.addEventListener(event,e=>{if(e.target.matches('.slice'))showPoint(e.target);else if(!e.target.closest('.plot'))hideHint()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideHint()});
window.addEventListener('popstate',()=>location.reload());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!busy&&!modal.open&&role!=='customer'&&data)reload()});
async function init(){
 if(A())metric='sales';
 if(!demoCustomer&&role==='customer'){directCode=firstCode='';via='Promo code'}
 await reload();
 if(role==='customer'&&!directCode&&data){directCode=data.options.find(p=>p.id===pid&&p.state==='Active')?.code||data.options.find(p=>p.state==='Active')?.code||'';render()}
 if(demoCustomer&&data?.options.some(p=>p.code===directCode&&p.state==='Active')){
  const visitKey='visit-'+directCode+'-'+via;
  let previous=0;try{previous=Number(sessionStorage.getItem(visitKey));}catch{}
  if(Date.now()-previous>1800000){await mutate({type:'visit',via:via==='QR code'?'qr':'link',code:directCode});try{sessionStorage.setItem(visitKey,String(Date.now()))}catch{}}
 }
}
init();


// Access walkthrough for the signed-in prototype owner. This does not authenticate staff.
let challenge=null;
function demoSignIn(){
 const p=data.options.find(x=>x.state==='Active'&&x.id===pid)||data.options.find(x=>x.state==='Active');
 open('Partner sign-in',p?form('signin',input('Partner code','code','Your referral code',p.code,'autocomplete="off" maxlength="15"')+help('This simulates a mobile verification step. No SMS is sent and no real mobile number is needed.'),'Get demo code'):empty('No active account','Activate a partner first.','admin','Bio U admin'));
}
function demoVerify(p){
 const pin=String(100000+(crypto.getRandomValues(new Uint32Array(1))[0]%900000));
 challenge={pin,id:p.id,expires:Date.now()+120000,tries:0};
 open('Verify demo access',form('verify:'+p.id,help(`Demo code for ${esc(p.name)}: <b>${pin}</b>. Valid for two minutes.`)+input('Six-digit code','pin','Enter demo code','','inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off"'),'Verify',btn('signin','Start again','','btn outline')));
}
function sourceAnalysis(){
 const refs=records(data.orders).filter(x=>(person==='All'||x.partner===person)&&!['Cancelled','Refunded'].includes(x.state));
 const total=refs.length;
 const buyers=new Map();
 if(A())for(const o of refs)buyers.set(o.buyer,o.acquisition||o.code);
 const firstSources=Object.entries(Object.groupBy([...buyers.values()],code=>code)).sort((a,b)=>b[1].length-a[1].length);
 const acquisition=A()?`<h3 class="space">Customer acquisition</h3>${kv([['Unique customers',num(buyers.size)],['First bookings',num(refs.filter(o=>!o.repeat).length)],['Repeat bookings',num(refs.filter(o=>o.repeat).length)]])}
 ${buyers.size?`<h3 class="space">Who first brought them to Bio U?</h3>${kv(firstSources.map(([code,people])=>[esc(data.partners.find(p=>p.code===code)?.name||code),num(people.length)]))}${help('Each customer appears once under their original source, even when a different partner received credit for a repeat booking.')}`:''}`:'';
 const channels=Object.keys(channelIcons).map((name,i)=>{const list=refs.filter(o=>o.source===name);return {name,i,list}}).sort((a,b)=>b.list.length-a.list.length);
 open('Referral sources',`<p>${total} bookings · Last ${period} days${person==='All'?'':' · '+esc(who(person).name)}</p>
 <div class="channels">${channels.map(({name,i,list})=>`<button class="channel" data-act="channel:${i}"><span class="tiny-avatar">${ic(channelIcons[name])}</span><span><b>${name}</b><span class="sourcebar"><i style="width:${total?list.length*100/total:0}%"></i></span><small>${rs(sum(list,'sales'))} sales · ${rs(sum(list,'earned'))} earned</small></span><b>${list.length}</b></button>`).join('')}</div>
 <h3 class="space">Where bookings were placed</h3>${kv(['Website','WhatsApp','Staff'].map(x=>[x,refs.filter(o=>o.channel===x).length]))}
 ${help('Sources show who brought in the booking. For example, a QR scan can lead to a WhatsApp booking. Cancelled and fully refunded orders are excluded.')}${acquisition}`);
}
