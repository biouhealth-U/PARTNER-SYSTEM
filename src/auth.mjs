import { createPublicKey, verify, createHmac, timingSafeEqual } from 'node:crypto';
import { check } from './db.mjs';

export function mac(secret, text) { return createHmac('sha256', secret).update(text).digest('hex'); }
export function same(a,b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const x=Buffer.from(a), y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
export function verifyIntegration(req, raw, secret, now) {
  const stamp=req.headers['x-biou-time'], signature=req.headers['x-biou-signature'];
  check(typeof stamp==='string' && /^\d{10}$/.test(stamp) && Math.abs(now/1000-Number(stamp))<=300, 'Invalid request signature',401);
  check(same(signature,mac(secret,stamp+'\nPOST\n'+req.url+'\n'+raw)), 'Invalid request signature',401);
}
export function accessVerifier(issuer, audience, fetcher=fetch) {
  let keys=[], expires=0, lastFetch=0;
  return async function identity(token, now) {
    check(typeof token==='string' && token.length<=20000,'Sign in through Bio U Access',401);
    try {
      const [header,payload,sig,...extra]=token.split('.');
      const h=JSON.parse(Buffer.from(header,'base64url')), p=JSON.parse(Buffer.from(payload,'base64url'));
      check(!extra.length && h.alg==='RS256' && typeof h.kid==='string','Invalid session',401);
      if (now>=expires || (!keys.some(k=>k.kid===h.kid) && now-lastFetch>30000)) {
        lastFetch=now;
        const response=await fetcher(issuer+'/cdn-cgi/access/certs',{signal:AbortSignal.timeout(5000)});
        check(response.ok,'Identity provider unavailable',503);
        const body=await response.json();
        check(Array.isArray(body.keys),'Identity provider unavailable',503);
        keys=body.keys; expires=now+300000;
      }
      const key=keys.find(k=>k.kid===h.kid && k.kty==='RSA');
      check(key && verify('RSA-SHA256',Buffer.from(header+'.'+payload),createPublicKey({key,format:'jwk'}),Buffer.from(sig,'base64url')),'Invalid session',401);
      check(p.iss===issuer && (Array.isArray(p.aud)?p.aud:[p.aud]).includes(audience) &&
        Number.isFinite(p.exp) && p.exp>now/1000 && (p.nbf===undefined || Number.isFinite(p.nbf) && p.nbf<=now/1000+30) &&
        typeof p.email==='string' && /^[^\s@]+@[^\s@]+$/.test(p.email),'Expired or invalid session',401);
      return p.email.toLowerCase();
    } catch (e) { if (e.status===503) throw e; throw Object.assign(new Error('Invalid account session'),{status:401}); }
  };
}
export function roles(db,email,cfg) {
  return {email,ops:cfg.ops.includes(email),finance:cfg.finance.includes(email),
    partner:db.prepare('SELECT partner FROM memberships WHERE email=?').get(email)?.partner??null};
}
