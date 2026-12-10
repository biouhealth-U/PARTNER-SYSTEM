const kinds=['creator','social_collaborator','agency','gym','society','employer','pharmacy','clinician','other'];
const money=(n,l)=>[n,l,'money',false], opt=(n,l)=>[n,l,'text',false];
export function definition(op,s){
 const P=(s.partners??[]).map(x=>[x.id,x.name]),C=(s.campaigns??[]).map(x=>[x.id,x.name]),A=(s.rows??[]).map(x=>[x.code,x.code+' · '+x.label]);
 const O=(s.orders??[]).map(x=>[x.id,x.id+' · '+(x.code??'Direct')]), B=(s.batches??[]).filter(x=>x.status==='prepared').map(x=>[x.id,x.id]);
 const partner=['partner','Partner',P],camp=['campaign','Campaign',C], reason=['reason','Reason or private reference','text'];
 return {
  apply:['Apply to partner with Bio U',[['name','Public partner name','text'],['kind','Partner category',kinds],opt('area','Area')]],
  partner:['Add partner',[['name','Public partner name','text'],['email','ChatGPT sign-in email','email'],['kind','Partner category',kinds],opt('area','Area')]],
  partner_status:['Change partner status',[partner,['status','New status',['active','paused','declined']],reason]],
  campaign:['Create campaign',[partner,['name','Campaign name','text'],['model','Agreement',['tracking','fixed','performance']],['start','First active date (IST)','ist'],['end','First inactive date (IST)','ist'],money('fixed','Fixed creative fee (₹)'),['rate','Commission basis points, 100 = 1%','integer',false],money('discount','Customer discount (₹)'),['repeats','Offer on repeat bookings',[['false','No'],['true','Yes']]],opt('evidence','Approved agreement-line reference')]],
  close_campaign:['Close campaign',[camp,reason]],
  placement:['Create placement',[camp,['label','Placement label','text'],['code','Unique code','text'],['platform','Platform',['instagram','youtube','facebook','whatsapp','linkedin','offline','website','other']],['format','Format',['reel','story','bio','post','video','short','live','group','counter','poster','event','other']],opt('handle','Public handle'),['medium','Link medium',['social','referral','print','messaging','email']],['assist','Additional collaborator',P,false]]],
  metric:['Record platform metrics',[['code','Placement',A],['day','Reporting day','date'],['impressions','Impressions','integer'],['reach','Daily reach','integer'],['source','Source',['creator_reported','platform_export']]]],
  expense:['Record campaign expense',[camp,['reference','Unique accounting line','text'],['amount','Actual cost (₹)','money'],reason]],
  deliverable:['Accept creative deliverable',[camp,['proof','Public permalink or evidence:ID','text']]],
  checkin:['Record attended visit',[['code','Scan or enter referral code','text'],['reference','Opaque visit reference from the staff register','text'],['setting','Visit setting',['counter','camp','home_collection']],['method','Code entry',['barcode','typed','qr']]]],
  review:['Review booking',[['order','Booking reference','text'],['decision','Decision',['approved','held','declined','correct']],['code','New code for a correction',A,false],reason]],
  prepare_batch:['Prepare settlement',[partner]],
  verify_batch:['Reconcile settlement',[['batch','Prepared statement',B],['outcome','Bank outcome',['paid','failed','void']],opt('reference','Bank or UPI reference for a paid transfer'),reason,['bankMatched','Bank evidence confirms amount after a later adjustment',[['false','Standard reconciliation'],['true','Verified exception']]]]],
  ticket:['Open support request',[...(s.role==='staff'?[partner]:[]),['subject','Programme request, excluding customer details','text']]],
  answer_ticket:['Answer support request',[['ticket','Ticket',(s.tickets??[]).map(x=>[x.id,x.subject])],['response','Response','text']]],
  staff_access:['Manage staff access',[['email','Verified ChatGPT account email','email'],['level','Access',['operations','finance','remove']],reason]]
 }[op];
}
export function typedData(form){
 const d={};for(const el of form.elements){if(!el.name||el.value==='')continue;
  if(el.dataset.kind==='money')d[el.name]=Math.round(Number(el.value)*100);
  else if(el.dataset.kind==='integer')d[el.name]=Number(el.value);
  else if(el.dataset.kind==='ist')d[el.name]=Date.parse(el.value+'T00:00:00+05:30');
  else if(['repeats','bankMatched'].includes(el.name))d[el.name]=el.value==='true';
  else d[el.name]=el.value;
 }return d;
}
