import { audit, check, choice, code, day, field, id, number, one, ref } from './db.mjs';
import { active, placement } from './program.mjs';

export const bookingChannels=['website','whatsapp','staff'];
async function recentTouch(db, value, now) {
  if (!value) return null;
  return (await db.prepare('SELECT code FROM visits WHERE id=? AND first>=?').get(ref(value),now-30*day))?.code??null;
}
export async function attribution(db,d,now) {
  const first=(await recentTouch(db,d.firstVisit,now)), last=(await recentTouch(db,d.lastVisit,now));
  const explicit=d.code ? code(d.code) : null;
  const asset=explicit??last??first;
  const p=asset?(await placement(db,asset)):null;
  if (explicit) check(active(p,now),'Referral code is invalid, expired or paused',422);
  const selected=active(p,now)?p:null;
  const method=explicit?choice(d.entryMethod??'manual',['manual','barcode','whatsapp_code','promotion_button']):null;
  if(method==='barcode') check(d.channel==='staff','Counter barcodes require a staff booking');
  if(method==='whatsapp_code') check(d.channel==='whatsapp','WhatsApp codes require a WhatsApp booking');
  return {p:selected,origin:first??last??selected?.code??null,mode:method??(selected?'visit':'direct'),
    conflict:!!(explicit && (last??first) && explicit!==(last??first))};
}
export async function quote(db,d,now,cfg) {
  check(typeof d.person==='string' && /^[a-f0-9]{64}$/.test(d.person),'Provide a keyed customer identifier');
  check(typeof d.priorCompleted==='boolean','Supply authoritative prior completed-customer status');
  const amount=number(d.amount,100000000,1), collection=number(d.collection), sku=ref(d.sku), version=ref(d.catalogVersion);
  const channel=choice(d.channel,bookingChannels), a=(await attribution(db,d,now));
  const history=(await db.prepare('SELECT * FROM customers WHERE person=?').get(d.person));
  const repeat=!!history || d.priorCompleted;
  const eligible=a.p && (!repeat || a.p.repeats);
  let discount=eligible?Math.min(amount,a.p.discount):0, rate=eligible && cfg.performance?a.p.rate:0;
  const budget=number(d.incentiveBudget??0), exposure=discount+Math.round((amount-discount)*rate/10000);
  const offerReason=exposure>budget?'margin_floor':null;
  if(offerReason) {discount=0;rate=0;}
  return {sku,catalogVersion:version,channel,amount,collection,discount,rate,offerReason,total:amount-discount+collection,
    code:a.p?.code??null,origin:history?history.origin:repeat?null:a.origin,mode:a.mode,conflict:a.conflict,repeat};
}
export async function book(db,d,now,cfg) {
  const key=ref(d.order);
  check(!(await db.prepare('SELECT 1 FROM voided_intents WHERE order_id=?').get(key)),'Checkout reservation was released',409);
  check(!(await db.prepare('SELECT 1 FROM orders WHERE id=?').get(key)),'Order reference already exists',409);
  const q=(await quote(db,d,now,cfg));
  check(q.total===number(d.expectedTotal) && q.discount===number(d.expectedDiscount) && q.code===(d.expectedCode??null),
    'Quote changed. Refresh it and obtain customer confirmation',409);
  const reserve=!q.repeat && (q.rate>0 || q.discount>0) && !(await placement(db,q.code)).repeats;
  if(reserve) check(!(await db.prepare('SELECT 1 FROM orders WHERE person=? AND reserves_first=1').get(d.person)),
    'An earlier booking reserves the first offer. Cancel it or continue at the ordinary price',409);
  db.prepare(`INSERT INTO orders(id,person,code,origin,channel,mode,sku,catalog_version,amount,collection,discount,rate,repeat,created,prior_known,reserves_first,incentive_budget)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(key,d.person,q.code,q.origin,q.channel,q.mode,q.sku,q.catalogVersion,q.amount,q.collection,q.discount,q.rate,+q.repeat,now,+d.priorCompleted,+reserve,number(d.incentiveBudget??0));
  audit(db,'booking','book',key,q.conflict?'explicit code overrode link':q.mode,now);
  return {order:key,...q};
}
function target(o) {
  if (o.completed===null || o.cancelled!==null || o.captured!==o.amount-o.discount+o.collection || o.review==='declined') return 0;
  return Math.round((o.amount-o.discount-o.refund_package)*o.rate/10000);
}
export async function syncEarnings(db,key,now,cfg,o) {
  if (!o.code) return;
  const p=(await placement(db,o.code));
  // Compare by payee as well as order so an audited correction cannot strand the old balance.
  const history=(await db.prepare('SELECT partner,campaign,SUM(amount) AS balance FROM adjustments WHERE order_id=? GROUP BY partner,campaign').all(key));
  const expected=target(o); let previous=0;
  for (const row of history) {
    if(row.partner===p.partner && row.campaign===p.campaign) {previous=row.balance;continue;}
    if(row.balance) entry(db,row.partner,row.campaign,key,-row.balance,now,'credit corrected',now);
  }
  const delta=expected-previous;
  if (delta) entry(db,p.partner,p.campaign,key,delta,delta<0?now:Math.max(o.completed??now,o.paid_at??0)+cfg.holdDays*day,
    delta<0?'commission reversal':'commission earned',now);
}
export function entry(db,partner,campaign,order,amount,due,reason,now) {
  db.prepare('INSERT INTO adjustments VALUES(?,?,?,?,?,?,?,?)').run(id(),partner,campaign,order,amount,due,reason,now);
}
function recognized(db,o,now) {
  if (o.completed===null || o.cancelled!==null || o.captured!==o.amount-o.discount+o.collection) return;
  // An imported returning customer must never count as a newly acquired customer.
  if(o.prior_known) return;
  db.prepare('INSERT OR IGNORE INTO customers(person,origin,first_completed,first_order) VALUES(?,?,?,?)').run(o.person,o.origin,now,o.id);
}
export async function orderEvent(db,d,now,cfg) {
  const key=ref(d.order), kind=choice(d.kind,['payment','collection','complete','refund','cost','cancel']);
  const o=(await one(db,'SELECT * FROM orders WHERE id=?',key));
  const provider=ref(d.reference);
  const amounts=kind==='refund'?[number(d.packageAmount),number(d.collectionAmount)]:
    ['payment','cost'].includes(kind)?[number(d.amount)]:[];
  const fingerprint=JSON.stringify([key,...amounts]);
  const old=(await db.prepare('SELECT digest FROM provider_facts WHERE kind=? AND reference=?').get(kind,provider));
  if (old) {check(old.digest===fingerprint,'Provider reference conflicts with an earlier fact',409);return {order:key,kind,duplicate:true};}
  const gross=o.amount-o.discount+o.collection;
  const updated={...o};
  switch(kind) {
    case 'payment':
      check(o.cancelled===null && o.captured===0 && amounts[0]===gross && gross>0,'Expected a single verified full capture',409);
      db.prepare('UPDATE orders SET captured=?,paid_at=? WHERE id=?').run(gross,now,key); updated.captured=gross; updated.paid_at=now; break;
    case 'collection':
      check(o.cancelled===null && o.collected===null,'Collection already recorded or order cancelled',409);
      db.prepare('UPDATE orders SET collected=? WHERE id=?').run(now,key); updated.collected=now; break;
    case 'complete':
      check(o.collected!==null && o.cancelled===null && o.completed===null,'Confirm collection before completion',409);
      db.prepare('UPDATE orders SET completed=? WHERE id=?').run(now,key); updated.completed=now; break;
    case 'cancel':
      check(o.completed===null && o.captured===o.refund_package+o.refund_collection,'Refund collected money before cancellation',409);
      db.prepare('UPDATE orders SET cancelled=COALESCE(cancelled,?) WHERE id=?').run(now,key); updated.cancelled=o.cancelled??now; break;
    case 'refund': {
      const [pkg,fee]=amounts;
      check(o.captured>0 && pkg+fee>0 && pkg+o.refund_package<=o.amount-o.discount &&
        fee+o.refund_collection<=o.collection,'Refund exceeds the captured component',409);
      const cancel=o.completed===null && o.refund_package+o.refund_collection+pkg+fee===o.captured;
      db.prepare('UPDATE orders SET refund_package=refund_package+?, refund_collection=refund_collection+?, cancelled=COALESCE(cancelled,?) WHERE id=?').run(pkg,fee,cancel?now:null,key);
      updated.refund_package+=pkg;updated.refund_collection+=fee;if(cancel) updated.cancelled=now;
      break;
    }
    case 'cost':
      check(amounts[0]>0,'Record a positive incurred cost');
      db.prepare('UPDATE orders SET cost=cost+? WHERE id=?').run(amounts[0],key); updated.cost+=amounts[0]; break;
  }
  db.prepare('INSERT INTO provider_facts VALUES(?,?,?,?)').run(kind,provider,key,fingerprint);
  recognized(db,updated,now);
  if (updated.cancelled!==null || (updated.completed!==null && updated.captured===gross)) {
    db.prepare('UPDATE orders SET reserves_first=0 WHERE id=?').run(key);
  }
  (await syncEarnings(db,key,now,cfg,updated));
  audit(db,'booking',kind,key,provider,now);
  return {order:key,kind};
}
export async function reviewOrder(db,d,actor,now,cfg) {
  const key=ref(d.order), o=(await one(db,'SELECT * FROM orders WHERE id=?',key));
  const action=choice(d.decision,['approved','held','declined','correct']);
  const reason=field(d.reason,180);
  const updated={...o};
  if (action==='correct') {
    const p=(await placement(db,code(d.code)));
    check(active(p,now),'Destination placement is inactive');
    const eligible=!o.repeat || p.repeats;
    let discount=eligible?Math.min(o.amount,p.discount):0, rate=eligible && cfg.performance?p.rate:0;
    if(discount+Math.round((o.amount-discount)*rate/10000)>o.incentive_budget) {discount=0;rate=0;}
    check(discount===o.discount,'Different customer price. Cancel/refund and requote before fulfilment',409);
    db.prepare("UPDATE orders SET code=?,rate=?,mode='corrected',review='open',reason=? WHERE id=?").run(p.code,rate,reason,key);
    Object.assign(updated,{code:p.code,rate,review:'open'});
  } else {
    db.prepare('UPDATE orders SET review=?,reason=? WHERE id=?').run(action,reason,key);updated.review=action;
  }
  (await syncEarnings(db,key,now,cfg,updated));
  audit(db,actor,'review_'+action,key,(action==='correct'?(o.code??'direct')+' -> '+code(d.code)+' ':'')+reason,now);
  return {order:key,decision:action};
}
