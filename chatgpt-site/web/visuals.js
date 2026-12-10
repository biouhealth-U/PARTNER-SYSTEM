import {qrMatrix} from './qr.js';
const money=n=>'₹'+n.toLocaleString('en-IN');
export function qr(text,ink='#0f2742'){
 const rows=qrMatrix(text), n=rows.length+8;
 const modules=rows.flatMap((row,i)=>row.map((yes,j)=>yes?'M'+(j+4)+' '+(i+4)+'h1v1h-1Z':'')).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Referral QR code" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="white"/><path fill="${ink}" d="${modules}"/></svg>`;
}
export function waves(){
 const lines=Array.from({length:48},(_,i)=>`<path d="M ${-56+i*.8} ${270+i*2.1} C 110 ${380-i*5.5}, ${257-i*1.5} ${-72+i*7.5}, 470 ${23+i*3.9}" stroke="url(#silk)" opacity="${.24+.5*Math.pow(Math.sin(i/12),2)}"/>`).join('');
 const stitch=Array.from({length:24},(_,i)=>`<path d="M-40 ${309+i*2.7} C 164 ${265-i*3}, 218 ${326-i*6}, 456 ${60+i*6}" stroke="url(#silver)" opacity=".3"/>`).join('');
 return `<svg aria-hidden="true" class="waves" width="100%" height="100%" viewBox="0 0 400 320" fill="none" preserveAspectRatio="none"><defs><linearGradient id="silk" x1="0" x2="1" y1=".6" y2=".2"><stop stop-color="#5ec4ad" stop-opacity="0"/><stop offset=".47" stop-color="#4daaa7" stop-opacity=".53"/><stop offset="1" stop-color="#83ead3" stop-opacity=".81"/></linearGradient><linearGradient id="silver"><stop stop-color="#d9fff8" stop-opacity=".1"/><stop offset="1" stop-color="#adffea" stop-opacity=".75"/></linearGradient></defs><g stroke-width=".77">${lines}${stitch}</g></svg>`;
}
function curve(pts){
 let d='M'+pts[0].join(' ');
 for(let i=1;i<pts.length;i++){
  const [x,y]=pts[i-1],[u,v]=pts[i],step=(u-x)/3;
  const slope=j=>{const a=pts[j-1]?.[1],b=pts[j][1],c=pts[j+1]?.[1];if(a==null)return(c-b);if(c==null)return(b-a);return(b-a)*(c-b)>0?(c-a)/2:0};
  d+=' C'+(x+step)+' '+(y+slope(i-1)/3)+' '+(u-step)+' '+(v-slope(i)/3)+' '+u+' '+v;
 }return d;
}
export function spark(data,key){
 const lo=Math.min(...data),hi=Math.max(...data);
 const d=curve(data.map((n,i)=>[i*100/(data.length-1),hi===lo?23:31-(n-lo)/(hi-lo)*25]));
 return `<svg class="spark" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="s${key}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path d="${d} L100 38H0Z" fill="url(#s${key})"/><path vector-effect="non-scaling-stroke" d="${d}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`;
}
export function chart(a,b,labels,format,currency){
 const top=Math.max(4,...a,...b);const pow=Math.pow(10,Math.floor(Math.log10(top/4)));const tick=[1,1.5,2,2.5,3,4,5,6,7,8,9,10].map(x=>Math.ceil(x*pow)).find(x=>x*4>=top)||Math.ceil(top/4);
 const max=tick*4,w=700,h=190;
 const points=arr=>arr.map((v,i)=>[w*i/(arr.length-1),h*(1-v/max)]);
 const now=curve(points(a)),prev=curve(points(b)),last=points(a).at(-1);
 const ylab=Array.from({length:5},(_,i)=>`<div class="gridline" style="top:${i*25}%"><span>${currency?money((4-i)*tick):(4-i)*tick}</span></div>`).join('');
 const ticks=Array.from({length:Math.min(labels.length,6)},(_,i)=>Math.round(i*(labels.length-1)/Math.min(5,labels.length-1)));
 const dates=ticks.map((n,i)=>`<span class="xlabel x${i}" style="left:${100*n/(labels.length-1)}%">${labels[n].split('–').at(-1)}</span>`).join('');
 return `<div class="plot-container"><div class="plot">${ylab}${dates}<svg aria-hidden="true" viewBox="0 0 700 190" preserveAspectRatio="none">
 <defs><linearGradient id="under" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#35b29e" stop-opacity=".27"/><stop offset=".78" stop-color="#8edaca" stop-opacity=".09"/><stop offset="1" stop-color="#91d4c2" stop-opacity=".025"/></linearGradient></defs>
 <path d="${now}L700 190H0Z" fill="url(#under)"/>
 <path d="${prev}" vector-effect="non-scaling-stroke" fill="none" stroke="#aab9cb" stroke-width="1.9" stroke-linecap="round" stroke-dasharray="5 5"/>
 <path d="${now}" vector-effect="non-scaling-stroke" fill="none" stroke="#158575" stroke-width="2.8" stroke-linecap="round"/></svg>
 <i class="end-point" style="top:${last[1]/h*100}%"></i>
 <div class="crosshair" hidden><i></i></div><div class="hint" hidden></div>
 <div class="slices" role="group" aria-label="Compare time periods">${a.map((v,i)=>`<button type="button" class="slice" data-i="${i}" data-y="${100*(1-v/max)}" style="left:${Math.max(0,(i-.5)*100/(a.length-1))}%;width:${(i===0||i===a.length-1?.5:1)*100/(a.length-1)}%" aria-label="${labels[i]}: ${format(v)}; previous period ${format(b[i])}" data-label="${labels[i]}" data-current="${format(v)}" data-before="${format(b[i])}"></button>`).join('')}</div>
 </div></div>`;
}
export function showPoint(el){
 const box=el.closest('.plot'),hint=box.querySelector('.hint'),line=box.querySelector('.crosshair'),x=Number(el.dataset.i)*100/(box.querySelectorAll('.slice').length-1);
 line.hidden=hint.hidden=false;line.style.left=x+'%';line.firstElementChild.style.top=el.dataset.y+'%';
 hint.innerHTML='<strong>'+el.dataset.label+'</strong><div>Selected <b>'+el.dataset.current+'</b></div><div>Previous <b>'+el.dataset.before+'</b></div>';
 hint.style.left=Math.max(0,Math.min(box.clientWidth-hint.offsetWidth,(box.clientWidth*x/100)+(x>52?-hint.offsetWidth-12:12)))+'px';
 hint.style.top=Math.max(0,Math.min(box.clientHeight-hint.offsetHeight,box.clientHeight*Number(el.dataset.y)/100-45))+'px';
}
export function save(name,content,type){
 const href=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),1500);
}
export function exportCsv(filename,rows){
 const quote=v=>{let s=String(v??'');if(typeof v==='string'&&/^[\s]*[+=@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 save(filename,'\ufeff'+rows.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}

