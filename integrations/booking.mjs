import { customerKey, partnerClient } from './client.mjs';

// Call from the authenticated checkout backend after loading the catalogue and order history.
// All amounts are integer paise. Keep this immutable intent with the storefront order.
export async function checkoutIntent({customerSecret,customerId,priorCompleted,catalog,cart,channel='website',code,entryMethod}) {
  return {
    person:await customerKey(customerSecret,customerId),priorCompleted,sku:catalog.sku,catalogVersion:catalog.version,
    amount:catalog.packagePaise,collection:catalog.collectionPaise,incentiveBudget:catalog.maxAcquisitionSpendPaise??0,channel,
    ...(code?{code:code.trim().toUpperCase(),entryMethod:entryMethod??'manual'}:{}),
    ...(cart?.first?{firstVisit:cart.first.id}:{}),...(cart?.last?{lastVisit:cart.last.id}:{})
  };
}
export function checkoutBridge(credentials) {
  const call=partnerClient({...credentials,scope:'booking'});
  return {
    quote:intent=>call('quote',intent),
    recordCheckin:(reference,code,setting,method)=>call('checkin',{reference,code,setting,method},'checkin:'+reference),
    reserve:(order,intent,accepted)=>call('book',{...intent,order,expectedTotal:accepted.total,
      expectedDiscount:accepted.discount,expectedCode:accepted.code},'book:'+order),
    release:order=>call('release_reservation',{order},'release:'+order),
    event:(order,kind,sourceReference,amounts={})=>call('order_event',{order,kind,reference:sourceReference,...amounts},kind+':'+sourceReference)
  };
}
