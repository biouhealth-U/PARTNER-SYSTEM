import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {localBinding} from './d1-local.mjs';
fs.mkdirSync('.preview',{recursive:true});
const env={DB:localBinding('.preview/desk-local.sqlite'),DESK_OWNER_EMAIL:'owner@example.invalid',DESK_SESSION_SECRET:randomBytes(32).toString('hex'),DESK_STOREFRONT:'https://example.invalid/packages',DESK_WHATSAPP:'10000000000'};
execFileSync(process.execPath,['scripts/build.mjs']);const worker=(await import(pathToFileURL(path.resolve('dist/server/index.js')).href)).default;
const args=process.argv.slice(2),option=(k,def)=>args.includes(k)?args[args.indexOf(k)+1]:def;
http.createServer(async(req,res)=>{
 try{
  const body=[];for await(const v of req)body.push(v);
  const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id','sample-owner');headers.set('oai-authenticated-user-email','owner@example.invalid');
  const origin=req.headers.origin||'http://'+req.headers.host;
  const r=await worker.fetch(new Request(new URL(req.url,origin),{method:req.method,headers,body:body.length?Buffer.concat(body):undefined}),env);
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch(e){console.error(e.name);res.writeHead(500);res.end('Local preview unavailable.');}
}).listen(Number(option('--port',process.env.PORT??5173)),option('--host','127.0.0.1'));
