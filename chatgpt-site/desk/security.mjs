import { check, field, audit } from './core/db.mjs';
import { emailAddress } from './core/program.mjs';
export const settings=env=>({performance:env.DESK_ENABLE_PERFORMANCE==='true',holdDays:7,minimum:50000,cadenceDays:15,
  store:env.DESK_STOREFRONT||'https://biouhealth.com/packages',whatsapp:env.DESK_WHATSAPP||'',session:env.DESK_SESSION_SECRET||''});
export async function identity(db,req,env){
  const uid=req.headers.get('oai-authenticated-user-id'),raw=req.headers.get('oai-authenticated-user-email');
  check(uid&&raw,'Sign in with ChatGPT to open your programme workspace.',401);
  const email=emailAddress(raw), staff=await db.prepare('SELECT level FROM desk_staff WHERE email=?').get(email);
  const member=await db.prepare('SELECT partner FROM memberships WHERE email=?').get(email);
  const owner=!!env.DESK_OWNER_EMAIL && email===env.DESK_OWNER_EMAIL.toLowerCase();
  if(owner||staff||member){
    const binding=await db.prepare('SELECT site_user,email FROM desk_identities WHERE site_user=? OR email=?').all(uid,email);
    check(!binding.length||binding.every(r=>r.site_user===uid&&r.email===email),'The account binding needs review by the programme owner.',403);
    if(!binding.length)await db.atomic(async()=>{db.prepare('INSERT OR IGNORE INTO desk_identities VALUES(?,?)').run(uid,email);});
    const confirmed=await db.prepare('SELECT site_user FROM desk_identities WHERE email=?').get(email);
    check(confirmed?.site_user===uid,'The account binding needs review.',403);
  }
  return {uid,email,owner,ops:owner||staff?.level==='operations',finance:staff?.level==='finance',partner:member?.partner??null};
}
export async function changeStaff(db,d,actor,env,now){
  check(actor.owner,'Only the programme owner can manage staff access.',403);
  const email=emailAddress(d.email);
  check(email!==env.DESK_OWNER_EMAIL?.toLowerCase(),'The owner and independent finance verifier must be different.');
  check(['operations','finance','remove'].includes(d.level),'Choose a valid access level.');
  await db.atomic(async()=>{
    if(d.level==='remove')db.prepare('DELETE FROM desk_staff WHERE email=?').run(email);
    else db.prepare('INSERT INTO desk_staff VALUES(?,?) ON CONFLICT(email) DO UPDATE SET level=excluded.level').run(email,d.level);
    audit(db,actor.email,'staff_access',email,d.level+' / '+field(d.reason,150),now);
  });
  return {saved:true};
}
export async function hmac(secret,text){
  const e=new TextEncoder(), k=await crypto.subtle.importKey('raw',e.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC',k,e.encode(text)))].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export async function verifyMac(secret,text,hex){
  if(!/^[a-f0-9]{64}$/.test(hex??''))return false;
  const e=new TextEncoder(),k=await crypto.subtle.importKey('raw',e.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('HMAC',k,Uint8Array.from(hex.match(/../g),b=>parseInt(b,16)),e.encode(text));
}
export async function verifiedIntegration(req,raw,env,scope,now){
  const key=scope==='booking'?env.DESK_BOOKING_SECRET:env.DESK_AAYUG_SECRET;
  check(typeof key==='string'&&key.length>=32,'This integration has not been connected.',503);
  const t=req.headers.get('x-biou-time'),u=new URL(req.url);
  check(/^\d{10}$/.test(t??'')&&Math.abs(now/1000-Number(t))<=300,'Invalid request signature.',401);
  check(await verifyMac(key,t+'\nPOST\n'+u.pathname+u.search+'\n'+raw,req.headers.get('x-biou-signature')),'Invalid request signature.',401);
}
