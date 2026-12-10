import { openDatabase, day } from '../src/db.mjs';
import { integration, staffAction } from '../src/service.mjs';
import { randomUUID } from 'node:crypto';
export function fixture(t,options={}) {
  const db=openDatabase(':memory:');t.after(()=>db.close());
  const base=Date.UTC(2026,0,1,12);
  const x={now:base,db,cfg:{performance:false,holdDays:7,cadenceDays:15,minimum:50000,ops:['ops@example.invalid'],
    finance:['finance@example.invalid'],origin:'https://partners.example.invalid',storefront:'https://store.example.invalid/packages',
    whatsapp:'10000000000',issuer:'https://example.invalid',audience:'test',secret:'booking-test-only',botSecret:'bot-test-only',sessionSecret:'session-test-only',...options}};
  const ops={email:x.cfg.ops[0],ops:true},finance={email:x.cfg.finance[0],finance:true};
  x.ops=(op,data,actor=ops)=>staffAction(db,{op,data},actor,x.now,x.cfg);
  x.verify=(data,actor=finance)=>x.ops('verify_batch',data,actor);
  x.api=(op,data,eventId=randomUUID(),scope='booking')=>integration(db,{op,data,eventId},scope,x.now,x.cfg);
  x.partner=(name,kind='creator')=>x.ops('partner',{name,kind,email:name+'@example.invalid'}).partner;
  x.campaign=(partner,name,terms={})=>x.ops('campaign',{partner,name,model:'tracking',start:base-day,end:base+360*day,...terms}).campaign;
  x.asset=(campaign,code,extra={})=>x.ops('placement',{campaign,code,label:code,platform:'instagram',format:'reel',medium:'social',...extra}).code;
  x.intent=(extra={})=>({person:'a'.repeat(64),priorCompleted:false,incentiveBudget:50000,amount:100000,collection:20000,sku:'BASKET',catalogVersion:'V1',channel:'website',...extra});
  x.book=(key,d)=>{const q=x.api('quote',d);return x.api('book',{...d,order:key,expectedTotal:q.total,expectedDiscount:q.discount,expectedCode:q.code});};
  x.event=(order,kind,amounts={},reference=randomUUID())=>x.api('order_event',{order,kind,reference,...amounts});
  x.complete=(order,total)=>{x.event(order,'payment',{amount:total});x.event(order,'collection');x.event(order,'complete');};
  return x;
}
