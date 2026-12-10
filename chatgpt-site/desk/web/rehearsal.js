const root=document.getElementById('rehearsal'),asset=root.dataset.code, choices=JSON.parse(root.dataset.options);
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n/100);
const key='bio-u-sample-checkout-v1:'+asset;
let state={step:'quote',code:asset,channel:new URL(location.href).searchParams.get('channel')==='whatsapp'?'whatsapp':'website',basket:'basic',refund:0};
try{const saved=JSON.parse(sessionStorage.getItem(key));if(saved&&['quote','booked','collected','completed','paid','refunded'].includes(saved.step)&&choices.some(r=>r.code===saved.code))state=saved;}catch{}
const baskets={basic:['Example basket A',150000,0],advanced:['Example basket B',220000,15000]};
const label={quote:'Review the sample booking',booked:'Sample booking created',collected:'Sample collected',completed:'Service completed',paid:'Payment confirmed',refunded:'Merchandise refund recorded'};
const buttons={booked:['collected','Record collection'],collected:['completed','Complete service'],completed:['paid','Confirm sample payment'],paid:['refunded','Record ₹200 merchandise refund']};
function save(){try{sessionStorage.setItem(key,JSON.stringify(state));}catch{}render();}
function render(){
 const b=baskets[state.basket]??baskets.basic,selected=choices.find(x=>x.code===state.code)??choices[0],total=b[1]+b[2];
 let content='<p class="eyebrow">Private browser rehearsal</p><h1>'+safe(label[state.step])+'</h1><p>Original placement <strong>'+safe(asset)+'</strong></p>';
 if(state.step==='quote'){
  content+='<form id="demo-form" class="form-grid"><label>Sample basket<select name="basket">'+Object.entries(baskets).map(([k,x])=>'<option value="'+k+'" '+(state.basket===k?'selected':'')+'>'+x[0]+' · '+money(x[1]+x[2])+'</option>').join('')+'</select></label><label>Checkout channel<select name="channel">'+[['website','Website'],['whatsapp','WhatsApp'],['staff','Counter / barcode']].map(([k,v])=>'<option value="'+k+'" '+(state.channel===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label><label class="wide">Code credited at checkout<select name="code">'+choices.map(r=>'<option '+(r.code===state.code?'selected':'')+' value="'+safe(r.code)+'">'+safe(r.code+' · '+r.partnerName)+'</option>').join('')+'</select></label><button class="button wide" type="submit">Create sample booking</button></form>';
 }else{
  content+='<dl class="fact-list"><dt>Credited partner</dt><dd>'+safe(selected.partnerName)+'</dd><dt>Credited code</dt><dd>'+safe(state.code)+'</dd><dt>Checkout</dt><dd>'+safe(state.channel)+'</dd><dt>Merchandise</dt><dd>'+money(b[1])+'</dd><dt>Collection</dt><dd>'+money(b[2])+'</dd><dt>Net receipt</dt><dd>'+money(['paid','refunded'].includes(state.step)?total-state.refund:0)+'</dd></dl>';
  if(buttons[state.step])content+='<button class="button" data-step="'+buttons[state.step][0]+'">'+buttons[state.step][1]+'</button> ';
  content+='<button class="ghost" data-reset>Start again</button>';
 }
 content+='<p class="ref-note">This rehearsal uses fictional prices and records steps in this browser tab. The shared example dashboard and operating ledger are separate.</p><a href="/?workspace=sample&amp;page=campaigns">Back to placements</a>';
 root.innerHTML=content;
}
root.addEventListener('submit',e=>{e.preventDefault();if(state.step!=='quote')return;const d=new FormData(e.target);state.basket=d.get('basket');state.channel=d.get('channel');state.code=d.get('code');state.step='booked';save();});
root.addEventListener('click',e=>{const el=e.target.closest('button');if(!el)return;if(el.hasAttribute('data-reset')){state={step:'quote',code:asset,channel:'website',basket:'basic',refund:0};save();return;}if(el.dataset.step&&buttons[state.step]?.[0]===el.dataset.step){state.step=el.dataset.step;if(state.step==='refunded')state.refund=20000;save();}});
render();
