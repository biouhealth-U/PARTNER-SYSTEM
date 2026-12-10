import { audit, check, choice, code, field, id, number, one, ref } from './db.mjs';

export const kinds = ['creator','social_collaborator','agency','gym','society','employer','pharmacy','clinician','other'];
export const platforms = ['instagram','youtube','facebook','whatsapp','linkedin','offline','website','other'];
export const formats = ['reel','story','bio','post','video','short','live','group','counter','poster','event','other'];
export const modes = ['tracking','fixed','performance'];
const performanceKinds = ['gym','society','employer','other'];
export function emailAddress(value) {
  const email = field(value, 240).toLowerCase();
  check(/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email), 'Enter a valid account email');
  return email;
}
export async function createPartner(db, data, actor, now, application = false) {
  const email = emailAddress(application ? actor : data.email);
  check(!(await db.prepare('SELECT 1 FROM memberships WHERE email=?').get(email)), 'Account is already linked', 409);
  const partner = id(), name = field(data.name, 90), kind = choice(data.kind, kinds);
  db.prepare('INSERT INTO partners VALUES(?,?,?,?,?,?)').run(partner, name, kind, field(data.area, 90, true), application ? 'pending' : 'active', now);
  db.prepare('INSERT INTO memberships VALUES(?,?)').run(email, partner);
  audit(db, actor, application ? 'application' : 'create_partner', partner, kind, now);
  return { partner };
}
export async function setStatus(db, data, actor, now) {
  const partner = (await one(db, 'SELECT * FROM partners WHERE id=?', ref(data.partner)));
  const status = choice(data.status, ['active','paused','declined']);
  const allowed = {pending:['active','declined'], active:['paused'], paused:['active'], declined:['active']};
  check(allowed[partner.status].includes(status), 'Invalid partner status change', 409);
  const reason = field(data.reason, 180);
  db.prepare('UPDATE partners SET status=? WHERE id=?').run(status, partner.id);
  audit(db, actor, 'partner_status', partner.id, status+' '+reason, now);
  return { status };
}
export async function createCampaign(db, data, actor, now, config) {
  const p = (await one(db, 'SELECT * FROM partners WHERE id=?', ref(data.partner)));
  check(p.status === 'active', 'Activate the partner first', 409);
  const model = choice(data.model, modes), rate = number(data.rate ?? 0, 10000), fixed = number(data.fixed ?? 0);
  const discount = number(data.discount ?? 0), repeats = data.repeats === true ? 1 : 0;
  const evidence = field(data.evidence, 120, true);
  if(model!=='tracking') check(!(await db.prepare('SELECT id FROM campaigns WHERE partner=? AND evidence=? AND model<>\'tracking\'').get(p.id,evidence)),'Agreement reference already used for this partner',409);
  if (model === 'performance') {
    check(config.performance && performanceKinds.includes(p.kind) && rate > 0 && !!evidence && fixed === 0, 'Performance terms require an eligible category, programme approval and contract reference');
  } else {
    check(rate === 0 && (model === 'fixed' ? fixed > 0 && !!evidence : fixed === 0), 'Invalid fee or missing deliverable agreement');
  }
  if (['clinician','pharmacy'].includes(p.kind)) check(model === 'tracking' && discount === 0, 'This category supports tracking only');
  const start = number(data.start, 8640000000000000), end = number(data.end, 8640000000000000);
  check(end > start, 'Campaign end must follow start');
  const campaign = id();
  db.prepare('INSERT INTO campaigns(id,partner,name,model,fixed,rate,discount,repeats,evidence,start,end,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(campaign,p.id,field(data.name,100),model,fixed,rate,discount,repeats,evidence,start,end,now);
  audit(db,actor,'create_campaign',campaign,model,now);
  return { campaign };
}
export async function closeCampaign(db, data, actor, now) {
  const c=(await one(db,'SELECT * FROM campaigns WHERE id=?',ref(data.campaign)));
  db.prepare("UPDATE campaigns SET status='closed' WHERE id=?").run(c.id);
  audit(db,actor,'close_campaign',c.id,field(data.reason,160),now);
  return { campaign:c.id, status:'closed' };
}
export async function createPlacement(db, data, actor, now) {
  const c = (await one(db,'SELECT * FROM campaigns WHERE id=?',ref(data.campaign)));
  const asset = code(data.code);
  check(!(await db.prepare('SELECT 1 FROM placements WHERE code=?').get(asset)),'Code already exists',409);
  const assist = data.assist ? ref(data.assist) : null;
  if (assist) {
    const p = (await one(db,'SELECT * FROM partners WHERE id=?',assist));
    check(assist !== c.partner && p.status === 'active','Select a different active collaborator');
  }
  const platform=choice(data.platform,platforms), format=choice(data.format,formats);
  const medium=choice(data.medium??'referral',['social','referral','print','messaging','email']);
  db.prepare('INSERT INTO placements VALUES(?,?,?,?,?,?,?,?,?)').run(asset,c.id,field(data.label,100),platform,format,field(data.handle,100,true),medium,assist,now);
  audit(db,actor,'create_placement',asset,platform+'/'+format,now);
  return { code:asset };
}
export async function placement(db, asset) {
  return (await db.prepare(`SELECT x.*,c.partner,c.name AS campaign_name,c.model,c.rate,c.discount,c.repeats,c.start,c.end,
    c.status AS campaign_status,p.name AS partner_name,p.status AS partner_status FROM placements x
    JOIN campaigns c ON c.id=x.campaign JOIN partners p ON p.id=c.partner WHERE x.code=?`).get(asset));
}
export function active(p, now) {
  return !!p && p.partner_status === 'active' && p.campaign_status === 'active' && p.start <= now && now < p.end;
}
export async function visit(db, asset, channel, visitor, now) {
  const p=(await placement(db,asset));
  check(active(p,now),'This promotion is inactive',410);
  const seen=(await db.prepare('SELECT id FROM visits WHERE code=? AND visitor=? AND channel=? AND last>=? ORDER BY last DESC LIMIT 1')
    .get(asset,visitor,channel,now-1800000));
  if (seen) { db.prepare('UPDATE visits SET last=? WHERE id=?').run(now,seen.id); return seen.id; }
  const key=id();
  db.prepare('INSERT INTO visits VALUES(?,?,?,?,?,?)').run(key,asset,channel,visitor,now,now);
  return key;
}
export async function recordMetric(db, data, actor, now) {
  const p=(await one(db,'SELECT * FROM placements WHERE code=?',code(data.code)));
  const date=field(data.day,10);
  check(/^\d{4}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date,'Use a calendar date');
  const impressions=number(data.impressions,2000000000), reach=number(data.reach,2000000000);
  check(reach<=impressions,'Reach exceeds impressions');
  const source=choice(data.source,['creator_reported','platform_export']);
  db.prepare(`INSERT INTO metrics VALUES(?,?,?,?,?) ON CONFLICT(code,day) DO UPDATE SET
    impressions=excluded.impressions,reach=excluded.reach,source=excluded.source`).run(p.code,date,impressions,reach,source);
  audit(db,actor,'record_native_metric',p.code,date+' '+source,now);
  return { code:p.code, day:date };
}
export async function campaignExpense(db,data,actor,now) {
  const c=(await one(db,'SELECT id FROM campaigns WHERE id=?',ref(data.campaign)));
  const key=ref(data.reference);
  check(!(await db.prepare('SELECT 1 FROM expenses WHERE id=?').get(key)),'Expense reference already recorded',409);
  db.prepare('INSERT INTO expenses VALUES(?,?,?,?,?)').run(key,c.id,number(data.amount,100000000,1),field(data.reason,160),now);
  audit(db,actor,'record_campaign_cost',key,c.id,now);
  return { expense:key };
}

// One reference comes from one attended visit in the reception or collection register.
export async function recordCheckin(db,data,actor,now) {
  const reference=ref(data.reference), entry=field(data.code,320);
  const scanned=entry.match(/^https:\/\/[^/?#\s]+\/(?:q|r)\/([a-z0-9-]{3,32})\/?$/i);
  const asset=code(scanned?scanned[1]:entry);
  const setting=choice(data.setting,['counter','camp','home_collection']);
  const method=choice(data.method,['barcode','typed','qr']);
  const existing=await db.prepare('SELECT code,setting,method FROM checkins WHERE reference=?').get(reference);
  if (existing) {
    check(existing.code===asset && existing.setting===setting && existing.method===method,'This visit reference has different details',409);
    return {reference,code:asset};
  }
  check(active(await placement(db,asset),now),'This placement is inactive or unknown',409);
  db.prepare('INSERT INTO checkins(reference,code,setting,method,created) VALUES(?,?,?,?,?)').run(reference,asset,setting,method,now);
  audit(db,actor,'checkin',reference,asset+' / '+setting+' / '+method,now);
  return {reference,code:asset};
}
