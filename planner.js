/* Visual editor for the existing orders[] and daily Finance simulation. */
(function(){
'use strict';
const S=ProSettings, key='ozon-pro-planner-v03', clone=x=>JSON.parse(JSON.stringify(x)), clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), sum=x=>x.reduce((s,v)=>s+v,0), same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const saved=S.get(key)||{};let baseline=Array.isArray(saved.baseline)?saved.baseline:null, variants=Array.isArray(saved.variants)?saved.variants:[], safety=clamp(Number(saved.safety)||0,0,90), start=1, span=30, undo=[], redo=[], last=clone(orders), drag=null, draft=null, cursor=1, active=null, weeklyRef=null;
if(!Number.isFinite(saved.safety))safety=3;
try{if(baseline)baseline=validState({a,orders:baseline}).orders;variants=variants.filter(v=>typeof v.name==='string'&&v.name.length<=60).map(v=>({name:v.name,orders:validState({a,orders:v.orders}).orders}));}catch{baseline=null;variants=[];}
const save=()=>S.put(key,{baseline,variants,safety}), notify=t=>{$('pStatus').textContent=t};
const W=1000,L=110,R=24,P=W-L-R, end=()=>drag?.kind==='curve'?drag.end:Math.min(start+span-1,maxDay()), maxDay=()=>Math.max(1,a.horizon,...orders.map(o=>o.arrival),...(baseline||[]).map(o=>o.arrival)), X=d=>L+(d-start+.5)/(end()-start+1)*P, dayAt=x=>clamp(Math.floor((x-L)/P*(end()-start+1))+start,start,end()), inRange=d=>d>=start&&d<=end(), esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), txt=(x,y,t,more='')=>'<text x="'+x+'" y="'+y+'" '+more+'>'+esc(t)+'</text>';
const line=(x,y,x2,y2,c='#dfe6ef',attr='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" '+attr+'/>';
const rect=(x,y,w,h,c,attr='')=>'<rect x="'+x+'" y="'+y+'" width="'+Math.max(0,w)+'" height="'+Math.max(0,h)+'" fill="'+c+'" '+attr+'/>';
function axis(top,bottom){return Timeline.axis(start,end(),X,top,bottom);}
function show(id,h,body){let el=$(id);el.setAttribute('viewBox','0 0 '+W+' '+h);el.innerHTML=body;Timeline.setup(el,start,end(),L,W-R,id==='pDaily'?10:12,h-(id==='pDaily'?31:id==='pGantt'?32:30));}
function history(prev){undo.push(clone(prev));if(undo.length>60)undo.shift();redo=[];}
function commit(next,msg){try{let v=validState({a,orders:next});orders=v.orders;orderForm();refresh();notify(msg||'Календарь обновлён.');}catch(e){notify('Не удалось изменить календарь: '+e.message);}}
function syncHistory(){if(!same(last,orders)){if(!drag)history(last);last=clone(orders);if(!drag)draft=null;}}
function applyHistory(from,to){if(!from.length)return;weeklyRef=null;to.push(clone(orders));orders=clone(from.pop());last=clone(orders);draft=null;orderForm();refresh();notify('Календарь восстановлен.');}
function updateRange(){if(!drag)start=clamp(start,1,Math.max(1,maxDay()-span+1));$('pStart').max=Math.max(1,maxDay()-span+1);$('pStart').value=start;$('pRangeLabel').textContent='Дни '+start+'–'+end()+' / '+maxDay();$('pPrev').disabled=start===1;$('pNext').disabled=end()===maxDay();}
function gantt(){const shown=orders.map((o,i)=>({...o,i})).filter(o=>o.order<=end()&&o.arrival>=start).sort((x,y)=>x.order-y.order||x.i-y.i);const bh=baseline?35:0,H=65+bh+Math.max(1,shown.length)*40;let svg=axis(12,H-32);if(baseline){svg+=txt(5,24,'Исходный план','class="p-label"');for(const o of baseline)if(inRange(o.arrival))svg+=line(X(o.arrival),9,X(o.arrival),30,'#8194ac','stroke-dasharray="3 2" stroke-width="2"');}
shown.forEach((o,j)=>{const y=25+bh+j*40,x=clamp(X(o.order),L,W-R),z=clamp(X(o.arrival),L,W-R),single=o.order===o.arrival,barX=single?x-15:x,barEnd=single?z+15:z,orderX=single?x-13:x,arrivalX=single?z+13:z,color=o.arrival>a.horizon?'#d6a34a':'#387bd8',title='Партия '+(o.i+1)+': оплата '+Timeline.date(o.order)+', приёмка '+Timeline.date(o.arrival)+', '+num(o.qty)+' шт.';svg+=txt(5,y-3,'Партия '+(o.i+1),'class="p-label" data-edit="'+o.i+'"')+txt(5,y+11,num(o.qty)+' шт.')+rect(barX,y-8,Math.max(4,barEnd-barX),16,color,'rx="4" data-kind="shift" data-index="'+o.i+'" tabindex="0" role="button" aria-label="'+esc(title)+'"')+'<title>'+esc(title)+'</title>';
if(inRange(o.order))svg+=rect(orderX-5,y-9,10,18,'#225ba8','rx="2" stroke="#fff" data-kind="order" data-index="'+o.i+'" tabindex="0" role="button" aria-label="День оплаты партии '+(o.i+1)+'"');
if(inRange(o.arrival))svg+='<circle cx="'+arrivalX+'" cy="'+y+'" r="7" fill="#24966c" stroke="#fff" stroke-width="1.5" data-kind="arrival" data-index="'+o.i+'" tabindex="0" role="button" aria-label="День приёмки партии '+(o.i+1)+'"/>';
if(inRange(o.order))svg+=txt(x,y-12,Timeline.date(o.order).slice(0,5),'text-anchor="middle"');if(inRange(o.arrival))svg+=txt(z,y+21,Timeline.date(o.arrival).slice(0,5),'text-anchor="middle"');});
if(!shown.length)svg+=txt(L+15,35+bh,'В этом периоде нет партий.');show('pGantt',H,svg);}
function volume(){const shown=orders.map((o,i)=>({...o,i})).filter(o=>inRange(o.arrival));let M=drag?.kind==='qty'?drag.max:Math.max(250,Math.ceil(Math.max(0,...shown.map(o=>o.qty),...(baseline||[]).filter(o=>inRange(o.arrival)).map(o=>o.qty))*1.25/250)*250), y=q=>155-q/M*125;let svg=axis(12,155);for(let i=0;i<=4;i++){let q=M*i/4;svg+=line(L,y(q),W-R,y(q))+txt(L-7,y(q)+4,num(q),'text-anchor="end"');}
for(const o of baseline||[])if(inRange(o.arrival))svg+=rect(X(o.arrival)-10,y(o.qty),20,155-y(o.qty),'none','stroke="#8194ac" stroke-dasharray="3 3"');
for(const o of shown){let peers=shown.filter(p=>p.arrival===o.arrival),j=peers.indexOf(o),bw=Math.min(22,P/(end()-start+1)*.86/peers.length),x=X(o.arrival)+(j-(peers.length-1)/2)*bw;svg+=rect(x-bw/2,y(o.qty),Math.max(2,bw-1),155-y(o.qty),'#387bd8','rx="2"')+rect(x-Math.max(7,bw/2),y(o.qty)-5,Math.max(14,bw),10,'#225ba8','rx="2" data-kind="qty" data-index="'+o.i+'" tabindex="0" role="button" aria-label="Объём партии '+(o.i+1)+': '+o.qty+'"')+txt(x,y(o.qty)-9,num(o.qty),'text-anchor="middle"');}show('pVolume',185,svg);$('pVolume').dataset.max=M;}
function weeks(){let out=[];for(let d=start;d<=end();d+=7)out.push({lo:d,hi:Math.min(d+6,end())});return out;}
function newDraft(){draft={start,end:end(),values:weeks().map(w=>sum(orders.filter(o=>o.arrival>=w.lo&&o.arrival<=w.hi).map(o=>o.qty)))};}
function distribute(total,weights){if(!weights.length)return [];let s=sum(weights),parts=weights.map(w=>s?total*w/s:total/weights.length),out=parts.map(Math.floor),rest=total-sum(out);let ix=parts.map((p,i)=>i).sort((i,j)=>(parts[j]-out[j])-(parts[i]-out[i]));for(let i=0;i<rest;i++)out[ix[i%ix.length]]++;return out;}
function setCurve(i,v,base=draft.values){
 const original=drag?.kind==='curve'?drag.before:orders,w=weeks(),caps=base.map(q=>Math.max(q,1e7));
 let out=[...base];v=clamp(Math.round(v),0,caps[i]);
 if($('pLock').checked){
  const t=sum(base);if(out.length===1){$('pCurveMessage').textContent='Общий объём зафиксирован. Сними галочку, чтобы изменить единственную неделю.';return;}
  const ids=base.map((_,j)=>j).filter(j=>j!==i),maxOther=sum(ids.map(j=>caps[j]));
  v=clamp(v,Math.max(0,t-maxOther),Math.min(t,caps[i]));
  const alloc=distribute(t-v,ids.map(j=>base[j]));
  let excess=0;for(let k=0;k<alloc.length;k++){excess+=Math.max(0,alloc[k]-caps[ids[k]]);alloc[k]=Math.min(alloc[k],caps[ids[k]]);}
  for(let k=0;k<alloc.length&&excess;k++){const add=Math.min(excess,caps[ids[k]]-alloc[k]);alloc[k]+=add;excess-=add;}
  ids.forEach((j,k)=>out[j]=alloc[k]);
 }out[i]=v;
 try{
  const next=validState({a,orders:F.replanWeeks(original,w,out,a.lead)}).orders;
  if(same(next,orders)){if(!drag)curve();return;}
  weeklyRef=clone(original);$('pCurveMessage').textContent='Недельный объём изменён. Остатки, заказы и финансы пересчитаны по текущему календарю.';
  if(drag?.kind==='curve'){orders=next;draft.values=out;schedule();}
  else commit(next,'Недельный объём изменён, финансовый прогноз обновлён.');
 }catch(err){$('pCurveMessage').textContent='Не удалось изменить неделю: '+err.message;if(!drag)curve();}
}
function curve(){newDraft();const w=weeks(), vals=draft.values,M=drag?.kind==='curve'?drag.max:Math.max(10,Math.ceil(Math.max(...vals,0)*1.25)), y=v=>150-clamp(v/M,0,1)*120, xx=i=>(X(w[i].lo)+X(w[i].hi))/2;let svg=axis(12,150);for(let i=0;i<=4;i++){let q=M*i/4;svg+=line(L,y(q),W-R,y(q))+txt(L-7,y(q)+4,num(q),'text-anchor="end"');}let path='M'+xx(0)+' '+y(vals[0]);for(let i=1;i<vals.length;i++){let m=(xx(i-1)+xx(i))/2;path+=' C'+m+' '+y(vals[i-1])+' '+m+' '+y(vals[i])+' '+xx(i)+' '+y(vals[i]);}svg+='<path d="'+path+'" stroke="#387bd8" stroke-width="2.5" fill="none"/>';vals.forEach((v,i)=>{svg+='<circle cx="'+xx(i)+'" cy="'+y(v)+'" r="6" fill="#387bd8" stroke="#fff" data-kind="curve" data-index="'+i+'" tabindex="0" role="button" aria-label="Неделя '+(i+1)+': '+v+' шт."/>'+txt(xx(i),y(v)-10,num(v),'text-anchor="middle"');});show('pCurve',180,svg);$('pCurve').dataset.weeks=JSON.stringify(w.map((week,i)=>({...week,qty:vals[i]})));$('pCurve').dataset.max=M;$('pCurveInfo').textContent='Текущий календарь: '+num(sum(vals))+' шт. за показанный период · '+rub(sum(vals)*F.unit(a).cost)+' закупочная стоимость. '+($('pLock').checked?'Общий объём фиксирован, меняется распределение между неделями.':'Объём меняется сразу. Блоки 4 и 5 пересчитываются автоматически.');$('pCurveFields').innerHTML=vals.map((v,i)=>'<label>Дни '+w[i].lo+'–'+w[i].hi+'<input type="number" min="0" max="'+Math.max(1e7,v)+'" step="1" data-week="'+i+'" value="'+v+'"></label>').join('');}
function daily(){if(!current)return;let r=current,rows=r.rows.filter(z=>inRange(z.day)),H=316,s=axis(10,285),reserve=z=>sum(Array.from({length:Math.min(safety,Math.max(0,a.horizon-z.day))},(_,i)=>F.demandAt(a,z.day+i+1))),stockMax=Math.max(1,...rows.map(z=>Math.max(z.stock,reserve(z)))),receiptMax=Math.max(1,...rows.map(z=>z.receipt)),cashLo=Math.min(0,...rows.map(z=>z.cash)),cashHi=Math.max(1,...rows.map(z=>z.cash)),sy=v=>95-v/stockMax*65,ry=v=>180-v/receiptMax*55,cy=v=>270-(v-cashLo)/(cashHi-cashLo)*65;
s+=txt(5,23,'Остатки, шт.','class="p-label"')+txt(5,116,'Выплаты, ₽','class="p-label"')+txt(5,201,'Деньги, ₽','class="p-label"');
for(const [v,y] of [[stockMax,sy(stockMax)],[0,sy(0)],[receiptMax,ry(receiptMax)],[0,ry(0)],[cashHi,cy(cashHi)],[cashLo,cy(cashLo)]])s+=txt(L-6,y+4,num(v),'text-anchor="end"')+line(L,y,W-R,y);
if(cashLo<0)s+=rect(L,cy(0),P,270-cy(0),'#f9d5d9','opacity=".6"');
let sw=P/(end()-start+1);for(const z of rows){if(z.lost)s+=rect(X(z.day)-sw/2,25,sw,70,'#f9d5d9','opacity=".7"');if(z.receipt>0)s+=rect(X(z.day)-sw*.35,ry(z.receipt),sw*.7,180-ry(z.receipt),'#24966c','rx="1"');}
if(safety&&rows.length)s+='<polyline points="'+rows.map(z=>X(z.day)+','+sy(reserve(z))).join(' ')+'" fill="none" stroke="#d6a34a" stroke-dasharray="5 4" stroke-width="2"/>';
if(rows.length){s+='<polyline points="'+rows.map(z=>X(z.day)+','+sy(z.stock)).join(' ')+'" fill="none" stroke="#387bd8" stroke-width="2.3"/><polyline points="'+rows.map(z=>X(z.day)+','+cy(z.cash)).join(' ')+'" fill="none" stroke="#24966c" stroke-width="2.3"/>';}
if(inRange(cursor))s+=line(X(cursor),10,X(cursor),285,'#65758a','stroke-dasharray="4 3" data-cursor="1" pointer-events="none"');
if(end()>a.horizon)s+=txt(Math.min(W-180,X(Math.max(start,a.horizon+1))),300,'За горизонтом расчёта');
show('pDaily',H,s);detail();}
function detail(){let z=current?.rows.find(r=>r.day===cursor);$('pDayDetail').innerHTML=z?'<strong>День '+z.day+' · '+F.dateLabel(a,z.day)+'</strong> Остаток: <b>'+num(z.stock)+'</b> шт. · В пути: <b>'+num(z.transit)+'</b> шт. · Продано: <b>'+num(z.sold)+'</b> · Выплата: <b>'+rub(z.receipt)+'</b> · Долг Ozon: <b>'+rub(z.ar)+'</b> · Деньги: <b>'+rub(z.cash)+'</b> · Оплата закупок: <b>'+rub(z.purchased)+'</b>':'День '+cursor+' находится за горизонтом финансового прогноза.';}
function metrics(){const r=current;if(!r)return;const full=F.simulate({...a,capital:0,funding:'unlimited'},orders,true),need=full.needed+r.investedStock;const ref=baseline?F.simulate(a,baseline,true):null,roi=r.capitalTotal>0?r.profit/r.capitalTotal*100:NaN;const values=[['Принято на Ozon за прогноз',num(sum(r.rows.map(z=>z.arrived)))+' шт.',''],['Продано',num(r.sold)+' шт.',ref?'К исходному: '+num(r.sold-ref.sold)+' шт.':''],['Не хватило товара для заказов',num(r.lost)+' шт.',r.oos+' дней дефицита'],['Чистая прибыль',rub(r.profit),ref?'К исходному: '+rub(r.profit-ref.profit):''],['Капитал для всех закупок',rub(need),'Включая стартовый товар'],['Нехватка денег в текущем расчёте',rub(Math.max(0,-r.min)),a.funding==='limited'?'Неоплаченные партии пропускаются':'Максимальный минус на счёте'],['ROI на стартовые вложения за '+a.horizon+' дней',pct(roi),'Прибыль / исходные деньги и товар'],['ROI полного плана на необходимый капитал',pct(need>0?full.profit/need*100:NaN),'Прибыль при оплате всех партий / минимальный капитал'],['Товар на конец прогноза',num(r.stock)+' шт.','По текущему календарю и оплаченным партиям'],['Закупки за прогноз',rub(r.buys),'Фактически оплаченные в модели партии'],['Стоимость ускорения',rub(r.fees),'По продажам периода'],['Финансовый цикл',r.cycleDays==null?'—':num(r.cycleDays,1)+' дн.','От оплаты проданного товара до выплаты Ozon']];$('pMetrics').innerHTML=values.map(([n,v,h])=>'<div class="p-kpi"><small>'+n+'</small><b>'+v+'</b><small>'+h+'</small></div>').join('');const impact=$('pCurveImpact');if(weeklyRef){
 const prev=F.simulate(a,weeklyRef,true),prevFull=F.simulate({...a,capital:0,funding:'unlimited'},weeklyRef,true),prevNeed=prevFull.needed+prev.investedStock;
 const oldROI=prev.capitalTotal>0?prev.profit/prev.capitalTotal*100:NaN;
 const oldEff=prevNeed>0?prevFull.profit/prevNeed*100:NaN,newEff=need>0?full.profit/need*100:NaN;
 const rows=[['Продано',num(prev.sold),num(r.sold)],['Остаток на конец',num(prev.stock)+' шт.',num(r.stock)+' шт.'],['Чистая прибыль',rub(prev.profit),rub(r.profit)],['Необходимый капитал',rub(prevNeed),rub(need)],['ROI на стартовые вложения',pct(oldROI),pct(roi)],['ROI на необходимый капитал',pct(oldEff),pct(newEff)]];
 impact.innerHTML='<h3>Эффект правки недельного графика</h3>'+tbl(rows,['Показатель','До правки','Текущий план'])+(prev.profit===r.profit&&prev.capitalTotal===r.capitalTotal?'<p>ROI на стартовые вложения не изменился: прибыль и стартовые вложения остались прежними. При этом объём закупок, остатки и потребность в деньгах могут измениться.</p>':'<p>Сравнение рассчитано при одинаковых настройках спроса, расходов и выплат.</p>');
 impact.hidden=false;
 }else{impact.hidden=true;impact.innerHTML='';}}
let capMode='warehouse', capEnd=null, capChoice=null;
function capitalPanel(){
 if(!current)return;
 const isAll=$('capPeriod').value==='all';
 capEnd=clamp(capEnd??Math.min(30,a.horizon),1,a.horizon);
 const to=isAll?a.horizon:capEnd,from=isAll?1:Math.max(1,to-29);
 $('capDate').min=a.startDate;$('capDate').max=F.dateLabel(a,a.horizon);$('capDate').value=F.dateLabel(a,capEnd);$('capDateLabel').hidden=isAll;
 $('capWarehouse').setAttribute('aria-pressed',String(capMode==='warehouse'));$('capCycle').setAttribute('aria-pressed',String(capMode==='cycle'));
 const c=F.capitalMetrics(current,from,to),m=c[capMode],percent=n=>n==null?'—':pct(n),money=n=>n==null?'—':rub(n),days=n=>n==null?'—':num(n,1)+' дн.';
 $('capReturn').textContent=percent(m.roi);$('capReturn').classList.toggle('cap-negative',m.roi<0);
 $('capRange').textContent=Timeline.date(from)+' — '+Timeline.date(to)+' · '+c.days+' дн.';
 $('capAverage').textContent=money(m.capital);$('capScope').textContent=capMode==='warehouse'?'Средняя стоимость остатков Ozon':'Средняя стоимость товара на всех этапах';
 const cards=[['Прибыль за период',rub(c.profit),'После налогов и платы за выплаты'],['Обороты капитала',m.turnover==null?'—':num(m.turnover,2),'За выбранный период'],['Период оборота',days(m.days),'По среднему капиталу'],['Пиковый капитал',money(m.peak),'Максимум на конец дня'],['ROI проданных единиц',percent(c.unitROI),'Прибыль / себестоимость продаж'],['Продано',num(c.sold)+' шт.','Не хватило товара: '+num(c.lost)+' заказов']];
 $('capMetrics').innerHTML=cards.map(([n,v,h])=>'<div class="p-kpi"><small>'+n+'</small><b>'+v+'</b><small>'+h+'</small></div>').join('');
 $('capNotice').hidden=m.capital>0;$('capNotice').textContent='Средний остаток капитала на конец дня равен нулю. Доходность и оборачиваемость не определены; попробуй полный цикл или другой период.';
 const parts=[['На складе Ozon',c.stock,'#387bd8'],['Товар в пути',c.transit,'#a68bc7'],['В ожидании выплат',c.payout,'#d6a34a']];
 $('capStructure').innerHTML='<div class="cap-bar" aria-hidden="true">'+parts.map(([n,v,color])=>'<span style="background:'+color+';width:'+(c.total?v/c.total*100:0)+'%"></span>').join('')+'</div><div class="cap-breakdown">'+parts.map(([n,v,color])=>'<div><small><i style="background:'+color+'"></i>'+n+'</small><b>'+rub(v)+'</b><small>'+ (c.total?num(v/c.total*100,1):'0')+'%</small></div>').join('')+'</div>';
 const r=current.rows.slice(from-1,to),chart=$('capChart'),H=230,bottom=198,xx=d=>L+(d-from+.5)/(to-from+1)*P,max=Math.max(1,m.capital,...r.map(z=>z.totalCapital))*1.12,yy=v=>bottom-v/max*170;
 let svg=Timeline.axis(from,to,xx,12,bottom);
 for(let i=0;i<=4;i++){const value=max*i/4;svg+=line(L,yy(value),W-R,yy(value))+txt(L-7,yy(value)+4,num(value),'text-anchor="end"');}
 svg+=txt(5,14,'Капитал, ₽','class="p-label"');
 const series=[['На складе Ozon','stockCapital','#387bd8'],['Полный цикл','totalCapital','#d6a34a']];
 for(const [name,key,color] of series){svg+='<polyline points="'+r.map(z=>xx(z.day)+','+yy(z[key])).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="2.4"/>';if(r.length===1)svg+='<circle cx="'+xx(r[0].day)+'" cy="'+yy(r[0][key])+'" r="4" fill="'+color+'"/>';}
 svg+=line(L,yy(m.capital),W-R,yy(m.capital),'#24966c','stroke-dasharray="6 4" stroke-width="2"');
 chart.setAttribute('viewBox','0 0 '+W+' '+H);chart.innerHTML=svg;chart.dataset.series=JSON.stringify(series.map(([name,key])=>({name,values:[0,...current.rows.map(z=>z[key])]})));chart.dataset.unit=' ₽';Timeline.setup(chart,from,to,L,W-R,12,bottom);
 const selected=Number(chart.dataset.selected);if(selected>=from&&selected<=to)Timeline.inspect(chart,selected);else{const detail=chart.closest('.p-plot').nextElementSibling;if(detail?.classList.contains('timeline-detail'))detail.remove();}
 const select=$('capCompare'),old=capChoice,choices=[...(baseline?[['baseline','Зафиксированный исходный план',baseline]]:[]),...(weeklyRef?[['week','До правки недельного графика',weeklyRef]]:[]),...variants.map((v,i)=>['v'+i,v.name,v.orders])];
 select.replaceChildren(new Option('Без сравнения',''),...choices.map(([id,n])=>new Option(n,id)));
 if(old==='')select.value='';else if(choices.some(([id])=>id===old))select.value=old;else if(baseline)select.value='baseline';else if(weeklyRef)select.value='week';
 const chosen=choices.find(([id])=>id===select.value);
 if(!chosen){$('capComparison').textContent='Зафиксируй исходный план или сохрани вариант в шаге 3, чтобы сравнить доходность на одинаковом спросе и условиях выплат.';return;}
 const other=F.capitalMetrics(F.simulate(a,chosen[2],true),from,to),o=other[capMode];
 $('capComparison').innerHTML=tbl([['Средний капитал',rub(o.capital),rub(m.capital)],['Прибыль',rub(other.profit),rub(c.profit)],['Доходность капитала',percent(o.roi),percent(m.roi)],['Обороты',o.turnover==null?'—':num(o.turnover,2),m.turnover==null?'—':num(m.turnover,2)],['Не хватило товара',num(other.lost),num(c.lost)]],['Показатель','Другой календарь','Текущий план']);
}
$('capWarehouse').onclick=()=>{capMode='warehouse';capitalPanel();};$('capCycle').onclick=()=>{capMode='cycle';capitalPanel();};
$('capPeriod').onchange=capitalPanel;$('capDate').onchange=e=>{if(e.target.value){capEnd=clamp(Math.round((Date.parse(e.target.value)-Date.parse(a.startDate))/86400000)+1,1,a.horizon);capitalPanel();}};
$('capCompare').onchange=()=>{capChoice=$('capCompare').value;capitalPanel();};

function draw(){updateRange();gantt();volume();curve();daily();metrics();capitalPanel();$('pUndo').disabled=$('pCurveReset').disabled=!undo.length;$('pRedo').disabled=!redo.length;}
function point(svg,e){let p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
function modify(kind,i,old,delta){let o={...old};if(kind==='shift'){delta=clamp(delta,1-old.order,Math.min(365-old.order,730-old.arrival));o.order+=delta;o.arrival+=delta;}else if(kind==='order')o.order=clamp(old.order+delta,1,Math.min(365,old.arrival));else if(kind==='arrival')o.arrival=clamp(old.arrival+delta,old.order,730);else if(kind==='qty')o.qty=clamp(old.qty+delta,1,1e7);return o;}
let frame=0;function schedule(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;if(drag?.kind==='curve')orderForm();refresh();});}
for(const id of ['pGantt','pVolume','pCurve']){let svg=$(id);svg.addEventListener('pointerdown',e=>{let t=e.target.closest('[data-kind]');if(!t||e.button!==0)return;e.preventDefault();let i=+t.dataset.index,kind=t.dataset.kind;if(kind!=='curve'&&!orders[i])return;drag={svg,i,kind,old:kind==='curve'?null:{...orders[i]},at:point(svg,e),before:clone(orders),values:draft.values.slice(),end:end(),max:Number(svg.dataset.max)||1000,days:end()-start+1,pointer:e.pointerId};svg.setPointerCapture(e.pointerId);});
svg.addEventListener('pointermove',e=>{if(!drag||drag.svg!==svg||drag.pointer!==e.pointerId)return;let p=point(svg,e),d=Math.round((p.x-drag.at.x)/P*drag.days);if(drag.kind==='curve'){setCurve(drag.i,Math.round(drag.values[drag.i]+(drag.at.y-p.y)*drag.max/120),drag.values);return;}let delta=drag.kind==='qty'?Math.round((drag.at.y-p.y)*drag.max/125/25)*25:d;orders[drag.i]=modify(drag.kind,drag.i,drag.old,delta);schedule();});
function finish(e){if(!drag||drag.svg!==svg)return;let old=drag;drag=null;if(frame){cancelAnimationFrame(frame);frame=0;}if(e.type==='pointercancel'){orders=old.before;if(old.kind==='curve'){weeklyRef=null;$('pCurveMessage').textContent='Изменение отменено.';}}else if(!same(old.before,orders))history(old.before);last=clone(orders);draft=null;orderForm();refresh();}svg.addEventListener('pointerup',finish);svg.addEventListener('pointercancel',finish);svg.addEventListener('lostpointercapture',finish);
svg.addEventListener('keydown',e=>{let t=e.target.closest('[data-kind]');if(!t||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;let kind=t.dataset.kind,i=+t.dataset.index,positive=['ArrowRight','ArrowUp'].includes(e.key);if(['qty','curve'].includes(kind)?!['ArrowUp','ArrowDown'].includes(e.key):!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();if(kind==='curve')setCurve(i,draft.values[i]+(positive?1:-1));else{let next=clone(orders);next[i]=modify(kind,i,next[i],(positive?1:-1)*(kind==='qty'?25:1));commit(next);}svg.querySelector('[data-kind="'+kind+'"][data-index="'+i+'"]')?.focus();});}
$('pGantt').addEventListener('dblclick',e=>{let t=e.target.closest('[data-index],[data-edit]');if(!t)return;let i=Number(t.dataset.index??t.dataset.edit);$('sTableView').click();let el=$('orderRows').querySelector('[data-index="'+i+'"]');el?.scrollIntoView({block:'center'});el?.focus();});
function inspectDay(e){let p=point($('pDaily'),e),next=dayAt(p.x);if(next===cursor)return;cursor=next;let el=$('pDaily').querySelector('[data-cursor]');if(el){el.setAttribute('x1',X(cursor));el.setAttribute('x2',X(cursor));}else daily();detail();} $('pDaily').addEventListener('pointermove',inspectDay); $('pDaily').addEventListener('click',inspectDay);
function move(n){start=n;draft=null;draw();} $('pZoom').onchange=e=>{span=Number(e.target.value);move(start);};$('pStart').oninput=e=>move(Number(e.target.value));$('pPrev').onclick=()=>move(start-span);$('pNext').onclick=()=>move(start+span);
$('pSafety').value=safety;$('pSafety').onchange=e=>{safety=clamp(Math.round(Number(e.target.value)||0),0,90);e.target.value=safety;save();daily();};
$('pCurveReset').onclick=()=>{applyHistory(undo,redo);$('pCurveMessage').textContent='Последнее изменение календаря отменено.';};$('pLock').onchange=curve;$('pCurveFields').onchange=e=>{let i=e.target.dataset.week;if(i!==undefined){if(e.target.validity.valid&&e.target.value!=='')setCurve(+i,e.target.valueAsNumber);else curve();}};
$('pUndo').onclick=()=>applyHistory(undo,redo);$('pRedo').onclick=()=>applyHistory(redo,undo);$('pBaseline').onclick=()=>{baseline=clone(orders);save();draw();notify('Исходный план зафиксирован.');};
function variantList(){const el=$('pVariants'),old=el.value;el.innerHTML='<option value="">Выбери вариант</option>'+variants.map((v,i)=>'<option value="'+i+'">'+esc(v.name)+'</option>').join('');if(old!==''&&variants[+old])el.value=old;}
$('pSave').onclick=()=>{let name=$('pName').value.trim().slice(0,60);if(!name){notify('Введи название варианта.');return;}let i=variants.findIndex(v=>v.name===name);if(i>=0){if(!confirm('Перезаписать вариант?'))return;variants[i]={name,orders:clone(orders)};}else{if(variants.length>=20){notify('Максимум 20 вариантов. Удали ненужный.');return;}variants.push({name,orders:clone(orders)});i=variants.length-1;}save();variantList();capitalPanel();$('pVariants').value=i;notify('Календарь сохранён.');};
$('pLoad').onclick=()=>{let v=$('pVariants').value;if(v!==''&&variants[+v])commit(clone(variants[+v].orders),'Вариант загружен.');};
$('pDelete').onclick=()=>{let v=$('pVariants').value;if(v!==''&&variants[+v]&&confirm('Удалить сохранённый вариант?')){variants.splice(+v,1);save();variantList();capitalPanel();notify('Вариант удалён.');}};
const prevRender=render;render=function(){prevRender();syncHistory();draw();};variantList();draw();
})();

