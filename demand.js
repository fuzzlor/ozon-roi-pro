/* Daily demand editor: shares the calendar viewport and the Finance.simulate model. */
(function(){
'use strict';
const S=ProSettings,key='ozon-pro-demand-v04',N=365,CAP=1e7, W=1000,L=110,R=24,P=W-L-R, sum=x=>x.reduce((s,v)=>s+v,0), clamp=(x,l,h)=>Math.max(l,Math.min(h,x)), copy=x=>JSON.parse(JSON.stringify(x));
let chosen=1,drag=null,frame=0,mode='flat',undo=[],redo=[],last=null;
const saved=S.get(key)||{};let variants=Array.isArray(saved.variants)?saved.variants.filter(v=>typeof v.name==='string'&&v.name.length<=60&&Number.isFinite(v.buyout)&&v.buyout>=0&&v.buyout<=100&&Number.isInteger(v.sales)&&v.sales>=0&&v.sales<=CAP&&Array.isArray(v.values)&&v.values.length===N&&v.values.every(x=>Number.isInteger(x)&&x>=0&&x<=CAP)).slice(0,20):[];
const vals=()=>Array.from({length:N},(_,i)=>F.demandAt(a,i+1)), state=()=>({dailyDemand:a.dailyDemand?copy(a.dailyDemand):null,buyout:a.buyout,sales:a.sales}), keyState=s=>JSON.stringify(s);
const notify=t=>{$('dStatus').textContent=t;};
function range(){const z=Number($('pZoom').value)||30,lo=Number($('pStart').value)||1,hi=lo+z-1,max=Math.max(a.horizon,...orders.map(o=>o.arrival)),display=$('pRangeLabel').textContent.match(/Дни (\d+)–(\d+)/);return {lo:display?Number(display[1]):lo,hi:display?Number(display[2]):Math.min(hi,max),span:z};}
const block=d=>{let lo=Math.floor((d-1)/30)*30+1;return {lo,hi:Math.min(lo+29,a.horizon)}};
function alloc(total,weights){if(!weights.length)return [];let left=clamp(Math.round(total),0,weights.length*CAP),out=Array(weights.length).fill(0),idx=weights.map((_,i)=>i);
while(idx.length){let s=sum(idx.map(i=>weights[i])),cap=idx.filter(i=>(s?left*weights[i]/s:left/idx.length)>=CAP);if(!cap.length){let raw=idx.map(i=>s?left*weights[i]/s:left/idx.length),floors=raw.map(Math.floor),rest=left-sum(floors);idx.forEach((i,j)=>out[i]=floors[j]);let order=idx.map((i,j)=>({i,f:raw[j]-floors[j]})).sort((x,y)=>y.f-x.f);for(let j=0;j<rest;j++)out[order[j%order.length].i]++;break;}for(const i of cap){out[i]=CAP;left-=CAP;}idx=idx.filter(i=>!cap.includes(i));}
return out;}
function change(vs,d,v,lock){let out=vs.slice(),b=block(d),i=d-1;v=clamp(Math.round(v),0,CAP);if(!lock){out[i]=v;return out;}let ids=Array.from({length:b.hi-b.lo+1},(_,j)=>b.lo+j-1),total=sum(ids.map(j=>vs[j])),others=ids.filter(j=>j!==i);v=clamp(v,Math.max(0,total-others.length*CAP),Math.min(CAP,total));let q=alloc(total-v,others.map(j=>vs[j]));out[i]=v;others.forEach((j,k)=>out[j]=q[k]);return out;}
function push(prev){undo.push(copy(prev));if(undo.length>60)undo.shift();redo=[];}
function commit(next,msg){const prev=state();if(next.dailyDemand!==undefined)a.dailyDemand=next.dailyDemand;if(next.buyout!==undefined)a.buyout=next.buyout;if(next.sales!==undefined)a.sales=next.sales;if(keyState(prev)!==keyState(state()))push(prev);last=state();refresh();notify(msg||'Прогноз спроса обновлён.');}
function applyHistory(from,to){if(!from.length)return;to.push(state());Object.assign(a,from.pop());if($('f_sales'))$('f_sales').value=a.sales;last=state();refresh();notify('Предыдущая настройка спроса восстановлена.');}
function preset(name){let r=range(),v=vals(),hi=Math.min(r.hi,a.horizon);if(r.lo>hi)return;let d=r.lo;while(d<=hi){const end=Math.min(block(d).hi,hi),old=v.slice(d-1,end),n=old.length,weights=old.map((_,i)=>{let f=n===1?0:i/(n-1),day=d+i;return name==='grow'?.4+1.6*f:name==='fall'?2-1.6*f:name==='weekend'?((day-1)%7>=5?1.8:.7):name==='promo'?.65+2.8*Math.exp(-Math.pow((f-.5)/.14,2)):1;});v.splice(d-1,n,...alloc(sum(old),weights));d=end+1;}mode=name;commit({dailyDemand:v},'Шаблон применён к видимым дням, общий спрос каждого затронутого участка сохранён.');}
function scaleBlock(){let b=block(chosen),target=Number($('dTarget').value);if(!Number.isInteger(target)||target<0||target>(b.hi-b.lo+1)*CAP){notify('Проверь целое число заказов.');return;}let v=vals(),old=v.slice(b.lo-1,b.hi);v.splice(b.lo-1,old.length,...alloc(target,old));mode='custom';commit({dailyDemand:v},'Объём выбранного 30-дневного блока установлен.');}
function promo(){let lo=Number($('dPromoFrom').value),hi=Number($('dPromoTo').value),m=Number($('dMultiplier').value);if(!Number.isInteger(lo)||!Number.isInteger(hi)||lo<1||hi<lo||hi>a.horizon||!Number.isFinite(m)||m<0||m>20){notify('Проверь дни акции и множитель от 0 до 20.');return;}let base=vals(),v=base.slice(),d=lo;while(d<=hi){let b=block(d),end=Math.min(hi,b.hi);if($('dLock').checked){let ids=Array.from({length:b.hi-b.lo+1},(_,i)=>b.lo+i-1),total=sum(ids.map(i=>base[i])),inside=ids.filter(i=>i+1>=d&&i+1<=end),outside=ids.filter(i=>!inside.includes(i)),want=clamp(Math.round(sum(inside.map(i=>base[i]))*m),Math.max(0,total-outside.length*CAP),Math.min(total,inside.length*CAP)),x=alloc(want,inside.map(i=>base[i])),y=alloc(total-want,outside.map(i=>base[i]));inside.forEach((i,j)=>v[i]=x[j]);outside.forEach((i,j)=>v[i]=y[j]);}else for(let i=d;i<=end;i++)v[i-1]=clamp(Math.round(base[i-1]*m),0,CAP);d=end+1;}mode='custom';commit({dailyDemand:v},$('dLock').checked?'Акция применена с перераспределением заказов внутри 30-дневных блоков.':'Акция применена: общий спрос изменился.');}
const txt=(x,y,t,more='')=>'<text x="'+x+'" y="'+y+'" '+more+'>'+String(t)+'</text>',line=(x,y,x2,y2,c='#dfe6ef',attr='')=>'<line x1="'+x+'" y1="'+y+'" x2="'+x2+'" y2="'+y2+'" stroke="'+c+'" '+attr+'/>',rect=(x,y,w,h,c,attr='')=>'<rect x="'+x+'" y="'+y+'" width="'+Math.max(0,w)+'" height="'+Math.max(0,h)+'" fill="'+c+'" '+attr+'/>';
function geometry(){let r=range(),count=Math.max(1,r.hi-r.lo+1),x=d=>L+(d-r.lo+.5)/count*P;return {...r,count,x};}
function axes(g,top,bottom){return Timeline.axis(g.lo,g.hi,g.x,top,bottom);}
function show(id,h,body){let el=$(id),g=geometry();el.setAttribute('viewBox','0 0 '+W+' '+h);el.innerHTML=body;Timeline.setup(el,g.lo,g.hi,L,W-R,12,h-30);}
let stockDay=1,firstLowDay=null;
function lowStock(){const safety=Number($('pSafety').value)||0;return safety?current.rows.find(r=>r.day<a.horizon&&r.stock<F.reserveDemand(a,r.day,safety)):null;}
function stockDetail(d){
 const r=current?.rows[d-1];if(!r)return;
 const c=F.coverage(a,d,r.stock);
 $('sStockDate').value=F.dateLabel(a,d);
 $('sStockDetail').innerHTML='<strong>'+Timeline.date(d)+' · День '+d+'</strong><div class="stock-numbers"><div><small>Остаток на конец дня</small><b>'+num(r.stock)+' шт.</b></div><div><small>Хватит без поставок</small><b>'+(c.bounded?'≥ ':'')+num(c.days,1)+' дн.</b></div><div><small>Поступило за день</small><b>'+num(r.arrived)+' шт.</b></div><div><small>Продано за день</small><b>'+num(r.sold)+' шт.</b></div></div>';
}
window.selectStockDay=d=>{if(!current?.rows[d-1])return;stockDay=d;stockDetail(d);for(const id of ['dStock','dCoverage']){const el=$(id);if(d>=+el.dataset.lo&&d<=+el.dataset.hi)Timeline.inspect(el,d);}};
function selectDate(d){stockDay=clamp(d,1,a.horizon);const g=geometry();if(stockDay<g.lo||stockDay>g.hi){$('pStart').value=stockDay;$('pStart').oninput({target:$('pStart')});}draw();window.selectStockDay(stockDay);}
$('sStockDate').onchange=e=>{if(!e.target.value)return;selectDate(Math.round((Date.parse(e.target.value)-Date.parse(a.startDate))/86400000)+1);};
$('sStockJump').onclick=()=>{if(firstLowDay!==null){selectDate(firstLowDay);$('sStockDetail').scrollIntoView({block:'center',behavior:'smooth'});}};
function growthPreview(){
 const x=$('dGrowthStart').valueAsNumber,y=$('dGrowthRate').valueAsNumber;
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>CAP||y<-100||y>100){$('dGrowthPreview').textContent='Проверь начальный темп и процент от −100 до +100.';return null;}
 const v=F.growthDemand(x,y),n=a.horizon,first=v[0],last=v[n-1];
 $('dGrowthPreview').textContent='День 1: '+num(first)+' шт. · День '+Math.min(30,n)+': '+num(v[Math.min(30,n)-1])+' шт. · День '+n+': '+num(last)+' шт. · Всего за '+n+' дней: '+num(sum(v.slice(0,n)))+' заказов.'+(v.slice(0,n).includes(CAP)?' Достигнут предел модели.':'');
 return v;
}
const growthSaved=S.get('ozon-pro-growth-v07');
if(growthSaved){$('dGrowthStart').value=growthSaved.start;$('dGrowthRate').value=growthSaved.rate;}
for(const id of ['dGrowthStart','dGrowthRate'])$(id).addEventListener('input',growthPreview);
$('dApplyGrowth').onclick=()=>{const v=growthPreview();if(!v)return;if(a.dailyDemand&&!confirm('Заменить текущий дневной план новым темпом роста? Его можно вернуть кнопкой «Отменить».'))return;S.put('ozon-pro-growth-v07',{start:$('dGrowthStart').valueAsNumber,rate:$('dGrowthRate').valueAsNumber});mode='custom';commit({dailyDemand:v},'Новый темп применён на весь прогноз; календарь закупок не изменён.');};
function draw(){if(!current)return;let g=geometry(),rows=current.rows.filter(r=>r.day>=g.lo&&r.day<=g.hi),v=vals(),hi=Math.min(g.hi,a.horizon);if(chosen<g.lo||chosen>hi)chosen=hi>=g.lo?g.lo:Math.min(a.horizon,Math.max(1,chosen));let b=block(chosen),blockTotal=sum(v.slice(b.lo-1,b.hi)),M=drag?drag.max:Math.max(100,Math.ceil(Math.max(0,...rows.map(r=>r.demand))*1.35/25)*25),Y=q=>175-clamp(q/M,0,1)*145,svg=axes(g,12,175);for(let i=0;i<=4;i++){let q=M*i/4;svg+=line(L,Y(q),W-R,Y(q))+txt(L-7,Y(q)+4,num(q),'text-anchor="end"');}
let bw=P/g.count*.68;for(const r of rows){let x=g.x(r.day);svg+=rect(x-bw/2,Y(r.sold),bw,175-Y(r.sold),'#24966c','opacity=".65"');if(r.notBought)svg+=rect(x-bw/2,Y(r.fulfilled),bw,Y(r.sold)-Y(r.fulfilled),'#d6a34a','opacity=".65"');if(r.lost)svg+=rect(x-bw/2,Y(r.demand),bw,Y(r.fulfilled)-Y(r.demand),'#d25a60','opacity=".65"');}
if(rows.length)svg+='<polyline points="'+rows.map(r=>g.x(r.day)+','+Y(r.demand)).join(' ')+'" fill="none" stroke="#387bd8" stroke-width="2.2"/>';
for(const r of rows){let x=g.x(r.day);svg+='<circle cx="'+x+'" cy="'+Y(r.demand)+'" r="'+(r.day===chosen?6:Math.max(2.5,Math.min(4.5,bw/2)))+'" fill="#387bd8" stroke="#fff" data-demand-day="'+r.day+'" tabindex="0" role="button" aria-label="'+Timeline.date(r.day)+': '+r.demand+' заказов"><title>'+Timeline.date(r.day)+': '+r.demand+' заказов</title></circle>';if(r.day===chosen)svg+=txt(x,Y(r.demand)-10,num(r.demand),'text-anchor="middle" class="p-label"');}
for(const o of orders)if(o.arrival>=g.lo&&o.arrival<=g.hi)svg+=line(g.x(o.arrival),12,g.x(o.arrival),175,'#24966c','stroke-dasharray="3 4" opacity=".48" pointer-events="none"');
if(hi<g.hi)svg+=txt(g.x(Math.max(g.lo,hi+1)),25,'Вне прогноза');show('dGraph',205,svg);$('dGraph').dataset.max=M;
const cov=rows.map(r=>({...r,coverage:F.coverage(a,r.day,r.stock)})),safety=Math.max(0,Number($('pSafety').value)||0),cm=Math.max(1,safety,...cov.map(r=>r.coverage.days)),CY=q=>118-q/cm*90;let c=axes(g,12,118);for(let i=0;i<=4;i++){let q=cm*i/4;c+=line(L,CY(q),W-R,CY(q))+txt(L-7,CY(q)+4,num(q,1),'text-anchor="end"');}if(safety&&cov.length)c+='<polyline points="'+cov.map(r=>g.x(r.day)+','+CY(Math.min(safety,a.horizon-r.day))).join(' ')+'" fill="none" stroke="#d6a34a" stroke-dasharray="5 4" stroke-width="2"/>';if(cov.length)c+='<polyline points="'+cov.map(r=>g.x(r.day)+','+CY(r.coverage.days)).join(' ')+'" fill="none" stroke="#387bd8" stroke-width="2.2"/>';for(const r of cov){if(r.coverage.bounded)c+='<circle cx="'+g.x(r.day)+'" cy="'+CY(r.coverage.days)+'" r="3" fill="#fff" stroke="#387bd8"><title>Запаса хватит как минимум до конца прогноза</title></circle>';}show('dCoverage',148,c);
const low=lowStock();firstLowDay=low?.day??null;$('sStockJump').hidden=!low;
$('sStockDate').min=a.startDate;$('sStockDate').max=F.dateLabel(a,a.horizon);
if(!current.rows[stockDay-1]||stockDay<g.lo||stockDay>g.hi)stockDay=Math.min(a.horizon,g.lo);
const sm=Math.max(1,...rows.map(r=>r.stock)),SY=q=>175-q/sm*145;
let st=axes(g,12,175);
for(let i=0;i<=4;i++){const q=sm*i/4;st+=line(L,SY(q),W-R,SY(q))+txt(L-7,SY(q)+4,num(q),'text-anchor="end"');}
if(rows.length)st+='<polyline points="'+rows.map(r=>g.x(r.day)+','+SY(r.stock)).join(' ')+'" fill="none" stroke="#387bd8" stroke-width="2.4"/>';
if(low&&low.day>=g.lo&&low.day<=g.hi){const px=g.x(low.day),py=SY(low.stock);st+='<circle cx="'+px+'" cy="'+py+'" r="6" fill="#d25a60" stroke="#fff" stroke-width="2"/>'+txt(Math.min(W-R-10,Math.max(L+10,px)),Math.max(18,py-9),num(low.stock)+' шт.','text-anchor="middle" class="p-label" fill="#b52f42"');}
show('dStock',205,st);window.selectStockDay(stockDay);growthPreview();

let planned=sum(rows.map(r=>r.demand)),sold=sum(rows.map(r=>r.sold)),lost=sum(rows.map(r=>r.lost)),notBought=sum(rows.map(r=>r.notBought));let cards=[['План заказов',num(planned)+' шт.'],['Продано',num(sold)+' шт.'],['Не хватило товара',num(lost)+' шт.'],['Не выкуплено',num(notBought)+' шт.']];$('dMetrics').innerHTML=cards.map(([n,v])=>'<div class="p-kpi"><small>'+n+'</small><b>'+v+'</b></div>').join('');
$('dDay').max=a.horizon;$('dDay').value=chosen;$('dValue').value=v[chosen-1];$('dTarget').value=blockTotal;$('dBlock').textContent='Дни '+b.lo+'–'+b.hi+' · '+F.dateLabel(a,b.lo)+' — '+F.dateLabel(a,b.hi);$('dBuyout').value=a.buyout??100;$('dPromoFrom').max=a.horizon;$('dPromoTo').max=a.horizon;
let r=current.rows[chosen-1],cover=r?F.coverage(a,chosen,r.stock):null;$('dDetail').textContent=r?'День '+chosen+' ('+F.dateLabel(a,chosen)+'): заказов '+num(r.demand)+', обеспечено товаром '+num(r.fulfilled)+', выкуплено '+num(r.sold)+', невыкуплено '+num(r.notBought)+', потеряно '+num(r.lost)+'. Остаток '+num(r.stock)+' шт.; хватит '+(cover.bounded?'как минимум на ':'на ')+num(cover.days,1)+' дн. (без новых поставок).':'Нет данных.';
$('dUndo').disabled=!undo.length;$('dRedo').disabled=!redo.length;document.querySelectorAll('#dPresets button').forEach(el=>el.classList.toggle('active',el.dataset.preset===mode));}
function point(svg,e){let p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse());}
function schedule(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;refresh();});}
const svg=$('dGraph');svg.addEventListener('pointerdown',e=>{let t=e.target.closest('[data-demand-day]');if(!t||e.button!==0)return;e.preventDefault();chosen=+t.dataset.demandDay;drag={d:chosen,base:vals(),prev:state(),y:point(svg,e).y,max:Number(svg.dataset.max),pointer:e.pointerId};svg.setPointerCapture(e.pointerId);});
svg.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.pointer)return;a.dailyDemand=change(drag.base,drag.d,drag.base[drag.d-1]+(drag.y-point(svg,e).y)*drag.max/145,$('dLock').checked);mode='custom';schedule();});
function finish(e){if(!drag)return;let prev=drag.prev;drag=null;if(frame){cancelAnimationFrame(frame);frame=0;}if(e.type==='pointercancel')Object.assign(a,prev);else if(keyState(prev)!==keyState(state()))push(prev);last=state();refresh();}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(ev,finish);
svg.addEventListener('keydown',e=>{let t=e.target.closest('[data-demand-day]');if(!t||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();chosen=+t.dataset.demandDay;let v=vals();mode='custom';commit({dailyDemand:change(v,chosen,v[chosen-1]+(e.key==='ArrowUp'?5:-5),$('dLock').checked)});svg.querySelector('[data-demand-day="'+chosen+'"]')?.focus();});
$('dPresets').onclick=e=>{if(e.target.dataset.preset)preset(e.target.dataset.preset);};
$('dDay').onchange=e=>{chosen=clamp(Math.round(Number(e.target.value)||1),1,a.horizon);let g=geometry();if(chosen<g.lo||chosen>g.hi){$('pStart').value=chosen;$('pStart').oninput({target:$('pStart')});}draw();};
$('dValue').onchange=e=>{if(!e.target.validity.valid||e.target.value==='')return;mode='custom';commit({dailyDemand:change(vals(),chosen,e.target.valueAsNumber,$('dLock').checked)});};
$('dBuyout').onchange=e=>{if(!e.target.validity.valid||e.target.value==='')return;commit({buyout:e.target.valueAsNumber},'Процент выкупа изменён.');};
$('dSetTarget').onclick=scaleBlock;$('dApplyPromo').onclick=promo;$('dUndo').onclick=()=>applyHistory(undo,redo);$('dRedo').onclick=()=>applyHistory(redo,undo);
$('dReset').onclick=()=>{mode='flat';commit({dailyDemand:null},'Восстановлен равномерный спрос из раздела «Рынок».');};
function list(){let el=$('dVariants'),old=el.value;el.replaceChildren();let opt=document.createElement('option');opt.value='';opt.textContent='Выбери вариант';el.appendChild(opt);variants.forEach((v,i)=>{let o=document.createElement('option');o.value=i;o.textContent=v.name;el.appendChild(o);});if(old!==''&&variants[+old])el.value=old;}
$('dSave').onclick=()=>{let name=$('dName').value.trim().slice(0,60);if(!name){notify('Введи название.');return;}let i=variants.findIndex(v=>v.name===name),v={name,values:vals(),buyout:a.buyout??100,sales:a.sales};if(i>=0){if(!confirm('Перезаписать вариант спроса?'))return;variants[i]=v;}else{if(variants.length>=20){notify('Максимум 20 вариантов.');return;}variants.push(v);i=variants.length-1;}S.put(key,{variants});list();$('dVariants').value=i;notify('Сценарий спроса сохранён.');};
$('dLoad').onclick=()=>{let i=$('dVariants').value,v=variants[+i];if(i!==''&&v){mode='custom';commit({dailyDemand:copy(v.values),buyout:v.buyout,sales:v.sales},'Сценарий спроса загружен.');if($('f_sales'))$('f_sales').value=a.sales;}};
$('dDelete').onclick=()=>{let i=$('dVariants').value;if(i!==''&&variants[+i]&&confirm('Удалить сценарий спроса?')){variants.splice(+i,1);S.put(key,{variants});list();}};
for(const [id,event] of [['pZoom','change'],['pStart','input'],['pPrev','click'],['pNext','click'],['pSafety','change']])$(id).addEventListener(event,draw);
const prevRender=render;render=function(){prevRender();let s=state();if(!drag&&last&&keyState(s)!==keyState(last)){push(last);mode=s.dailyDemand?'custom':'flat';}last=s;draw();};last=state();if(a.dailyDemand)mode='custom';list();draw();
})();

