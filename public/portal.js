document.addEventListener('submit', async event=>{
  const form=event.target;
  if(!form.dataset.op) return;
  event.preventDefault();
  const button=form.querySelector('button'), status=form.querySelector('[role=status]'), data={};
  for(const input of form.elements) {
    if(!input.name || input.value==='') continue;
    const value=input.value;
    if(input.dataset.type==='ist') data[input.name]=Date.parse(value+'T00:00:00+05:30');
    else if(input.dataset.type==='money') data[input.name]=Math.round(Number(value)*100);
    else if(input.dataset.type==='integer') data[input.name]=Number(value);
    else if(['repeats','bankMatched'].includes(input.name)) data[input.name]=value==='true';
    else data[input.name]=value;
  }
  button.disabled=true;
  try {
    const res=await fetch('/api/action',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:form.dataset.op,data})});
    const payload=await res.json();
    if(!res.ok) throw new Error(payload.error);
    location.reload();
  } catch (e) {status.textContent=e.message;button.disabled=false;}
});
