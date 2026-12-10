import { kinds, platforms, formats, modes } from './program.mjs';

export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
const date=t=>t==null?'—':new Date(t).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'});
const num=n=>Number(n??0).toLocaleString('en-IN');
function layout(title,body,script='') {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+' · Bio U</title><link rel="stylesheet" href="/static/style.css">'+
    (script?'<script defer src="/static/'+script+'"></script>':'')+'</head><body><header><img src="/static/brand.svg" alt="Bio U"><span>Partner programme</span></header><main>'+body+'</main><footer>Bio U Health · Nagpur</footer></body></html>';
}
export function landing(p,token,channel,cfg) {
  if(!p) return layout('Bio U booking','<section class="hero"><h1>Book with Bio U</h1><p>This promotion is unavailable. You can still view current packages and book directly.</p><a class="button" href="'+esc(cfg.storefront)+'">View Bio U packages</a></section>');
  const action='/go/'+channel+'/'+p.code;
  return layout(p.campaign_name,'<section class="hero"><p class="eyebrow">'+esc(p.partner_name)+'</p><h1>'+esc(p.campaign_name)+'</h1><p>Use referral code <strong>'+esc(p.code)+'</strong> when booking with Bio U.</p>'+
    '<form id="visit" method="post" action="'+action+'" data-code="'+esc(p.code)+'" data-channel="'+channel+'"><input type="hidden" name="token" value="'+token+'"><div class="row"><button name="to" value="website">Use this code on Bio U</button><button class="alt" name="to" value="whatsapp">Use this code on WhatsApp</button></div></form>'+
    '<p class="small">Bio U counts page views without a visitor ID. You can <button type="button" class="text" id="allow">allow linked visit measurement</button>, <button type="button" class="text" id="opt">turn it off</button> or <a href="'+esc(cfg.storefront)+'">book without this promotion</a>. '+
    'Only the referral code is added to your WhatsApp draft. You choose whether to send it.</p><p role="status" id="notice"></p></section>','visit.js');
}
function table(title,rows,cols) {
  if(!rows.length) return '<section><h3>'+esc(title)+'</h3><p class="muted">No records yet.</p></section>';
  return '<section><h3>'+esc(title)+'</h3><div class="scroll"><table><thead><tr>'+cols.map(c=>'<th scope="col">'+esc(c[1])+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr>'+cols.map(([key,,fmt])=>'<td>'+esc(fmt?fmt(r[key]):r[key]??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></section>';
}
function field(label,name,type='text',options=null,required=true) {
  const k=esc(name), title=esc(label);
  if(options) return '<label>'+title+'<select name="'+k+'"'+(required?' required':'')+'>'+(!required?'<option value="">None</option>':'')+options.map(o=>{
    const [value,text]=Array.isArray(o)?o:[o,o];return '<option value="'+esc(value)+'">'+esc(text)+'</option>';
  }).join('')+'</select></label>';
  const htmlType=['money','integer'].includes(type)?'number':type==='ist'?'date':type;
  return '<label>'+title+'<input name="'+k+'" type="'+esc(htmlType)+'" data-type="'+esc(type)+'"'+(required?' required':'')+
    (type==='money'?' step="0.01" min="0"':type==='integer'?' step="1" min="0"':'')+'></label>';
}
const f=field;
function form(title,op,fields) {
  return '<details><summary>'+esc(title)+'</summary><form data-op="'+esc(op)+'">'+fields.join('')+'<button type="submit">'+esc(title)+'</button><p role="status"></p></form></details>';
}
function assetCards(rows,origin) {
  if(!rows.length) return '<p class="muted">Placements appear here once operations creates the campaign assets.</p>';
  return '<div class="cards">'+rows.map(r=>{
    const link=origin+'/r/'+r.code, qr='/art/'+r.code+'/qr.svg', bars='/art/'+r.code+'/barcode.svg';
    return '<article><p class="eyebrow">'+esc(r.platform+' / '+r.format)+'</p><h3>'+esc(r.label)+'</h3><p>'+esc(r.campaignName)+' · '+esc(r.credit??r.partnerName)+'</p><strong>'+esc(r.code)+'</strong>'+
      '<div class="asset"><img loading="lazy" src="'+qr+'" alt="Scan QR for '+esc(r.code)+'"><img loading="lazy" src="'+bars+'" alt="Code 128 for '+esc(r.code)+'"></div><a href="'+esc(link)+'">'+esc(link)+'</a><p><a href="'+qr+'" download="'+r.code+'-qr.svg">Save QR</a> · <a href="'+bars+'" download="'+r.code+'-barcode.svg">Save barcode</a></p></article>';
  }).join('')+'</div>';
}
export function portal(s,cfg,range) {
  if(s.role==='applicant') return layout('Join the partner programme','<h1>Partner application</h1><p>Apply with the account you want to use for this programme.</p>'+form('Submit application','apply',[f('Partner or business name','name'),f('Partner type','kind','text',kinds),f('Area','area','text',null,false)]),'portal.js');
  const ps=s.partners.map(x=>[x.id,x.name]), cs=s.campaigns.map(x=>[x.id,x.name]);
  const codes=s.rows.map(x=>[x.code,x.code+' · '+x.label]);
  const partner=()=>f('Partner','partner','text',ps),camp=()=>f('Campaign','campaign','text',cs);
  const reason=()=>f('Reason or private reference','reason');
  const manual=s.rows.filter(r=>r.credit!=='assist only');
  const kpis=[['Measured visits','visits'],['Confirmed enquiries','leads'],['Bookings','bookings'],['Paid and completed','paidCompleted']];
  let body='<h1>'+(s.role==='staff'?'Partner operations':esc(s.partners[0]?.name??'Partner dashboard'))+'</h1><nav><a href="#results">Results</a><a href="#assets">Share assets</a><a href="#money">Settlements</a><a href="#manage">Actions</a></nav>';
  body+='<form class="filter" method="get" action="/portal">'+f('From (IST)','from','date',null,false).replace('data-type="date"','value="'+esc(range.from)+'"')+
    f('Through (IST)','to','date',null,false).replace('data-type="date"','value="'+esc(range.to)+'"')+'<button>Filter results</button></form><div class="kpis">'+
    kpis.map(([label,key])=>'<div><strong>'+num(manual.reduce((n,r)=>n+r[key],0))+'</strong>'+label+'</div>').join('')+'</div>';
  body+='<h2 id="results">Campaign results</h2><p><a href="/api/export?'+esc(new URLSearchParams(range))+'">Download placement results (CSV)</a></p>'+
    table('Placement performance',s.rows,[['partnerName','Primary partner'],['label','Placement'],['code','Code'],['platform','Platform'],['format','Format'],['credit','Credit'],['impressions','Reported impressions'],['pageViews','Landing views'],['linkVisits','Link visits'],['scans','QR visits'],['attendedVisits','Staff-confirmed visits'],['websiteClicks','Website clicks'],['whatsappClicks','WhatsApp clicks'],['leads','Confirmed enquiries'],['bookings','Bookings'],['enteredCodes','Typed codes'],['barcodeBookings','Counter scans booked'],['whatsappCodes','WhatsApp code bookings'],['paidCompleted','Paid and completed'],['acquired','New customers'],['cancellations','Cancelled']])+
    table('Native metrics by day',s.native,[['day','Day'],['code','Placement'],['impressions','Impressions'],['reach','Reach on day'],['source','Evidence source']]);
  if(s.economics) body+=table('Contribution by campaign',s.economics,[['name','Campaign'],['netReceipts','Net receipts',money],['incurredCost','Actual cost',money],['partnerFees','Partner fees',money],['campaignSpend','Other spend',money],['acquired','New customers'],['acquisitionCost','Cost / new',n=>n==null?'—':money(n)],['contribution','Contribution',money]]);
  body+='<h2 id="assets">Share assets</h2>'+assetCards(s.rows,cfg.origin)+'<h2 id="money">Settlements</h2><p><a href="/api/statement">Download statement lines (CSV)</a></p>'+
    table('Balances',s.balances,[['partner','Partner ID'],['earned','Net earned',money],['paid','Confirmed paid',money]])+
    table('Transfers',s.batches,[['id','Statement'],['partner','Partner ID'],['total','Amount',money],['status','Status'],['reference','Transfer reference'],['updated','Updated',date]])+
    table('Statement lines',s.statement,[['batch','Statement'],['booking','Booking reference'],['campaign','Campaign'],['reason','Description'],['amount','Amount',money]]);
  body+='<h2 id="manage">Actions</h2>'+table('Partner directory',s.partners,[['name','Partner'],['kind','Type'],['area','Area'],['status','Status']])+
    table('Agreements',s.campaigns,[['name','Campaign'],['model','Agreement'],['status','Status'],['fixed','Fixed fee',money],['discount','Customer offer',money],['rate','Commission',x=>x/100+'%'],['start','Starts',date],['end','End, exclusive',date]])+
    table('Support',s.tickets,[['id','Ticket'],['subject','Request'],['response','Response']]);
  if(s.role==='partner') body+=form('Ask operations for help','ticket',[f('Request (exclude customer or health information)','subject')]);
  if(s.canOperate) {
    body+='<div class="forms">'+form('Create partner','partner',[f('Business or creator name','name'),f('Account email','email','email'),f('Partner type','kind','text',kinds),f('Area','area','text',null,false)])+
      form('Change partner status','partner_status',[partner(),f('Status','status','text',['active','paused','declined']),reason()])+
      form('Create campaign','campaign',[partner(),f('Campaign name','name'),f('Agreement','model','text',modes),f('Start date (IST)','start','ist'),f('First inactive date (IST)','end','ist'),f('Fixed fee (₹)','fixed','money',null,false),f('Commission, basis points (100 = 1%)','rate','integer',null,false),f('Customer discount (₹)','discount','money',null,false),f('Offer on repeat bookings','repeats','text',[['false','No'],['true','Yes']]),f('Approved agreement reference','evidence','text',null,false)])+
      form('Close campaign','close_campaign',[camp(),reason()])+form('Create placement','placement',[camp(),f('Asset label','label'),f('Unique referral code','code'),f('Platform','platform','text',platforms),f('Format','format','text',formats),f('Public handle','handle','text',null,false),f('Medium','medium','text',['social','referral','print','messaging','email']),f('Additional collaborator (assist only)','assist','text',ps,false)])+
      form('Record attended visit','checkin',[f('Referral barcode or short code','code'),f('Opaque visit reference from the staff register','reference'),f('Setting','setting','text',['counter','camp','home_collection']),f('Code entry','method','text',['barcode','typed','qr'])])+
      form('Record daily platform metrics','metric',[f('Placement','code','text',codes),f('Date','day','date'),f('Impressions','impressions','integer'),f('Reach','reach','integer'),f('Source','source','text',['creator_reported','platform_export'])])+
      form('Approve delivered sponsorship','deliverable',[camp(),f('Public permalink or private evidence:ID','proof')])+
      form('Record campaign expense','expense',[camp(),f('Invoice line reference','reference'),f('Amount (₹)','amount','money'),reason()])+
      form('Review or correct booking','review',[f('Booking reference','order'),f('Decision','decision','text',['approved','held','declined','correct']),f('New code for correction','code','text',codes,false),reason()])+
      form('Prepare settlement','prepare_batch',[partner()])+form('Answer support ticket','answer_ticket',[f('Ticket reference','ticket'),f('Reply','response')])+'</div>';
  }
  if(s.canVerify) body+=form('Reconcile settlement','verify_batch',[f('Statement reference','batch'),f('Outcome','outcome','text',['paid','failed','void']),f('Actual bank or UPI transaction reference','reference','text',null,false),reason(),f('Bank evidence confirms exact transfer despite later adjustment','bankMatched','text',[['false','No exception'],['true','Verified bank exception']])]);
  if(s.orders) body+=table('Recent bookings',s.orders,[['id','Booking'],['code','Credited code'],['channel','Checkout'],['amount','Package',money],['captured','Captured',money],['review','Review'],['reason','Reason']])+table('Recent operations',s.audit,[['created','Date',date],['actor','Actor'],['action','Action'],['entity','Record'],['detail','Detail']]);
  return layout('Partner desk',body,'portal.js');
}
