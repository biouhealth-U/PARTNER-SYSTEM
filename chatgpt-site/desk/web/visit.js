const form=document.getElementById('visit'), opt=document.getElementById('opt');
const disabled=()=>navigator.globalPrivacyControl===true || navigator.doNotTrack==='1' || document.cookie.split('; ').includes('bu_measure=off');
async function measure(kind) {
  if(disabled()) return;
  await fetch('/'+kind+'/'+form.dataset.channel+'/'+form.dataset.code,{
    method:'POST',body:new URLSearchParams({token:form.elements.token.value}),credentials:'same-origin',keepalive:true
  }).catch(()=>{});
}
function viewed() {
  if(document.visibilityState!=='visible') return;
  document.removeEventListener('visibilitychange',viewed);
  measure('open');
  if(document.cookie.split('; ').includes('bu_measure=on')) measure('visit');
}
document.getElementById('allow').addEventListener('click',()=>{
  if(navigator.globalPrivacyControl===true || navigator.doNotTrack==='1') {
    document.getElementById('notice').textContent='Your browser privacy preference is active.';return;
  }
  document.cookie='bu_measure=on; Path=/; Max-Age=2592000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');
  measure('visit');document.getElementById('notice').textContent='Visit measurement is on in this browser.';
});
opt.addEventListener('click',()=>{
  document.cookie='bu_measure=off; Path=/; Max-Age=2592000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');
  document.getElementById('notice').textContent='Visit measurement is off in this browser.';
});
viewed();
if(document.visibilityState!=='visible') document.addEventListener('visibilitychange',viewed);
