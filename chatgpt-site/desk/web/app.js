import {esc,fmt,money,title,date,icon,button,link,action,initials,avatar,nameCell,tag,table,panel,kpi,sum,chart,funnel} from './ui.js';
import {definition,typedData} from './forms.js';
if(/^#(?:admin\/|partner\/|checkout)/.test(location.hash))location.replace('/prototype'+location.hash);
const pages={overview:'Overview',partners:'Partners',campaigns:'Campaigns & placements',bookings:'Bookings',settlements:'Settlements',reports:'Reports',support:'Support & access',handoff:'Handoff & guides'};
const headings={overview:'Partner overview',partners:'Partner directory',campaigns:'Campaigns & placements',bookings:'Attributed bookings',settlements:'Partner settlements',reports:'Programme reports',support:'Support & access',handoff:'Implementation handoff'};
const details={overview:'Referral activity across your partner network.',partners:'Verified accounts, partnership categories and programme status.',campaigns:'Campaign agreements, creator placements and shareable assets.',bookings:'Follow attributed bookings from referral to paid completion.',settlements:'Review earned balances, prepared statements and confirmed transfers.',reports:'Compare placement performance, acquisition cost and contribution.',support:'Resolve programme requests and manage named staff access.',handoff:'Implementation documents, integration contracts and acceptance checks.'};
const app=document.getElementById('app'),dialog=document.getElementById('dialog');
const initial=new URL(location.href);let page=initial.searchParams.get('page')||'overview',workspace=(initial.searchParams.get('workspace')==='live'||initial.pathname==='/portal')?'live':'sample',days=Number(initial.searchParams.get('days')||30),state=null,loadNo=0,error='',menu=false,metric='visits',search='',filter='',offset=0;
if(!pages[page])page='overview';if(![7,30,90].includes(days))days=30;
const live=()=>workspace==='live',ops=()=>live()&&state?.canOperate,fin=()=>live()&&state?.canVerify;
const setUrl=(replace=false)=>{const u=new URL('/',location.origin);u.searchParams.set('workspace',workspace);u.searchParams.set('page',page);u.searchParams.set('days',days);history[replace?'replaceState':'pushState'](null,'',u);};
const exportUrl=(name='export')=>'/api/'+name+'?'+new URLSearchParams({workspace,days});
const pName=id=>state?.partners?.find(p=>p.id===id)?.name??id??'—';
const cName=id=>state?.campaigns?.find(c=>c.id===id)?.name??id??'—';
const pageBtn=(id,label=pages[id])=>button('',label,'text-button','data-page="'+id+'"');
const select=(id,options,current,aria)=>'<select id="'+id+'" aria-label="'+esc(aria)+'">'+options.map(([v,k])=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select>';
const options=arr=>arr.map(x=>[x,title(x)]);
const filtered=(rows,fn)=>rows.filter(r=>(!filter||fn(r)===filter)&&(!search||Object.values(r).some(v=>String(v??'').toLowerCase().includes(search.toLowerCase()))));
const toolFilter=(hint,values)=>'<div class="tools"><input id="search" type="search" aria-label="'+esc(hint)+'" placeholder="'+esc(hint)+'" value="'+esc(search)+'">'+(values?select('filter',[['','All types'],...options([...new Set(values.filter(Boolean))])],filter,'Filter records'):'')+'</div>';
const stat=(item,label)=>'<span><b>'+esc(item)+'</b> '+esc(label)+'</span>';
function note(message){const t=document.getElementById('toast');t.textContent=message;clearTimeout(note.timer);note.timer=setTimeout(()=>t.textContent='',2600);}
function showDialog(name,content){
 dialog.innerHTML='<div class="inner"><div class="dialog-head"><h2 id="modal-title">'+esc(name)+'</h2>'+button('close','','icon-button','data-close aria-label="Close"')+'</div><div class="dialog-body">'+content+'</div></div>';
 if(!dialog.open)dialog.showModal();
}
function modalForm(op,pre={}){
 const def=definition(op,state);if(!def)return;
 function input([name,label,kind,req=true]){
  const required=req?' required':'',value=pre[name]??'';
  if(Array.isArray(kind))return '<label>'+esc(label)+'<select name="'+esc(name)+'"'+required+'>'+(!req?'<option value="">None</option>':'')+kind.map(o=>{const [v,t]=Array.isArray(o)?o:[o,title(o)];return '<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(t)+'</option>';}).join('')+'</select></label>';
  const type=kind==='ist'?'date':['money','integer'].includes(kind)?'number':kind;
  return '<label>'+esc(label)+'<input name="'+esc(name)+'" data-kind="'+esc(kind)+'" type="'+esc(type)+'" value="'+esc(value)+'"'+required+(['money','integer'].includes(kind)?' min="0" step="'+(kind==='money'?'0.01':'1')+'"':'')+'></label>';
 }
 showDialog(def[0],'<form class="form-grid" id="action-form" data-op="'+esc(op)+'">'+def[1].map(input).join('')+'<p class="wide error" role="alert"></p><div class="form-end">'+button('','Cancel','ghost','data-close')+'<button class="button" type="submit">Save</button></div></form>');
}
function asset(code){
 const r=state.rows.find(a=>a.code===code);if(!r)return;
 const pref=live()?'':'/sample',base=pref+'/art/'+encodeURIComponent(code),url=location.origin+pref+'/r/'+encodeURIComponent(code);
 showDialog(r.label,'<p class="sub">'+esc(r.partnerName)+' · '+esc(title(r.platform))+' / '+esc(title(r.format))+'</p><div class="asset-grid"><figure><img src="'+base+'/qr.svg" alt="Referral QR code"><a href="'+base+'/qr.svg" download="'+esc(code)+'-QR.svg">Download QR</a></figure><figure><img src="'+base+'/barcode.svg" alt="Code 128 counter barcode"><a href="'+base+'/barcode.svg" download="'+esc(code)+'-barcode.svg">Download barcode</a></figure></div><span class="fine">Referral code</span><div class="code-box"><code>'+esc(code)+'</code>'+button('copy','Copy code','icon-button','data-copy="'+esc(code)+'"')+'</div><p class="help">'+esc(url)+'</p><div class="inline">'+button('link','Copy link','ghost','data-copy="'+esc(url)+'"')+link(url,'Open referral page','','button')+'</div>');
}
function activity(rows){
 const input=select('metric',[['visits','Measured visits'],['views','Landing views'],['leads','Enquiries'],['attended','Staff-confirmed visits'],['bookings','Bookings']],metric,'Chart metric');
 return panel('Referral activity','<div class="legend"><span><i></i>'+esc(metric==='views'?'Landing views':metric==='visits'?'Measured visits':metric==='attended'?'Staff-confirmed visits':title(metric))+'</span><span><i class="alt"></i>Paid completions</span></div>'+chart(state.timeline,state.from,state.through,metric,new Set(rows.map(r=>r.code)))+'<div class="chart-note"><span>Daily totals</span><span>India Standard Time</span></div>',input);
}
function performanceTable(rows,top=false){
 const ordered=[...rows].sort((a,b)=>b.paidCompleted-a.paidCompleted||b.visits-a.visits);
 return table(['Placement','Partner','Visits','Bookings','Paid'],(top?ordered.slice(0,5):ordered).map(r=>[nameCell(r.label,title(r.platform)+' / '+title(r.format),'data-asset="'+esc(r.code)+'"'),esc(r.partnerName),fmt(r.visits),fmt(r.bookings),'<b>'+fmt(r.paidCompleted)+'</b>']));
}
function overview(){
 const rows=state.rows??[],primary=rows.filter(r=>r.credit!=='assist only'),newc=sum(primary,'acquired');
 let body='<div class="kpis">'+kpi('visits','Measured visits',fmt(sum(primary,'visits')),fmt(sum(primary,'scans'))+' from QR codes')+kpi('leads','Confirmed enquiries',fmt(sum(primary,'leads')),'Verified upstream enquiries')+kpi('paid','Paid completions',fmt(sum(primary,'paidCompleted')),fmt(newc)+' new customers')+(state.economics?kpi('money','Contribution',money(sum(state.economics,'contribution')),'After posted costs and fees'):kpi('settlements','Net earned',money(sum(state.balances??[],'earned')),'Your all-time ledger balance'))+'</div>';
 body+='<div class="panels">'+activity(primary)+panel('Conversion funnel',funnel(primary)+'<p class="fine">Reported by stage for the selected period.</p>')+'</div>';
 return body+panel('Top placements',performanceTable(rows,true),pageBtn('campaigns','View placements'));
}
function partners(){
 const all=state.partners??[],rows=filtered(all,r=>r.kind);
 const cards=rows.map(p=>{
  const a=state.rows.filter(x=>x.partner===p.id||x.partnerName===p.name);
  return '<article class="partner-card"><div class="panel-head">'+avatar(p.name)+tag(p.status)+'</div><h3>'+esc(p.name)+'</h3><p class="sub">'+esc(title(p.kind))+(p.area?' · '+esc(p.area):'')+'</p><div class="stats-line">'+stat(a.length,'placements')+stat(sum(a,'paidCompleted'),'paid')+'</div><div class="inline">'+button('','View placements','text-button','data-partner="'+esc(p.name)+'"')+(ops()?button('','Change status','text-button','data-edit-partner="'+esc(p.id)+'"'):'')+'</div></article>';
 }).join('');
 return toolFilter('Find a partner…',all.map(r=>r.kind))+'<div class="card-grid">'+(cards||'<div class="empty-state"><h3>No matching partners</h3><p>Change the search or add a partner to the programme.</p></div>')+'</div>';
}
function campaigns(){
 const rows=filtered(state.rows??[],r=>r.platform);
 const head=ops()?'<div class="actions-list">'+action('placement','Create placement')+action('deliverable','Accept deliverable')+action('expense','Record expense')+action('close_campaign','Close campaign')+'</div>':'';
 const list=table(['Placement','Campaign','Code','Primary partner','Assets'],rows.map(r=>[nameCell(r.label,title(r.platform)+' / '+title(r.format)),esc(r.campaignName),'<code>'+esc(r.code)+'</code>',esc(r.partnerName),button('link','Open assets','ghost','data-asset="'+esc(r.code)+'"')]));
 const agreements=table(['Campaign','Partner','Agreement','Fixed fee','Customer offer','Status'],(state.campaigns??[]).map(c=>[esc(c.name),esc(pName(c.partner)),tag(c.model),money(c.fixed),money(c.discount),tag(c.status)]));
 return head+toolFilter('Find a placement or code…',(state.rows??[]).map(r=>r.platform))+panel('Placement assets',list)+panel('Campaign agreements',agreements);
}
const orderStatus=o=>o.cancelled?'cancelled':o.completed&&o.captured>0?'completed':o.completed?'awaiting payment':o.captured?'paid':'booked';
function bookings(){
 if(!state.orders)return panel('Booking outcomes by placement',performanceTable(state.rows??[]));
 const filteredOrders=filtered(state.orders,o=>o.channel),per=20;
 const rows=filteredOrders.slice(offset,offset+per);
 return (ops()?'<div class="actions-list">'+action('checkin','Record attended visit')+'</div>':'')+toolFilter('Search booking or code…',state.orders.map(r=>r.channel))+panel('Recent bookings',table(['Booking','Referral code','Checkout','Captured','Status','Review'],rows.map(o=>[button('',o.id,'text-button','data-order="'+esc(o.id)+'"')+'<div class="fine">'+date(o.created)+'</div>',esc(o.code??'Direct'),esc(title(o.channel)),money(o.captured),tag(orderStatus(o)),tag(o.review)]))+'<div class="pagination"><span>'+fmt(filteredOrders.length?offset+1:0)+'–'+fmt(Math.min(filteredOrders.length,offset+per))+' of '+fmt(filteredOrders.length)+'</span>'+button('','Previous','ghost','data-pag="-1" '+(offset===0?'disabled':''))+button('','Next','ghost','data-pag="1" '+(offset+per>=filteredOrders.length?'disabled':''))+'</div>');
}
function settlements(){
 const balances=state.balances??[],paid=sum(balances,'paid'),earned=sum(balances,'earned'),batches=state.batches??[];
 const picks='<div class="kpis">'+kpi('money','Net earned',money(earned),'All-time earnings and reversals')+kpi('paid','Confirmed paid',money(paid),'Reconciled transfers')+kpi('settlements','Outstanding',money(earned-paid),'Includes held amounts')+kpi('file','Prepared',fmt(batches.filter(b=>b.status==='prepared').length),'Awaiting independent review')+'</div>';
 return picks+'<div class="actions-list">'+(fin()?action('verify_batch','Reconcile settlement'):'')+link(exportUrl('statement'),'Export statement lines','download')+'</div>'+panel('Settlement statements',table(['Partner','Statement','Amount','Status','Updated'],batches.map(b=>[nameCell(pName(b.partner),'Statement'),button('',b.id,'text-button','data-batch="'+esc(b.id)+'"'),money(b.total),tag(b.status),date(b.updated)])))+panel('Partner balances',table(['Partner','Net earned','Paid','Balance'],balances.map(b=>[esc(pName(b.partner)),money(b.earned),money(b.paid),money(b.earned-b.paid)])));
}
function reports(){
 return (ops()?'<div class="actions-list">'+action('metric','Record platform metrics')+'</div>':'')+
 (state.economics?panel('Campaign contribution',table(['Campaign','Net receipts','Actual costs','Partner fees','Campaign spend','New customers','Acquisition cost','Contribution'],state.economics.map(e=>[esc(e.name),money(e.netReceipts),money(e.incurredCost),money(e.partnerFees),money(e.campaignSpend),fmt(e.acquired),e.acquisitionCost==null?'—':money(e.acquisitionCost),'<b>'+money(e.contribution)+'</b>']))):'')+
 panel('Referral sources',table(['Code','Platform','Landing views','Link visits','QR visits','Staff-confirmed visits','Website clicks','WhatsApp clicks','Typed codes','Barcode bookings','WhatsApp codes'],(state.rows??[]).map(r=>[esc(r.code),esc(title(r.platform)),...[r.pageViews,r.linkVisits,r.scans,r.attendedVisits,r.websiteClicks,r.whatsappClicks,r.enteredCodes,r.barcodeBookings,r.whatsappCodes].map(fmt)])))+
 panel('Recent daily platform metrics',table(['Day','Placement','Impressions','Daily reach','Source'],(state.native??[]).slice(0,25).map(r=>[esc(r.day),esc(r.code),fmt(r.impressions),fmt(r.reach),esc(title(r.source))]))+'<p class="fine">Impressions and reach come from a creator report or platform export. Daily reach can overlap.</p>');
}
function support(){
 let body='<div class="actions-list">'+(live()&&(ops()||state.role==='partner')?action('ticket','Open request'):'')+(ops()?action('answer_ticket','Answer request'):'')+(live()&&state.owner?action('staff_access','Manage staff access'):'')+'</div>';
 body+=panel('Programme requests',table(['Reference','Partner','Request','Response'],(state.tickets??[]).map(t=>[esc(t.id),esc(pName(t.partner)),esc(t.subject),esc(t.response??'Awaiting response')])));
 if(state.owner)body+=panel('Named staff',table(['Account','Access'],(state.staff??[]).map(x=>[esc(x.email),esc(title(x.level))]),'The owner can grant access to named operations and finance accounts.'));
 if(state.audit)body+=panel('Recent activity',table(['Date','Action','Actor','Record','Detail'],state.audit.slice(0,40).map(e=>[date(e.created),esc(title(e.action)),esc(e.actor),esc(e.entity),esc(e.detail)])));
 return body;
}
const git='https://github.com/biouhealth-U/PARTNER-SYSTEM';
function handoff(){
 const docs=[['ChatGPT Site cutover','Set up operating roles, link the booking service and Aayug, and verify actual end-to-end referrals.','/desk/SITES-CUTOVER.md','Read Site cutover guide'],['Business requirements','Who the system serves, the commercial rules and thirteen acceptance requirements.','/desk/Bio-U-Partner-BRD.docx','Download Word document'],['Implementation runbook','Environment setup, identity, service operation, backup and restore.','/desk/MOHIT_HANDOFF.md','Open runbook'],['Integration contracts','Wire the storefront, Aayug, cash receipts, refunds and durable retries.','/desk/INTEGRATIONS.md','Open contracts'],['Acceptance checklist','Rehearse a creator, pharmacy counter, WhatsApp booking and bank reconciliation.','/desk/ACCEPTANCE.md','Open checklist']];
 let body='<div class="card-grid">'+docs.map(([n,d,u,l])=>'<article class="guide-card"><span class="tile-icon">'+icon('file')+'</span><h3>'+esc(n)+'</h3><p class="sub">'+esc(d)+'</p><div class="inline">'+link(u,l)+'</div></article>').join('')+'</div>';
 body+='<div class="secondary-table">'+panel('Operating the two workspaces','<p>The sample workspace contains fictional records and printable example assets. The operating workspace stores programme records and applies signed-in roles. The workshop lets you rehearse a booking in an isolated session.</p><div class="inline" style="margin-top:14px">'+link('/prototype','Open booking workshop')+link(git,'View source code','file')+'</div>')+'</div>';
 if(state.connections)body+=panel('Upstream connections',table(['Caller','Signing key'],Object.entries(state.connections).map(([k,v])=>[esc(k==='aayug'?'Aayug / WhatsApp':'Bio U booking backend'),v?'Configured':'Awaiting private configuration']))+'<p class="fine">Verify an actual staging event from each caller before enabling campaign traffic.</p>');
 return body;
}
const views={overview,partners,campaigns,bookings,settlements,reports,support,handoff};
function navigate(key){if(!pages[key])return;page=key;search='';filter='';offset=0;menu=false;setUrl();render();window.scrollTo(0,0);}
function headerActions(){
 let s='';if(!state||state.role==='applicant')return s;
 if(page==='overview'||page==='reports')s+=link(exportUrl(),'Export CSV','download');
 if(page!=='handoff'&&page!=='support'&&page!=='settlements')s+=select('days',[[7,'Last 7 days'],[30,'Last 30 days'],[90,'Last 90 days']],days,'Reporting period');
 const creators={partners:['partner','Add partner'],campaigns:['campaign','Create campaign'],bookings:['review','Review booking'],settlements:['prepare_batch','Prepare settlement']};
 if(ops()&&creators[page])s+=action(...creators[page],'button');
 return s;
}
function render(){
 const nav=Object.entries(pages).filter(([k])=>k!=='handoff').map(([k,v])=>'<button data-page="'+k+'" class="'+(page===k?'current':'')+'" '+(page===k?'aria-current="page"':'')+'>'+icon(k)+esc(v)+'</button>').join('');
 const workspaceSelect=select('workspace',[['sample','Sample workspace'],['live','Operating workspace']],workspace,'Workspace');
 let content;
 if(error){const signin='/signin-with-chatgpt?return_to='+encodeURIComponent('/?workspace=live&page='+page);content='<section class="empty-state"><h2>'+esc(error.status===401?'Sign in to your workspace':'Workspace unavailable')+'</h2><p>'+esc(error.message)+'</p>'+(error.status===401?'<a class="button" target="_top" href="'+esc(signin)+'">Sign in with ChatGPT</a>':button('','Retry','button','data-retry'))+'</section>';}
 else if(!state)content='<p class="empty-inline" role="status">Loading workspace…</p>';
 else if(state.role==='applicant'&&page!=='handoff')content='<section class="empty-state"><h2>Join the Bio U partner programme</h2><p>Apply with the ChatGPT account you want to use for your partner dashboard.</p>'+action('apply','Apply as a partner','button')+'</section>';
 else content=views[page]();
 const caption=state&&page==='overview'?'Nagpur partner programme · '+date(state.from)+' – '+date(state.through,{year:'numeric'}):details[page];
 app.innerHTML='<div class="layout '+(menu?'menu-open':'')+'"><aside class="side" aria-label="Partner desk navigation"><a class="wordmark" href="/"><img src="/desk/brand.svg" alt="Bio U"><span><strong>Partner Desk</strong><small>Bio U Health</small></span></a><nav class="nav">'+nav+'</nav><div class="side-bottom"><button class="bottom-nav '+(page==='handoff'?'current':'')+'" data-page="handoff">'+icon('handoff')+'Handoff & guides</button><div class="mode-note"><strong>'+esc(live()?'Operating workspace':'Sample workspace')+'</strong>'+esc(live()?(state?.account??'Sign-in required'):'Fictional programme data')+'</div></div></aside><button class="backdrop" data-menu aria-label="Close navigation"></button><div class="content"><header class="topbar">'+button('menu','','menu-toggle','data-menu aria-label="Open navigation"')+'<span class="crumb">Programme / <b>'+esc(pages[page])+'</b></span><div class="top-actions"><span class="loc">Nagpur · IST</span>'+workspaceSelect+'<span class="avatar" aria-hidden="true">'+esc(live()?initials(state?.account):'BU')+'</span></div></header><main id="main" class="main"><div class="page-head"><div><h1>'+esc(headings[page])+'</h1><p>'+esc(caption)+'</p></div><div class="head-actions">'+headerActions()+'</div></div><div id="body-content">'+content+'</div></main></div></div>';
 document.title=pages[page]+' · Bio U Partner Desk';
}
async function load(){
 const id=++loadNo;state=null;error='';render();
 try{const res=await fetch('/api/desk?'+new URLSearchParams({workspace,days}));const data=await res.json();if(!res.ok)throw Object.assign(new Error(data.error),{status:res.status});if(id!==loadNo)return;state=data;}
 catch(e){if(id!==loadNo)return;error={message:e.message,status:e.status};}render();
}
function pagedRows(){document.getElementById('body-content').innerHTML=views[page]();}
document.addEventListener('click',async e=>{
 const el=e.target.closest('button');if(!el)return;
 if(el.hasAttribute('data-close')){dialog.close();return;}
 if(el.hasAttribute('data-menu')){menu=!menu;render();return;}
 if(el.hasAttribute('data-retry')){load();return;}
 if(el.dataset.page){navigate(el.dataset.page);return;}
 if(el.dataset.form){modalForm(el.dataset.form);return;}
 if(el.dataset.asset){asset(el.dataset.asset);return;}
 if(el.dataset.copy){try{await navigator.clipboard.writeText(el.dataset.copy);note('Copied');}catch{showDialog('Copy value','<input aria-label="Value to copy" readonly value="'+esc(el.dataset.copy)+'">');dialog.querySelector('input').select();}return;}
 if(el.dataset.partner){navigate('campaigns');search=el.dataset.partner;render();return;}
 if(el.dataset.editPartner){modalForm('partner_status',{partner:el.dataset.editPartner});return;}
 if(el.dataset.pag){offset=Math.max(0,offset+20*Number(el.dataset.pag));pagedRows();return;}
 if(el.dataset.order){const o=state.orders.find(x=>x.id===el.dataset.order);if(!o)return;const info=[['Referral',o.code??'Direct'],['Checkout',title(o.channel)],['Attribution',title(o.mode)],['Merchandise',money(o.amount)],['Collection',money(o.collection)],['Discount',money(o.discount)],['Captured',money(o.captured)],['Refunded',money((o.refund_package??0)+(o.refund_collection??0))],['Status',title(orderStatus(o))]];showDialog(o.id,'<dl class="fact-list">'+info.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>'+(ops()?button('','Review booking','button','data-review="'+esc(o.id)+'"'):'') );return;}
 if(el.dataset.review){modalForm('review',{order:el.dataset.review});return;}
 if(el.dataset.batch){const b=state.batches.find(x=>x.id===el.dataset.batch);if(!b)return;showDialog('Statement · '+pName(b.partner),'<p>'+esc(money(b.total))+' · '+esc(title(b.status))+'</p>'+table(['Booking or campaign','Reason','Amount'],(state.statement??[]).filter(x=>x.batch===b.id).map(x=>[esc(x.booking??cName(x.campaign)),esc(x.reason),money(x.amount)]))+link(exportUrl('statement')+'&batch='+encodeURIComponent(b.id),'Download statement','download'));return;}
});
document.addEventListener('change',e=>{const el=e.target;if(el.id==='workspace'){workspace=el.value;search='';filter='';offset=0;setUrl();load();}if(el.id==='days'){days=Number(el.value);offset=0;setUrl();load();}if(el.id==='metric'){metric=el.value;pagedRows();}if(el.id==='filter'){filter=el.value;offset=0;pagedRows();}});
document.addEventListener('input',e=>{if(e.target.id!=='search')return;search=e.target.value;offset=0;pagedRows();const again=document.getElementById('search');again.focus();});
document.addEventListener('submit',async e=>{if(e.target.id!=='action-form')return;e.preventDefault();const form=e.target,btn=form.querySelector('[type=submit]'),err=form.querySelector('[role=alert]');btn.disabled=true;err.textContent='';
 try{const res=await fetch('/api/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:form.dataset.op,data:typedData(form)})});const data=await res.json();if(!res.ok)throw Error(data.error);dialog.close();note('Saved to operating workspace');await load();}
 catch(ex){err.textContent=ex.message;btn.disabled=false;}});
window.addEventListener('popstate',()=>{const u=new URL(location.href);page=pages[u.searchParams.get('page')]?u.searchParams.get('page'):'overview';workspace=u.searchParams.get('workspace')==='live'?'live':'sample';const d=Number(u.searchParams.get('days')||30);days=[7,30,90].includes(d)?d:30;search=filter='';offset=0;load();});
load();
