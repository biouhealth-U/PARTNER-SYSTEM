import { field, number } from './db.mjs';

// Event counts, order cohorts and native counters have distinct meanings. Each subquery aggregates before joining.
export async function report(db, partner, start=0, end=8640000000000000) {
  number(start,8640000000000000); number(end,8640000000000000,start+1);
  const scope=partner??'';
  const q=`WITH
    pv AS (SELECT code,SUM(views) pageViews FROM opens WHERE day_start>=?1 AND day_start<?2 GROUP BY code),
    v AS (SELECT code,COUNT(*) visits,SUM(channel='qr') scans,SUM(channel='link') linkVisits FROM visits
          WHERE first>=?1 AND first<?2 GROUP BY code),
    a AS (SELECT v.code,SUM(a.channel='website') websiteClicks,SUM(a.channel='whatsapp') whatsappClicks
          FROM actions a JOIN visits v ON v.id=a.visit WHERE a.time>=?1 AND a.time<?2 GROUP BY v.code),
    h AS (SELECT code,COUNT(*) attendedVisits FROM checkins WHERE created>=?1 AND created<?2 GROUP BY code),
    l AS (SELECT code,COUNT(*) leads FROM leads WHERE created>=?1 AND created<?2 GROUP BY code),
    o AS (SELECT code,COUNT(*) bookings,SUM(mode='manual') enteredCodes,SUM(mode='barcode') barcodeBookings,SUM(mode='whatsapp_code') whatsappCodes,SUM(channel='whatsapp') whatsappBookings,
          SUM(completed IS NOT NULL AND cancelled IS NULL AND captured=amount-discount+collection AND captured-refund_package-refund_collection>0) paidCompleted,
          SUM(cancelled IS NOT NULL) cancellations,SUM(refund_package+refund_collection) refunds,
          SUM(captured-refund_package-refund_collection) receipts,SUM(cost) cost FROM orders
          WHERE created>=?1 AND created<?2 GROUP BY code),
    n AS (SELECT c.origin code,COUNT(*) acquired FROM customers c JOIN orders o ON o.id=c.first_order
          WHERE c.first_completed>=?1 AND c.first_completed<?2 AND o.captured-o.refund_package-o.refund_collection>0 GROUP BY c.origin),
    m AS (SELECT code,SUM(impressions) impressions FROM metrics WHERE day>=?3 AND day<?4 GROUP BY code)
    SELECT x.code,x.label,x.platform,x.format,x.handle,x.medium,x.assist,c.id campaign,c.name campaignName,
    c.partner,p.name partnerName,c.model,COALESCE(pv.pageViews,0) pageViews,COALESCE(v.visits,0) visits,COALESCE(scans,0) scans,COALESCE(linkVisits,0) linkVisits,
    COALESCE(websiteClicks,0) websiteClicks,COALESCE(whatsappClicks,0) whatsappClicks,COALESCE(l.leads,0) leads,COALESCE(h.attendedVisits,0) attendedVisits,
    COALESCE(bookings,0) bookings,COALESCE(enteredCodes,0) enteredCodes,COALESCE(barcodeBookings,0) barcodeBookings,COALESCE(whatsappCodes,0) whatsappCodes,COALESCE(whatsappBookings,0) whatsappBookings,
    COALESCE(paidCompleted,0) paidCompleted,COALESCE(acquired,0) acquired,COALESCE(cancellations,0) cancellations,
    COALESCE(refunds,0) refunds,COALESCE(receipts,0) receipts,COALESCE(cost,0) cost, m.impressions
    FROM placements x JOIN campaigns c ON c.id=x.campaign JOIN partners p ON p.id=c.partner
    LEFT JOIN pv ON pv.code=x.code LEFT JOIN v ON v.code=x.code LEFT JOIN a ON a.code=x.code LEFT JOIN l ON l.code=x.code LEFT JOIN o ON o.code=x.code
    LEFT JOIN h ON h.code=x.code LEFT JOIN n ON n.code=x.code LEFT JOIN m ON m.code=x.code
    WHERE ?5='' OR c.partner=?5 OR x.assist=?5 ORDER BY p.name,c.name,x.label`;
  const ist = t => new Date(Math.min(t,4102444800000)+19800000).toISOString().slice(0,10);
  const rows=(await db.prepare(q).all({'1':start,'2':end,'3':ist(start),'4':ist(end),'5':scope}));
  return rows.map(row=>{
    if(!partner) return row;
    const {cost,receipts,refunds,assist,partner:owner,...safe}=row;
    return {...safe,credit:partner===owner?'primary':'assist only'};
  });
}
export async function statementLines(db,scope='',batch='',recent=false) {
  const sql=`SELECT b.id batch,a.order_id booking,a.campaign,a.reason,a.amount FROM batch_items i
    JOIN batches b ON b.id=i.batch JOIN adjustments a ON a.id=i.adjustment
    WHERE (?='' OR b.partner=?) AND (?='' OR b.id=?) ORDER BY b.created DESC,b.id,a.created,a.id`;
  return (await db.prepare(sql+(recent?' LIMIT 2000':'')).all(scope,scope,batch,batch));
}
export async function dashboard(db,identity,from=0,to=8640000000000000) {
  const internal=identity.ops||identity.finance, p=internal?'':identity.partner;
  if (!internal && !p) return {role:'applicant'};
  const rows=(await report(db,p||null,from,to));
  const partners=internal?(await db.prepare('SELECT * FROM partners ORDER BY name').all()):
    (await db.prepare('SELECT id,name,kind,area,status FROM partners WHERE id=?').all(p));
  const campaigns=(await db.prepare(`SELECT id,name,partner,model,fixed,rate,discount,repeats,start,end,status FROM campaigns
    WHERE ?='' OR partner=? ORDER BY created DESC`).all(p,p));
  const batches=(await db.prepare(`SELECT id,partner,total,status,reference,created,updated FROM batches
    WHERE ?='' OR partner=? ORDER BY created DESC LIMIT 300`).all(p,p));
  const statement=(await statementLines(db,p,'',true));
  const balances=(await db.prepare(`SELECT a.partner, SUM(a.amount) earned,COALESCE((SELECT SUM(b.total) FROM batches b
    WHERE b.partner=a.partner AND b.status='paid'),0) paid FROM adjustments a WHERE ?='' OR a.partner=? GROUP BY a.partner`).all(p,p));
  const tickets=(await db.prepare('SELECT * FROM tickets WHERE ?=\'\' OR partner=? ORDER BY created DESC LIMIT 100').all(p,p));
  const native=(await db.prepare(`SELECT m.* FROM metrics m JOIN placements x ON x.code=m.code JOIN campaigns c ON c.id=x.campaign
    WHERE ?='' OR c.partner=? OR x.assist=? ORDER BY day DESC LIMIT 500`).all(p,p,p));
  const result={role:internal?'staff':'partner',canOperate:identity.ops,canVerify:identity.finance,partners,campaigns,rows,batches,statement,balances,tickets,native};
  if(internal) {
    // Reconcile a cohort's actual receipts and costs with its liabilities and campaign expenses.
    const feesByCampaign=new Map((await db.prepare(`SELECT a.campaign,SUM(a.amount) n FROM adjustments a LEFT JOIN orders o ON o.id=a.order_id
      WHERE COALESCE(o.created,a.created)>=? AND COALESCE(o.created,a.created)<? GROUP BY a.campaign`).all(from,to)).map(r=>[r.campaign,r.n]));
    const spendByCampaign=new Map((await db.prepare('SELECT campaign,SUM(amount) n FROM expenses WHERE created>=? AND created<? GROUP BY campaign').all(from,to)).map(r=>[r.campaign,r.n]));
    result.economics=campaigns.map(c=>{
      const assets=rows.filter(r=>r.campaign===c.id);
      const sum=key=>assets.reduce((t,r)=>t+r[key],0);
      const fees=feesByCampaign.get(c.id)??0,spend=spendByCampaign.get(c.id)??0;
      const acquired=sum('acquired');
      return {campaign:c.id,name:c.name,netReceipts:sum('receipts'),incurredCost:sum('cost'),partnerFees:fees,campaignSpend:spend,
        acquired,acquisitionCost:acquired?Math.round((fees+spend)/acquired):null,contribution:sum('receipts')-sum('cost')-fees-spend};
    });
    result.orders=(await db.prepare('SELECT id,created,code,channel,mode,amount,collection,discount,captured,completed,cancelled,review,reason,refund_package,refund_collection FROM orders ORDER BY created DESC LIMIT 200').all());
    result.audit=(await db.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 100').all());
  }
  return result;
}
export function csv(rows) {
  if (!rows.length) return '';
  const columns=Object.keys(rows[0]);
  const escape=x=>{
    let s=String(x??'');
    if (/^[\s]*[=+@-]/.test(s) && typeof x!=='number') s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  return [columns,...rows.map(r=>columns.map(k=>r[k]))].map(row=>row.map(escape).join(',')).join('\r\n')+'\r\n';
}
