import { DeskDB, check, day } from './core/db.mjs';
import { dashboard, statementLines, csv } from './core/report.mjs';
import { integration, staffAction } from './core/service.mjs';
import { settings, identity, changeStaff, verifiedIntegration } from './security.mjs';
import { dailyActivity, dayStart, istDay, sampleView } from './analytics.mjs';
import { referrals } from './referrals.mjs';
const json=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
const csvResponse=(rows,name)=>new Response('\ufeff'+csv(rows),{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="'+name+'.csv"','cache-control':'private,no-store'}});
async function read(req){
  check(req.headers.get('content-type')?.split(';')[0]==='application/json','Use JSON',415);
  const body=await req.text();check(body.length<=32768,'Request too large',413);
  let data;try{data=JSON.parse(body);}catch{check(false,'Invalid JSON',400);}
  check(data&&typeof data==='object'&&!Array.isArray(data),'Expected an object',400);return {body,data};
}
export async function deskFetch(req,env,assets,example){
 const u=new URL(req.url),path=u.pathname,now=Date.now(),db=new DeskDB(env.DB),cfg=settings(env);
 try{
  const key=path==='/'||path==='/portal'?'index.html':path.startsWith('/desk/')?path.slice(6):'';
  if(key&&Object.hasOwn(assets,key)&&['GET','HEAD'].includes(req.method)){
    const [type,raw,binary]=assets[key];let body=req.method==='HEAD'?null:raw;
    if(binary&&body)body=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
    return new Response(body,{headers:{'content-type':type,'cache-control':key==='index.html'?'no-cache':'public,max-age=120','x-content-type-options':'nosniff','referrer-policy':'no-referrer',
      'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
      ...(binary?{'content-disposition':'attachment; filename="Bio-U-Partner-BRD.docx"'}:{})}});
  }
  if(path==='/healthz'&&req.method==='GET'){await db.prepare('SELECT MAX(revision) AS r FROM desk_revisions').get();return json({status:'ok'});}
  if(path.startsWith('/sample/checkout/')||/^\/(sample\/)?(r|q|art)\//.test(path)||/^\/(open|visit|go)\//.test(path)){const r=await referrals(req,env,db,example);if(r)return r;}
  const api=path.match(/^\/api\/integration\/(booking|aayug)$/);
  if(api&&req.method==='POST'){const {body,data}=await read(req);await verifiedIntegration(req,body,env,api[1],now);return json(await integration(db,data,api[1],now,cfg));}
  check(['/api/desk','/api/action','/api/export','/api/statement'].includes(path),'Not found',404);
  const days=Number(u.searchParams.get('days')||30);check([7,30,90].includes(days),'Select 7, 30 or 90 days');
  const sample=u.searchParams.get('workspace')==='sample';
  if(sample){
    check(req.method==='GET'&&path!=='/api/action','The shared example is read-only. Use the booking walkthrough to practice.',403);
    const s=sampleView(example,days);s.signedIn=!!req.headers.get('oai-authenticated-user-id');
    if(path==='/api/export')return csvResponse(s.rows,'biou-sample-placements');
    if(path==='/api/statement'){const batch=u.searchParams.get('batch');return csvResponse(batch?s.statement.filter(line=>line.batch===batch):s.statement,'biou-sample-statements');}
    return json(s);
  }
  const role=await identity(db,req,env);
  if(path==='/api/action'){
   check(req.method==='POST'&&req.headers.get('origin')===u.origin,'Same-origin POST required',403);
   const {data}=await read(req);
   if(data.op==='staff_access')return json(await changeStaff(db,data.data??{},role,env,now));
   return json(await staffAction(db,data,role,now,cfg));
  }
  check(req.method==='GET','Method not allowed',405);
  const hi=dayStart(now)+day,lo=hi-days*day;
  const state=await dashboard(db,role,lo,hi);
  if(path==='/api/statement'){check(state.role!=='applicant','Partner membership required',403);return csvResponse(await statementLines(db,role.ops||role.finance?'':role.partner,u.searchParams.get('batch')??''),'biou-statements');}
  if(path==='/api/export'){check(state.role!=='applicant','Partner membership required',403);return csvResponse(state.rows,'biou-placements');}
  const info={workspace:'live',from:istDay(lo),through:istDay(hi-1),signedIn:true,owner:role.owner,account:role.email};
  if(role.owner){info.staff=await db.prepare('SELECT email,level FROM desk_staff ORDER BY email').all();}
  if(role.ops||role.finance){info.connections={booking:!!env.DESK_BOOKING_SECRET,aayug:!!env.DESK_AAYUG_SECRET};}
  if(state.orders)state.orders=state.orders.filter(o=>o.created>=lo&&o.created<hi);
  if(state.native)state.native=state.native.filter(x=>x.day>=info.from&&x.day<=info.through);
  return json({...state,...info,timeline:state.role==='applicant'?[]:await dailyActivity(db,role,lo,hi)});
 }catch(e){
  if(!e.status)console.error('Partner desk request failed',e.name);
  return json({error:e.status?e.message:'The workspace is temporarily unavailable. Try again.'},e.status??503);
 }
}
