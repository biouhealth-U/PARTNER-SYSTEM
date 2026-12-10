// Source-side coordination for a priced referral checkout. Database calls use the Cloudflare D1 interface.
export function stageIntent(db,order,intent,accepted,deadline) {
  const payload=JSON.stringify({intent,accepted:{total:accepted.total,discount:accepted.discount,code:accepted.code}});
  return db.prepare(`INSERT INTO partner_checkout_intents(order_key,payload,deadline) VALUES(?,?,?)
    ON CONFLICT(order_key) DO UPDATE SET payload=excluded.payload`).bind(order,payload,deadline).run();
}
export async function reserveStaged(db,bridge,order) {
  const row=await db.prepare('SELECT * FROM partner_checkout_intents WHERE order_key=?').bind(order).first();
  if(!row || !['pending','reserved','consumed'].includes(row.state)) throw Object.assign(new Error('Checkout reservation no longer active'),{status:409});
  if(row.state==='consumed') return {order,committed:true};
  const {intent,accepted}=JSON.parse(row.payload);
  const result=await bridge.reserve(order,intent,accepted);
  const updated=await db.prepare("UPDATE partner_checkout_intents SET state='reserved' WHERE order_key=? AND state IN ('pending','reserved') RETURNING order_key")
    .bind(order).first();
  if(!updated) throw Object.assign(new Error('Checkout closed while reserving. Reload its final status'),{status:409});
  return result;
}
// Include in the SAME db.batch([...]) as the real booking insert and operational changes.
// On an ambiguous retry first look up the authoritative local order by its stable key.
export function commitReservationStatement(db,order) {
  return db.prepare('INSERT INTO partner_committed_orders(order_key) VALUES(?)').bind(order);
}
export async function releaseExpired(db,bridge,{now=Date.now(),limit=50}={}) {
  const due=await db.prepare(`SELECT order_key FROM partner_checkout_intents WHERE
    (state IN ('pending','reserved') AND deadline<=?) OR state='releasing' ORDER BY deadline LIMIT ?`).bind(now,limit).all();
  const result={released:0,needsRetry:0};
  for(const row of due.results) {
    const k=row.order_key;
    const claim=await db.prepare(`UPDATE partner_checkout_intents SET state='releasing'
      WHERE order_key=? AND state IN ('pending','reserved','releasing') RETURNING order_key`).bind(k).first();
    if(!claim) continue;
    try {
      await bridge.release(k);
      await db.prepare("UPDATE partner_checkout_intents SET state='released' WHERE order_key=? AND state='releasing'").bind(k).run();
      result.released++;
    } catch {result.needsRetry++;}
  }
  return result;
}
