import { audit, check, choice, day, field, id, one, ref } from './db.mjs';
import { entry } from './orders.mjs';

export async function acceptDeliverable(db,d,actor,now,cfg) {
  const c=(await one(db,'SELECT * FROM campaigns WHERE id=?',ref(d.campaign)));
  check(c.model==='fixed','Only a fixed deliverable agreement can earn a sponsorship fee');
  let proof=field(d.proof,400);
  if(!/^evidence:[A-Za-z0-9][A-Za-z0-9_.-]{1,90}$/.test(proof)) {
    let url;
    try {url=new URL(proof);} catch {check(false,'Provide an HTTPS permalink or evidence:ID');}
    check(url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash,'Use a public HTTPS permalink without tracking or access tokens');
    proof=url.href;
  }
  check(!(await db.prepare('SELECT 1 FROM deliverables WHERE campaign=?').get(c.id)),'Deliverable already accepted',409);
  db.prepare('INSERT INTO deliverables VALUES(?,?,?,?)').run(c.id,proof,actor,now);
  entry(db,c.partner,c.id,null,c.fixed,now+cfg.holdDays*day,'accepted sponsorship deliverable',now);
  audit(db,actor,'accept_deliverable',c.id,proof,now);
  return {campaign:c.id,amount:c.fixed};
}
export async function available(db,partner,now,except='') {
  const unpaid=(await db.prepare(`SELECT a.*,o.review FROM adjustments a LEFT JOIN orders o ON o.id=a.order_id
    WHERE a.partner=? AND NOT EXISTS(SELECT 1 FROM batch_items i JOIN batches b ON b.id=i.batch
       WHERE i.adjustment=a.id AND b.status IN ('prepared','paid') AND b.id<>?)
    ORDER BY a.created,a.id`).all(partner,except));
  const groups=new Map();
  for(const row of unpaid) {
    const key=row.order_id ? row.order_id+'/'+row.campaign : row.id;
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.values()].flatMap(rows=>{
    const total=rows.reduce((sum,r)=>sum+r.amount,0);
    if(total<=0) return rows;
    return rows.every(r=>r.due<=now && (!r.order_id || r.review==='approved'))?rows:[];
  });
}
export async function prepareBatch(db,d,actor,now,cfg) {
  const p=(await one(db,'SELECT id FROM partners WHERE id=?',ref(d.partner)));
  check(!(await db.prepare("SELECT 1 FROM batches WHERE partner=? AND status='prepared'").get(p.id)),'A settlement awaits confirmation',409);
  const last=(await db.prepare("SELECT MAX(updated) AS t FROM batches WHERE partner=? AND status='paid'").get(p.id)).t;
  check(last===null || now>=last+cfg.cadenceDays*day,'Payout interval has not elapsed',409);
  const rows=(await available(db,p.id,now)), total=rows.reduce((a,r)=>a+r.amount,0);
  check(total>0 && total>=cfg.minimum,'Balance below the settlement minimum',409);
  const batch=id();
  db.prepare("INSERT INTO batches(id,partner,total,status,prepared_by,created,updated) VALUES(?,?,?,'prepared',?,?,?)").run(batch,p.id,total,actor,now,now);
  const insert=db.prepare('INSERT INTO batch_items VALUES(?,?)');
  for (const row of rows) insert.run(batch,row.id);
  audit(db,actor,'prepare_settlement',batch,String(total),now);
  return {batch,total};
}
export async function verifyBatch(db,d,actor,now) {
  const b=(await one(db,'SELECT * FROM batches WHERE id=?',ref(d.batch)));
  check(b.status==='prepared','Settlement already resolved',409);
  check(b.prepared_by!==actor,'A second named person must verify the settlement',403);
  const outcome=choice(d.outcome,['paid','failed','void']);
  const note=field(d.reason,180), reference=outcome==='paid'?ref(d.reference):null;
  if(outcome==='paid') {
    const used=(await db.prepare("SELECT 1 FROM batches WHERE reference=? AND status='paid'").get(reference));
    check(!used,'Bank/UPI reference already recorded',409);
    const original=(await db.prepare('SELECT adjustment FROM batch_items WHERE batch=?').all(b.id)).map(r=>r.adjustment);
    const current=(await available(db,b.partner,now,b.id));
    const eligible=new Set(current.map(r=>r.id));
    const changed=!original.every(k=>eligible.has(k)) || current.some(r=>r.amount<0 && !original.includes(r.id));
    check(!changed || d.bankMatched===true,'Liability changed. Check bank evidence before recording whether funds moved',409);
    if(changed) audit(db,actor,'bank_matched_after_adjustment',b.id,note,now);
  }
  db.prepare('UPDATE batches SET status=?,confirmed_by=?,reference=?,note=?,updated=? WHERE id=?').run(outcome,actor,reference,note,now,b.id);
  audit(db,actor,'settlement_'+outcome,b.id,note,now);
  return {batch:b.id,status:outcome,total:b.total};
}
