import { partnerClient, whatsappReferral } from './client.mjs';

// Invoke after verifying the inbound messaging provider webhook in the existing bot.
export function aayugBridge(credentials) {
  const call=partnerClient({...credentials,scope:'aayug'});
  return {
    async readCode(message) {
      const code=whatsappReferral(message);
      if(!code) return null;
      const result=await call('resolve',{code});
      return result.valid?result.code:null;
    },
    // Use an opaque CRM enquiry ID, not a telephone number or the message text.
    confirmedEnquiry:(lead,code)=>call('lead',{lead,channel:'whatsapp',...(code?{code,entryMethod:'whatsapp_code'}:{})},'enquiry:'+lead)
  };
}
