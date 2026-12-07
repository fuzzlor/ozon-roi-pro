/* Shared calendar axes and day inspection for every dated PRO chart. */
const Timeline=(()=>{
 const ns='http://www.w3.org/2000/svg';
 const date=d=>d===0?'До старта':Finance.dateLabel(a,d).split('-').reverse().join('.');
 function axis(lo,hi,x,top,bottom){
  const count=hi-lo+1,step=count<=30?1:count<=90?4:count<=180?7:14;
  let out='';
  for(let d=lo;d<=hi;d++){
   const px=x(d),major=(d-lo)%step===0||d===hi;
   out+='<line x1="'+px+'" x2="'+px+'" y1="'+top+'" y2="'+bottom+'" stroke="#dfe6ef" opacity="'+(major?1:.35)+'"/>';
   if(major){const text=d===0?'Старт':date(d).slice(0,5),row=Math.floor((d-lo)/step)%2;
    // Avoid an overlapping last label when it is very close to the previous one.
    if(d===hi&&count>30&&(d-lo)%step!==0&&(d-lo)%step<step/2)continue;
    out+='<text class="timeline-tick" x="'+px+'" y="'+(bottom+12+row*13)+'" text-anchor="middle">'+text+'</text>';
   }
  }
  return out;
 }
 function setup(svg,lo,hi,left,right,top,bottom,center=true){
  Object.assign(svg.dataset,{timeline:'1',lo,hi,left,right,top,bottom,center:center?'1':'0'});
  svg.setAttribute('tabindex','0');
  svg.setAttribute('aria-description','Наведи мышь или используй стрелки влево и вправо для просмотра точной даты.');
 }
 function dayX(svg,d){const {lo,hi,left,right,center}=svg.dataset;return +left+(d-+lo+(center==='1'?.5:0))/Math.max(1,+hi-+lo+(center==='1'?1:0))*(+right-+left);}
 function dayAt(svg,x){const {lo,hi,left,right,center}=svg.dataset;const p=(x-+left)/(+right-+left);return Math.max(+lo,Math.min(+hi,+lo+(center==='1'?Math.floor(p*(+hi-+lo+1)):Math.round(p*(+hi-+lo)))));}
 function info(svg,d){
  const r=current?.rows[d-1],id=svg.id||svg.parentElement.id;
  if(svg.dataset.series){const series=JSON.parse(svg.dataset.series);return series.map(s=>s.name+': '+num(s.values[d],2)+(svg.dataset.unit||'')).join(' · ');}
  if(id==='pCurve'&&svg.dataset.weeks){const w=JSON.parse(svg.dataset.weeks).find(w=>d>=w.lo&&d<=w.hi);if(w)return 'Черновик на '+date(w.lo)+' — '+date(w.hi)+': '+num(w.qty)+' шт.';}
  if(['pGantt','pVolume'].includes(id)){
   const paid=orders.filter(o=>o.order===d),arrived=orders.filter(o=>o.arrival===d);
   return 'Оплата: '+num(paid.reduce((s,o)=>s+o.qty,0))+' шт. · Приёмка по плану: '+num(arrived.reduce((s,o)=>s+o.qty,0))+' шт.';
  }
  if(!r)return 'За пределами финансового прогноза';
  if(id==='dGraph')return 'Заказы: '+num(r.demand)+' шт. · Продано: '+num(r.sold)+' шт. · Не хватило: '+num(r.lost)+' шт.';
  if(id==='dCoverage'||id==='dStock'){const c=Finance.coverage(a,d,r.stock);return 'Остаток: '+num(r.stock)+' шт. · Хватит '+(c.bounded?'как минимум ':'')+num(c.days,1)+' дн. · Приёмка: '+num(r.arrived)+' шт.';}
  return 'Остаток: '+num(r.stock)+' шт. · Выплаты: '+rub(r.receipt)+' · Деньги: '+rub(r.cash);
 }
 function inspect(svg,d){
  if(!svg?.dataset.timeline)return;
  d=Math.max(+svg.dataset.lo,Math.min(+svg.dataset.hi,d));if(+svg.dataset.selected===d&&svg.querySelector('[data-date-cursor]'))return;svg.dataset.selected=d;
  svg.querySelector('[data-date-cursor]')?.remove();
  const g=document.createElementNS(ns,'g');g.setAttribute('data-date-cursor','1');g.setAttribute('pointer-events','none');
  const x=dayX(svg,d),top=+svg.dataset.top,bottom=+svg.dataset.bottom;
  function el(tag,attrs){let e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);g.append(e);return e;}
  el('line',{x1:x,x2:x,y1:top,y2:bottom,stroke:'#174c95','stroke-width':1.5,'stroke-dasharray':'4 3'});
  const bx=Math.max(+svg.dataset.left,Math.min(+svg.dataset.right-108,x-54));
  el('rect',{x:bx,y:top,width:108,height:20,rx:4,fill:'#174c95'});
  el('text',{x:bx+54,y:top+14,'text-anchor':'middle',class:'timeline-hover-date',fill:'#fff'}).textContent=date(d);
  svg.append(g);
  const anchor=svg.closest('.p-plot')||svg;
  let out=anchor.nextElementSibling;if(!out?.classList.contains('timeline-detail')){out=document.createElement('div');out.className='timeline-detail';anchor.after(out);}
  out.textContent=date(d)+(d?' · День '+d:'')+' — '+info(svg,d);
 }
 function eventDay(e,svg){const matrix=svg.getScreenCTM();if(!matrix)return null;let pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;return dayAt(svg,pt.matrixTransform(matrix.inverse()).x);}
 function handle(e){const svg=e.target.closest?.('svg[data-timeline]');if(!svg)return;if(e.type==='pointermove'&&e.buttons)return;const d=eventDay(e,svg);if(d==null)return;inspect(svg,d);if(['dCoverage','dStock'].includes(svg.id)&&typeof window.selectStockDay==='function')window.selectStockDay(d);}
 document.addEventListener('pointermove',handle);document.addEventListener('click',handle);
 document.addEventListener('keydown',e=>{const svg=e.target;if(!svg.matches?.('svg[data-timeline]')||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const d=Math.max(+svg.dataset.lo,Math.min(+svg.dataset.hi,(+svg.dataset.selected||+svg.dataset.lo)+(e.key==='ArrowRight'?1:-1)));inspect(svg,d);if(['dCoverage','dStock'].includes(svg.id))window.selectStockDay?.(d);});
 return {axis,setup,inspect,date};
})();
