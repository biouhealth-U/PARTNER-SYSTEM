import { day } from './core/db.mjs';
export const fields=['pageViews','visits','scans','websiteClicks','whatsappClicks','leads','bookings','paidCompleted','acquired','receipts','cost','refunds','impressions','enteredCodes','barcodeBookings','whatsappCodes','cancellations','whatsappBookings','attendedVisits'];
export const istDay=t=>new Date(t+19800000).toISOString().slice(0,10);
export const dayStart=t=>Math.floor((t+19800000)/day)*day-19800000;
export async function dailyActivity(db,role,start,end){
  const scope=role.ops||role.finance?'':role.partner;
  if(scope===null||scope===undefined)return [];
  const q=`WITH allowed AS (SELECT x.code FROM placements x JOIN campaigns c ON x.campaign=c.id WHERE ?1='' OR c.partner=?1 OR x.assist=?1),
    raw(code,t,kind,n) AS (
    SELECT code,day_start,'views',views FROM opens WHERE day_start>=?2 AND day_start<?3
    UNION ALL SELECT code,first,'visits',1 FROM visits WHERE first>=?2 AND first<?3
    UNION ALL SELECT code,created,'bookings',1 FROM orders WHERE created>=?2 AND created<?3
    UNION ALL SELECT code,created,'completed',1 FROM orders WHERE created>=?2 AND created<?3 AND completed IS NOT NULL AND cancelled IS NULL AND captured=amount-discount+collection AND captured-refund_package-refund_collection>0
    UNION ALL SELECT code,created,'attended',1 FROM checkins WHERE created>=?2 AND created<?3
    UNION ALL SELECT code,created,'leads',1 FROM leads WHERE created>=?2 AND created<?3)
    SELECT date((t+19800000)/1000,'unixepoch') day,raw.code,kind,SUM(n) n FROM raw JOIN allowed ON allowed.code=raw.code GROUP BY day,raw.code,kind ORDER BY day`;
  return db.prepare(q).all({'1':scope,'2':start,'3':end});
}
export function sampleView(example,days){
  const end=example.anchor+day,start=end-days*day;
  const low=istDay(start), high=istDay(end);
  const rows=example.state.rows.map(x=>({...x,...Object.fromEntries(fields.map(f=>[f,0])),impressions:null,linkVisits:0}));
  const map=new Map(rows.map(x=>[x.code,x]));
  const timeline=[];
  for(const [date,code,...counts] of example.days){
    if(date<low||date>=high)continue;
    const r=map.get(code);
    fields.forEach((f,i)=>{if(f==='impressions'&&counts[i]===null)return;r[f]=(r[f]??0)+(counts[i]??0);});
    for(const [i,k] of [[0,'views'],[1,'visits'],[5,'leads'],[6,'bookings'],[7,'completed'],[18,'attended']])if(counts[i])timeline.push({day:date,code,kind:k,n:counts[i]});
  }
  for(const r of rows)r.linkVisits=r.visits-r.scans;
  const economics=example.state.campaigns.map(c=>{
    const assets=rows.filter(r=>r.campaign===c.id),sum=k=>assets.reduce((n,r)=>n+r[k],0);
    const fees=example.fees.filter(f=>f.campaign===c.id&&f.time>=start&&f.time<end).reduce((n,f)=>n+f.amount,0);
    const spend=example.expenses.filter(f=>f.campaign===c.id&&f.created>=start&&f.created<end).reduce((n,f)=>n+f.amount,0);
    const acquired=sum('acquired');return {campaign:c.id,name:c.name,netReceipts:sum('receipts'),incurredCost:sum('cost'),partnerFees:fees,campaignSpend:spend,acquired,acquisitionCost:acquired?Math.round((fees+spend)/acquired):null,contribution:sum('receipts')-sum('cost')-fees-spend};
  });
  const orders=example.state.orders.filter(o=>o.created>=start&&o.created<end);
  return {...example.state,orders,native:example.state.native.filter(n=>n.day>=low&&n.day<high),rows,economics,timeline,from:low,through:istDay(end-1),workspace:'sample',role:'sample',canOperate:false,canVerify:false};
}
