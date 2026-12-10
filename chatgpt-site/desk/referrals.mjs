import {check,code,day,id,field} from './core/db.mjs';
import {placement,active,visit} from './core/program.mjs';
import {qrSvg,barcodeSvg} from './core/artwork.mjs';
import {hmac,verifyMac,settings} from './security.mjs';
const html=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const page=(title,body,js='')=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+html(title)+' · Bio U</title><link rel="stylesheet" href="/desk/theme.css">'+(js?'<script defer src="/desk/'+(js==='rehearsal'?'rehearsal':'visit')+'.js"></script>':'')+'</head><body class="ref-page"><main class="ref-card"><a class="ref-brand" href="/"><img src="/desk/brand.svg" alt="Bio U">Partner programme</a>'+body+'</main></body></html>';
const jar=req=>Object.fromEntries((req.headers.get('cookie')??'').split(';').map(x=>x.trim().split('=')));
export function publicPage(body,status=200){
 return new Response(body,{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'"}});
}
export async function referrals(req,env,db,fixture){
 const u=new URL(req.url),cfg=settings(env),now=Date.now(), method=req.method;
 const art=u.pathname.match(/^\/(sample\/)?art\/([a-z0-9-]+)\/(qr|barcode)\.svg$/i);
 if(art&&['GET','HEAD'].includes(method)){
   const key=code(art[2]),p=art[1]?fixture.state.rows.find(x=>x.code===key):await placement(db,key);
   check(p,'Unknown placement',404);const value=art[3]==='qr'?qrSvg(u.origin+'/'+(art[1]?'sample/':'')+'q/'+key):barcodeSvg(key);
   return new Response(method==='HEAD'?null:value,{headers:{'content-type':'image/svg+xml','cache-control':'public,max-age=900','x-content-type-options':'nosniff'}});
 }
 const booking=u.pathname.match(/^\/sample\/checkout\/([a-z0-9-]+)$/i);
 if(booking&&['GET','HEAD'].includes(method)){
  const key=code(booking[1]),choices=fixture.state.rows.map(r=>({code:r.code,partnerName:r.partnerName}));
  check(choices.some(r=>r.code===key),'Unknown sample placement',404);
  return publicPage(method==='HEAD'?'':page('Rehearse a referral booking','<div id="rehearsal" data-code="'+key+'" data-options="'+html(JSON.stringify(choices))+'">Opening example checkout…</div>','rehearsal'));
 }
 const route=u.pathname.match(/^\/(sample\/)?(r|q)\/([a-z0-9-]+)\/?$/i);
 if(route&&['GET','HEAD'].includes(method)){
  const key=code(route[3]),ch=route[2]==='q'?'qr':'link';
  if(route[1]){
    const ex=fixture.state.rows.find(r=>r.code===key);check(ex,'Example placement not found',404);
    return publicPage(method==='HEAD'?'':page('Sample referral','<span class="eyebrow">Sample referral</span><h1>'+html(ex.campaignName)+'</h1><p>'+html(ex.partnerName)+' · '+html(ex.label)+'</p><p class="ref-code">'+key+'</p><p>This example shows what a customer sees after following a link or scanning a QR.</p><a class="button" href="/sample/checkout/'+key+'">Try a sample booking</a> <a class="button ghost" href="/?page=campaigns">View placements</a>'));
  }
  const p=await placement(db,key);
  if(!active(p,now))return publicPage(method==='HEAD'?'':page('Book with Bio U','<h1>Book with Bio U</h1><p>This promotion is unavailable. You can still view current packages and book directly.</p><a class="button" href="'+html(cfg.store)+'">View Bio U packages</a>'));
  check(cfg.session.length>=32,'Promotion signing is awaiting configuration',503);
  const t=Math.floor(now/1000),token=t+'.'+await hmac(cfg.session,'intent:'+key+':'+ch+':'+t);
  return publicPage(method==='HEAD'?'':page(p.campaign_name,'<span class="eyebrow">'+html(p.partner_name)+'</span><h1>'+html(p.campaign_name)+'</h1><p>Use this referral code when booking with Bio U.</p><strong class="ref-code">'+key+'</strong><form id="visit" method="post" action="/go/'+ch+'/'+key+'" data-code="'+key+'" data-channel="'+ch+'"><input type="hidden" name="token" value="'+token+'"><button class="button" name="to" value="website">Use code on Bio U</button> '+(cfg.whatsapp?'<button class="button ghost" name="to" value="whatsapp">Use code on WhatsApp</button>':'')+'</form><p class="ref-note">Page views are counted without a visitor ID. You can <button class="text-link" id="allow" type="button">allow linked visit measurement</button>, <button class="text-link" id="opt" type="button">turn it off</button> or <a href="'+html(cfg.store)+'">book without this promotion</a>.</p><p role="status" id="notice"></p>','visit'));
 }
 const act=u.pathname.match(/^\/(go|visit|open)\/(link|qr)\/([a-z0-9-]+)$/i);
 if(!act)return null;
 check(method==='POST','Method not allowed',405);check(req.headers.get('origin')===u.origin,'Origin mismatch',403);
 const cfgSecret=cfg.session;check(cfgSecret.length>=32,'Promotion signing is awaiting configuration',503);
 const raw=await req.text();check(raw.length<=3500,'Request too large',413);
 const form=new URLSearchParams(raw),[stamp,sig]=(form.get('token')??'').split('.'),t=Number(stamp),key=code(act[3]),ch=act[2],op=act[1],to=form.get('to');
 check(Number.isSafeInteger(t)&&t<=now/1000+5&&now/1000-t<1800&&await verifyMac(cfgSecret,'intent:'+key+':'+ch+':'+stamp,sig),'Promotion page expired. Reopen the link.',403);
 const p=await placement(db,key),cookies=jar(req),headers=new Headers({'cache-control':'private,no-store','referrer-policy':'no-referrer'});
 if(op==='go')check(['website','whatsapp'].includes(to),'Unknown destination');
 if(!active(p,now))return op==='go'?Response.redirect(cfg.store,303):new Response(null,{status:204});
 const enabled=req.headers.get('dnt')!=='1'&&req.headers.get('sec-gpc')!=='1'&&cookies.bu_measure!=='off'&&!/bot\b|crawler|spider|facebookexternalhit|whatsapp\/|slackbot|telegrambot|discordbot/i.test(req.headers.get('user-agent')??'');
 if(op==='open'){
   if(enabled)await db.session.prepare('INSERT INTO opens VALUES(?,?,?,1) ON CONFLICT(code,channel,day_start) DO UPDATE SET views=views+1').bind(key,ch,Math.floor((now+19800000)/day)*day-19800000).run();
   return new Response(null,{status:204,headers});
 }
 let visitId=null;
 if(enabled&&cookies.bu_measure==='on'){
  const [v,s]=(cookies.bu_visitor??'').split('.'),visitor=v&&await verifyMac(cfgSecret,'visitor:'+v,s)?v:id();
  const pseudonym=await hmac(cfgSecret,'placement:'+key+':'+visitor);
  visitId=await db.atomic(async()=>{
   db.prepare("UPDATE visits SET visitor='' WHERE id IN (SELECT id FROM visits WHERE first<? AND visitor<>'' ORDER BY first LIMIT 120)").run(now-31*day);
   const current=await visit(db,key,ch,pseudonym,now);
   if(op==='go')db.prepare('INSERT OR IGNORE INTO actions VALUES(?,?,?)').run(current,to,now);
   return current;
  });
  headers.append('set-cookie','bu_visitor='+visitor+'.'+await hmac(cfgSecret,'visitor:'+visitor)+'; Path=/; HttpOnly; Max-Age=1800; SameSite=Lax; Secure');
 }
 if(op==='visit')return new Response(null,{status:204,headers});
 let dest;
 if(to==='whatsapp'){check(/^[1-9]\d{7,14}$/.test(cfg.whatsapp),'WhatsApp booking is awaiting configuration',503);dest=new URL('https://wa.me/'+cfg.whatsapp);dest.searchParams.set('text','Hi Bio U, I would like to book. BIOU REF '+key);}
 else{dest=new URL(cfg.store);if(!visitId)dest.searchParams.set('bu_ref',key);else for(const [k,v] of Object.entries({bu_visit:visitId,utm_source:p.platform,utm_medium:p.medium,utm_campaign:p.campaign,utm_content:key}))dest.searchParams.set(k,v);}
 headers.set('location',dest.href);return new Response(null,{status:303,headers});
}
