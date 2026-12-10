// For Cloudflare D1. Add the returned statement to the SAME D1 batch as the operational change.
export function outboxStatement(db,order,eventId,op,data) {
  return db.prepare('INSERT INTO partner_outbox(event_id,order_key,payload) VALUES(?,?,?)')
    .bind(eventId,order,JSON.stringify({op,data}));
}
// Run from a scheduled Worker. Keep one order's events in source order, allow unrelated orders to progress.
export async function drainOutbox(db,send,{limit=40,now=Date.now()}={}) {
  const result={delivered:0,retry:0,blocked:0};
  for(let i=0;i<limit;i++) {
    const lease=crypto.randomUUID();
    const job=await db.prepare(`UPDATE partner_outbox SET lease=?,lease_until=? WHERE seq=(
      SELECT j.seq FROM partner_outbox j WHERE j.status='pending' AND j.retry_at<=? AND j.lease_until<=?
      AND NOT EXISTS(SELECT 1 FROM partner_outbox prev WHERE prev.order_key=j.order_key AND prev.seq<j.seq AND prev.status<>'sent')
      ORDER BY j.seq LIMIT 1) RETURNING *`).bind(lease,now+60000,now,now).first();
    if(!job) break;
    try {
      const p=JSON.parse(job.payload);await send(p.op,p.data,job.event_id);
      await db.prepare("UPDATE partner_outbox SET status='sent',lease=NULL,lease_until=0 WHERE seq=? AND lease=?").bind(job.seq,lease).run();
      result.delivered++;
    } catch(e) {
      const status=e.status??503, permanent=status>=400 && status<500 && ![404,408,429].includes(status);
      const blocked=permanent || job.attempts>=15;
      const delay=Math.min(3600000,15000*2**Math.min(job.attempts,8));
      await db.prepare('UPDATE partner_outbox SET status=?,attempts=attempts+1,retry_at=?,lease=NULL,lease_until=0,last_status=? WHERE seq=? AND lease=?')
        .bind(blocked?'blocked':'pending',now+delay,status,job.seq,lease).run();
      result[blocked?'blocked':'retry']++;
    }
  }
  return result;
}
