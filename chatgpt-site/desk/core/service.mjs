import { audit, check, choice, code, digest, field, id, one, ref, transaction } from './db.mjs';
import { acceptDeliverable, prepareBatch, verifyBatch } from './finance.mjs';
import { attribution, book, bookingChannels, orderEvent, quote, reviewOrder } from './orders.mjs';
import { active, campaignExpense, closeCampaign, createCampaign, createPartner, createPlacement, placement, recordCheckin, recordMetric, setStatus } from './program.mjs';

export async function integration(db,data,scope,now,cfg) {
  const op=field(data.op,30);
  const d=data.data;
  check(d && typeof d==='object' && !Array.isArray(d),'Expected data object');
  check(scope==='booking' || ['resolve','lead'].includes(op),'This integration cannot perform that operation',403);
  if(op==='resolve') {
    const p=(await placement(db,code(d.code)));
    return {valid:active(p,now),code:active(p,now)?p.code:null};
  }
  if(op==='quote') return (await quote(db,d,now,cfg));
  return transaction(db,async()=>{
    const event=ref(data.eventId), fingerprint=(await digest(JSON.stringify([scope,op,d])));
    const old=(await db.prepare('SELECT * FROM receipts WHERE event_id=?').get(event));
    if (old) {check(old.digest===fingerprint,'Event ID was reused with different content',409);return JSON.parse(old.result);}
    let result;
    if(op==='book') result=(await book(db,d,now,cfg));
    else if(op==='checkin') result=await recordCheckin(db,d,'booking',now);
    else if(op==='release_reservation') {
      const key=ref(d.order),o=(await db.prepare('SELECT * FROM orders WHERE id=?').get(key));
      if(o && o.cancelled===null) {
        check(o.captured===0 && o.collected===null && o.completed===null,'Service or payment already started. Reconcile with operations',409);
        db.prepare('UPDATE orders SET cancelled=?, reserves_first=0 WHERE id=?').run(now,key);
      }
      db.prepare('INSERT OR IGNORE INTO voided_intents VALUES(?,?)').run(key,now);
      audit(db,'booking','release_reservation',key,'checkout did not commit',now);
      result={order:key,released:true};
    }
    else if(op==='order_event') result=(await orderEvent(db,d,now,cfg));
    else if(op==='lead') {
      const key=ref(d.lead), a=(await attribution(db,d,now)), channel=choice(d.channel,bookingChannels);
      const previous=(await db.prepare('SELECT * FROM leads WHERE id=?').get(key));
      if(previous) check(previous.code===(a.p?.code??null) && previous.channel===channel,'Lead reference conflicts',409);
      else db.prepare('INSERT INTO leads VALUES(?,?,?,?)').run(key,a.p?.code??null,channel,now);
      result={lead:key,code:a.p?.code??null};
    } else check(false,'Unknown operation',404);
    db.prepare('INSERT INTO receipts VALUES(?,?,?,?)').run(event,fingerprint,JSON.stringify(result),now);
    return result;
  });
}
export async function staffAction(db,body,identity,now,cfg) {
  return transaction(db,async()=>{
    const d=body.data??{}, op=field(body.op,40), actor=identity.email;
    if(op==='apply') {
      check(!identity.partner && !identity.ops && !identity.finance,'Account already onboarded',409);
      return (await createPartner(db,d,actor,now,true));
    }
    if(op==='ticket') {
      const partner=identity.partner??(identity.ops?ref(d.partner):null);
      check(partner,'Partner membership required',403);
      const key=id();
      db.prepare('INSERT INTO tickets VALUES(?,?,?,NULL,?)').run(key,partner,field(d.subject,200),now);
      return {ticket:key};
    }
    if(op==='verify_batch') {
      check(identity.finance,'Finance verification access required',403);
      return (await verifyBatch(db,d,actor,now));
    }
    check(identity.ops,'Operations access required',403);
    switch(op) {
      case 'partner': return (await createPartner(db,d,actor,now));
      case 'partner_status': return (await setStatus(db,d,actor,now));
      case 'campaign': return (await createCampaign(db,d,actor,now,cfg));
      case 'close_campaign':return (await closeCampaign(db,d,actor,now));
      case 'placement':return (await createPlacement(db,d,actor,now));
      case 'checkin':return await recordCheckin(db,d,actor,now);
      case 'metric':return (await recordMetric(db,d,actor,now));
      case 'expense':return (await campaignExpense(db,d,actor,now));
      case 'deliverable':return (await acceptDeliverable(db,d,actor,now,cfg));
      case 'review':return (await reviewOrder(db,d,actor,now,cfg));
      case 'prepare_batch':return (await prepareBatch(db,d,actor,now,cfg));
      case 'answer_ticket': {
        const ticket=(await one(db,'SELECT * FROM tickets WHERE id=?',ref(d.ticket)));
        db.prepare('UPDATE tickets SET response=? WHERE id=?').run(field(d.response,300),ticket.id);
        audit(db,actor,op,ticket.id,'answered',now);return {ticket:ticket.id};
      }
      default:check(false,'Unknown action',404);
    }
  });
}
