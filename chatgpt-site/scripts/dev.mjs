import http from 'node:http';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
fs.mkdirSync('.preview',{recursive:true});
const sql=new DatabaseSync('.preview/test.sqlite');
if(!sql.prepare("select 1 from sqlite_master where type='table' and name='partner_workspace'").get())sql.exec(fs.readFileSync('drizzle/0000_partner_sandbox.sql','utf8'));
const DB={prepare:q=>({bind:(...args)=>({first:()=>sql.prepare(q).get(...args),run:()=>({meta:sql.prepare(q).run(...args)})})})};
let last=0,server,assetMap;
async function reload(){
 const files=['web','src'].flatMap(d=>fs.readdirSync(d).map(f=>d+'/'+f));
 const modified=Math.max(...files.map(f=>fs.statSync(f).mtimeMs));if(modified===last)return;
 execFileSync(process.execPath,['scripts/build.mjs']);
 const moduleUrl=pathToFileURL(path.resolve('dist/server/index.js')).href;
 server=(await import(moduleUrl+'?rev='+modified)).default;last=modified;
}
const args=process.argv.slice(2),arg=(k,d)=>args.includes(k)?args[args.indexOf(k)+1]:d;
const port=Number(arg('--port',process.env.PORT||5173));
http.createServer(async(req,res)=>{
 try{
  await reload();const body=[];for await(const chunk of req)body.push(chunk);
  const host=req.headers.host;const origin=req.headers.origin;
  const localHeaders=new Headers(req.headers);localHeaders.set('oai-authenticated-user-id','local-demo-owner');
  const base=origin&&new URL(origin).host===host?origin:'http://'+host;
  const input=new Request(new URL(req.url,base),{method:req.method,headers:localHeaders,body:body.length?Buffer.concat(body):undefined});
  const out=await server.fetch(input,{DB});res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));
 }catch(e){console.error(e.message);res.writeHead(500);res.end('Preview could not load.')}
}).listen(port,arg('--host','127.0.0.1'),()=>console.log('Local: http://127.0.0.1:'+port));

