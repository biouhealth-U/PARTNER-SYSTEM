// Server-only adapter. Uses standard Web Crypto and fetch (Cloudflare Workers and Node 24).
const enc=new TextEncoder();
async function hexHmac(key,text) {
  const cryptoKey=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',cryptoKey,enc.encode(text)));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function customerKey(secret,canonicalCustomerId) {
  if(typeof secret!=='string' || secret.length<32 || typeof canonicalCustomerId!=='string' || !canonicalCustomerId.trim()) throw new Error('Supply the shared customer key and a canonical customer ID');
  return hexHmac(secret,'biou-partner-person-v1:'+canonicalCustomerId.trim());
}
export function partnerClient({origin,secret,scope='booking',fetcher=fetch,clock=Date.now}) {
  const path='/api/integration/'+scope;
  return async function call(op,data,eventId) {
    const body=JSON.stringify({op,data,...(eventId?{eventId}:{})});
    const stamp=String(Math.floor(clock()/1000));
    const signature=await hexHmac(secret,stamp+'\nPOST\n'+path+'\n'+body);
    const res=await fetcher(new URL(path,origin),{method:'POST',headers:{'content-type':'application/json','x-biou-time':stamp,'x-biou-signature':signature},body,signal:AbortSignal.timeout(8000)});
    const payload=await res.json();
    if(!res.ok) throw Object.assign(new Error(payload.error??'Partner service unavailable'),{status:res.status});
    return payload;
  };
}
export function whatsappReferral(message) {
  const match=String(message).match(/\bBIOU\s+REF\s+([A-Z0-9][A-Z0-9-]{2,31})\b/i);
  return match?match[1].toUpperCase():null;
}
export function landingCode(url) {
  const value=new URL(url).searchParams.get('bu_ref');
  return value && /^[A-Z0-9][A-Z0-9-]{2,31}$/.test(value)?value:null;
}
export function landingTouch(url) {
  const value=new URL(url).searchParams.get('bu_visit');
  return value && /^[a-f0-9-]{36}$/i.test(value)?value:null;
}
// Persist this state in the storefront's encrypted/signed first-party cart or server session.
export function rememberTouch(state,visit,now=Date.now()) {
  const windowMs=30*86400000;
  const first=state?.first && now-state.first.time<windowMs?state.first:null;
  const last=state?.last && now-state.last.time<windowMs?state.last:null;
  if(!visit) return {first:first??last,last};
  const next={id:visit,time:now};
  return {first:first??last??next,last:next};
}
