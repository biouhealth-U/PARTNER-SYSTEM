import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { accessVerifier, mac, roles, same, verifyIntegration } from './auth.mjs';
import { barcodeSvg, qrSvg } from './artwork.mjs';
import { check, code, day, field, transaction } from './db.mjs';
import { active, placement, visit } from './program.mjs';
import { csv, dashboard, statementLines } from './report.mjs';
import { integration, staffAction } from './service.mjs';
import { landing, portal } from './views.mjs';

const staticFiles=new Map(['style.css','brand.svg','visit.js','portal.js'].map(name=>[name,readFileSync(new URL('../public/'+name,import.meta.url))]));
const types={css:'text/css',svg:'image/svg+xml',js:'text/javascript'};
const preview=/bot\b|crawler|spider|facebookexternalhit|whatsapp\/|slackbot|discordbot|telegrambot|headlesschrome/i;
function write(res,status,type,body,headers={}) {
  res.writeHead(status,{'content-type':type,'cache-control':'no-store',...headers});res.end(body);
}
const json=(res,x)=>write(res,200,'application/json',JSON.stringify(x));
const redirect=(res,to,headers={})=>write(res,303,'text/plain','Continue',{'location':to,...headers});
async function readBody(req) {
  const chunks=[];let size=0;
  for await(const part of req) {size+=part.length;check(size<=32768,'Request body too large',413);chunks.push(part);}
  return Buffer.concat(chunks).toString('utf8');
}
function parse(raw) {
  try {const data=JSON.parse(raw);if(data && typeof data==='object' && !Array.isArray(data)) return data;} catch {}
  check(false,'Invalid JSON object',400);
}
function cookies(req) {return Object.fromEntries((req.headers.cookie??'').split(';').map(x=>x.trim().split('=')));}
function rangeOf(url) {
  const from=url.searchParams.get('from')??'',to=url.searchParams.get('to')??'';
  const parseDate=x=>{check(/^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x+'T00:00:00Z')) && new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x,'Invalid date');return Date.parse(x+'T00:00:00+05:30');};
  const start=from?parseDate(from):0, end=to?parseDate(to)+day:8640000000000000;
  check(start<end,'End precedes start');
  return {start,end,range:{from,to}};
}
export function createHandler(db,cfg,{clock=Date.now,identity=accessVerifier(cfg.issuer,cfg.audience)}={}) {
  const cookieSuffix='; Path=/; SameSite=Lax'+(cfg.origin.startsWith('https:')?'; Secure':'');
  function intent(asset,ch,t) {return String(t)+'.'+mac(cfg.sessionSecret,'intent:'+asset+':'+ch+':'+t);}
  return async(req,res)=>{
    res.setHeader('x-content-type-options','nosniff');res.setHeader('referrer-policy','no-referrer');
    res.setHeader('content-security-policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self' "+new URL(cfg.storefront).origin+" https://wa.me; frame-ancestors 'none'; base-uri 'none'");
    try {
      const url=new URL(req.url,cfg.origin), path=url.pathname, method=req.method, now=clock();
      if(method==='GET' && path==='/healthz') {db.prepare('SELECT 1').get();return json(res,{status:'ok'});}
      if(method==='GET' && path==='/') return redirect(res,'/portal');
      if(method==='GET' && path.startsWith('/static/')) {
        const file=path.slice(8);check(staticFiles.has(file),'Not found',404);
        return write(res,200,types[file.split('.').pop()],staticFiles.get(file),{'cache-control':'public, max-age=300'});
      }
      const art=path.match(/^\/art\/([a-zA-Z0-9-]+)\/(qr|barcode)\.svg$/);
      if(method==='GET' && art) {
        const key=code(art[1]);check(placement(db,key),'Unknown asset',404);
        return write(res,200,'image/svg+xml',art[2]==='qr'?qrSvg(cfg.origin+'/q/'+key):barcodeSvg(key),{'cache-control':'public, max-age=3600'});
      }
      const route=path.match(/^\/(r|q)\/([a-zA-Z0-9-]+)\/?$/);
      if(route && ['GET','HEAD'].includes(method)) {
        const asset=code(route[2]), p=placement(db,asset),ch=route[1]==='q'?'qr':'link';
        return write(res,200,'text/html; charset=utf-8',method==='HEAD'?'':landing(active(p,now)?p:null,intent(asset,ch,Math.floor(now/1000)),ch,cfg));
      }
      const act=path.match(/^\/(go|visit|open)\/(link|qr)\/([a-zA-Z0-9-]+)$/);
      if(method==='POST' && act) {
        check(req.headers.origin===cfg.origin,'Origin mismatch',403);
        const form=new URLSearchParams(await readBody(req));
        const asset=code(act[3]),ch=act[2],op=act[1], to=form.get('to');
        const token=form.get('token')??'', stamp=Number(token.split('.')[0]);
        check(Number.isSafeInteger(stamp) && stamp<=now/1000+5 && now/1000-stamp<=1800 && same(token,intent(asset,ch,stamp)),'Promotion page expired. Reopen the referral link',403);
        const p=placement(db,asset), jar=cookies(req), enabled=!preview.test(req.headers['user-agent']??'') && req.headers.dnt!=='1' && req.headers['sec-gpc']!=='1' && jar.bu_measure!=='off';
        if(op==='go') check(['website','whatsapp'].includes(to),'Unknown destination');
        if(!active(p,now)) return op==='go'?redirect(res,cfg.storefront):write(res,204,'text/plain','');
        if(op==='open') {
          if(enabled) {
            const start=Math.floor((now+19800000)/day)*day-19800000;
            db.prepare('INSERT INTO opens VALUES(?,?,?,1) ON CONFLICT(code,channel,day_start) DO UPDATE SET views=views+1').run(asset,ch,start);
          }
          return write(res,204,'text/plain','');
        }
        let visitId=null;
        if(enabled && jar.bu_measure==='on') {
          const [value,signature]=(jar.bu_visitor??'').split('.');
          const person=value && same(signature,mac(cfg.sessionSecret,'visitor:'+value))?value:randomUUID();
          visitId=transaction(db,()=>{
            const key=visit(db,asset,ch,mac(cfg.sessionSecret,'placement:'+asset+':'+person),now);
            if(op==='go') db.prepare('INSERT OR IGNORE INTO actions VALUES(?,?,?)').run(key,to,now);
            return key;
          });
          res.setHeader('set-cookie',['bu_visitor='+person+'.'+mac(cfg.sessionSecret,'visitor:'+person)+'; HttpOnly; Max-Age=1800'+cookieSuffix,'bu_measure=on; Max-Age=2592000'+cookieSuffix]);
        }
        if(op==='visit') return write(res,204,'text/plain','');
        if(to==='whatsapp') {
          const wa=new URL('https://wa.me/'+cfg.whatsapp);
          wa.searchParams.set('text','Hi Bio U, I would like to book. BIOU REF '+asset);
          return redirect(res,wa.href);
        }
        const store=new URL(cfg.storefront);
        if(!visitId) store.searchParams.set('bu_ref',asset);
        if(visitId) for(const [name,value] of Object.entries({bu_visit:visitId,utm_source:p.platform,utm_medium:p.medium,utm_campaign:p.campaign,utm_content:asset})) store.searchParams.set(name,value);
        return redirect(res,store.href);
      }
      const api=path.match(/^\/api\/integration\/(booking|aayug)$/);
      if(api && method==='POST') {
        check(req.headers['content-type']?.split(';')[0]==='application/json','JSON required',415);
        const raw=await readBody(req);
        verifyIntegration(req,raw,api[1]==='booking'?cfg.secret:cfg.botSecret,now);
        return json(res,integration(db,parse(raw),api[1],now,cfg));
      }
      check(['/portal','/api/dashboard','/api/export','/api/statement','/api/action'].includes(path),'Not found',404);
      const email=await identity(req.headers['cf-access-jwt-assertion'],now);
      const role=roles(db,email,cfg);
      if(method==='POST' && path==='/api/action') {
        check(req.headers.origin===cfg.origin && req.headers['content-type']?.split(';')[0]==='application/json','Same-origin JSON required',403);
        return json(res,staffAction(db,parse(await readBody(req)),role,now,cfg));
      }
      check(method==='GET' && path!=='/api/action','Method not allowed',405);
      const {start,end,range}=rangeOf(url), state=dashboard(db,role,start,end);
      if(path==='/api/export' || path==='/api/statement') {
        check(state.role!=='applicant','Partner membership required',403);
        const lines=path==='/api/export'?state.rows:statementLines(db,role.ops||role.finance?'':role.partner,field(url.searchParams.get('batch')??'',100,true));
        return write(res,200,'text/csv; charset=utf-8','\ufeff'+csv(lines),{'content-disposition':'attachment; filename="biou-partner-report.csv"'});
      }
      if(path==='/api/dashboard') return json(res,state);
      return write(res,200,'text/html; charset=utf-8',portal(state,cfg,range));
    } catch(e) {
      if(!e.status) console.error('Partner service request error',e.name,e.code??'internal');
      write(res,e.status??500,'application/json',JSON.stringify({error:e.status?e.message:'Internal service error'}));
    }
  };
}
