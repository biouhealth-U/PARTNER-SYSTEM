import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { openDatabase, day } from '../src/db.mjs';
import { staffAction } from '../src/service.mjs';
import { createHandler } from '../src/http.mjs';
const directory='.local';mkdirSync(directory,{recursive:true});
const db=openDatabase(directory+'/demo.sqlite'), port=Number(process.env.DEMO_PORT??4300);
const account=process.env.DEMO_ROLE??'ops', roles={ops:'operations@example.invalid',finance:'finance@example.invalid',partner:'creator@example.invalid',applicant:'applicant@example.invalid'};
if(!roles[account]) throw new Error('DEMO_ROLE must be ops, finance, partner or applicant');
const random=()=>randomBytes(32).toString('hex');
const cfg={origin:'http://127.0.0.1:'+port,storefront:'https://example.invalid/book',whatsapp:'10000000000',issuer:'',audience:'',ops:[roles.ops],
  finance:[roles.finance],secret:random(),botSecret:random(),sessionSecret:random(),holdDays:7,minimum:50000,cadenceDays:15,performance:false};
if(!db.prepare('SELECT 1 FROM partners LIMIT 1').get()) {
  const staff={email:roles.ops,ops:true},now=Date.now(), run=(op,data)=>staffAction(db,{op,data},staff,now,cfg);
  const {partner}=run('partner',{email:roles.partner,name:'Demo Creator',kind:'creator',area:'Nagpur'});
  const {campaign}=run('campaign',{partner,name:'Example community launch',model:'fixed',fixed:100000,evidence:'DEMO-AGREEMENT',start:now-day,end:now+90*day});
  run('placement',{campaign,code:'DEMOREEL',label:'Creator Reel',platform:'instagram',format:'reel',handle:'@example',medium:'social'});
}
const server=createServer(createHandler(db,cfg,{identity:async()=>roles[account]}));
server.listen(port,'127.0.0.1',()=>console.log('Local-only fictional demo ('+account+') at '+cfg.origin+'/portal'));
