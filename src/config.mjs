import { check, number } from './db.mjs';
import { emailAddress } from './program.mjs';
export function configuration(env) {
  const required=name=>{const v=env[name]?.trim();check(v,'Missing '+name);return v;};
  const secret=name=>{const s=required(name);check(s.length>=32,'Provide at least 32 random characters for '+name);return s;};
  const https=(name,originOnly=false)=>{
    const u=new URL(required(name));
    check(u.protocol==='https:' && !u.username && !u.password && !u.hash && (!originOnly || u.href===u.origin+'/'),'Invalid HTTPS URL for '+name);
    return originOnly?u.origin:u.href;
  };
  const emails=name=>required(name).split(',').map(x=>emailAddress(x.trim()));
  const ops=emails('OPS_EMAILS'), finance=emails('FINANCE_EMAILS');
  check(finance.some(e=>!ops.includes(e)),'Configure an independent finance verifier');
  const secretKey=secret('BOOKING_SECRET'), botSecret=secret('AAYUG_SECRET'), sessionSecret=secret('SESSION_SECRET');
  check(new Set([secretKey,botSecret,sessionSecret]).size===3,'Use distinct integration and session keys');
  const whatsapp=required('WHATSAPP_NUMBER');
  check(/^[1-9]\d{7,14}$/.test(whatsapp),'WhatsApp number requires international digits');
  const cfg={origin:https('PUBLIC_ORIGIN',true),storefront:https('STOREFRONT_URL'),issuer:https('CF_ACCESS_ISSUER',true),
    audience:required('CF_ACCESS_AUD'),ops,finance,secret:secretKey,botSecret,sessionSecret,whatsapp,
    holdDays:number(Number(env.HOLD_DAYS??7),365),minimum:number(Number(env.MIN_PAYOUT_PAISE??50000),100000000,1),
    cadenceDays:number(Number(env.PAYOUT_INTERVAL_DAYS??15),365),performance:env.ENABLE_PERFORMANCE==='true'};
  check(cfg.origin!==new URL(cfg.storefront).origin,'Use a dedicated partner origin');
  return cfg;
}
