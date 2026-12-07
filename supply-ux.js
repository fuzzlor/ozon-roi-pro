/* Guided supply workflow and explicit application of demand-driven proposals. */
(function(){
'use strict';
const key='ozon-pro-supply-ui-v06';
let advanced=false;
try{advanced=localStorage.getItem(key)==='advanced';}catch{}
function selectView(view){
 const ids={table:['sTableView','pExact'],gantt:['sGanttView','sGanttPanel'],volume:['sVolumeView','sVolumePanel']};
 for(const [k,[button,panel]] of Object.entries(ids)){
  $(button).setAttribute('aria-pressed',String(k===view));$(panel).hidden=k!==view;
 }
}
function setMode(value){
 advanced=value;
 $('sSimple').setAttribute('aria-pressed',String(!value));$('sAdvanced').setAttribute('aria-pressed',String(value));
 document.querySelectorAll('#supply [data-advanced]').forEach(el=>el.hidden=!value);
 $('sModeHint').textContent=value?'Все инструменты: шаблоны спроса, акции, сравнение и недельные поставки.':'Основные настройки, дневной график, календарь и результат. Для акций, сценариев и планирования по неделям включи расширенный режим.';
 try{localStorage.setItem(key,value?'advanced':'simple');}catch{}
}
$('sSimple').onclick=()=>setMode(false);$('sAdvanced').onclick=()=>setMode(true);
$('sTableView').onclick=()=>selectView('table');$('sGanttView').onclick=()=>selectView('gantt');$('sVolumeView').onclick=()=>selectView('volume');
const date=d=>F.dateLabel(a,d).split('-').reverse().join('.');
function context(){
 const profile=a.dailyDemand?'настроен по дням':'равномерный план из «Рынка»';
 $('sContext').textContent='Старт: '+date(1)+' · Прогноз: '+a.horizon+' дней · Товар на старте: '+num(a.initialStock)+' шт. · Свободные деньги: '+rub(a.capital)+' · Спрос: '+profile+'.';
 planPreview();
 const d=Number($('dDay').value)||1;
 $('dSelectedDate').textContent='Дата: '+date(d);
 const match=$('pRangeLabel').textContent.match(/Дни (\d+)–(\d+)/);
 if(match){let lo=+match[1],hi=+match[2];$('pRangeLabel').textContent='Дни '+lo+'–'+hi+' / '+Math.max(a.horizon,...orders.map(o=>o.arrival))+' · '+date(lo)+' — '+date(hi);}
 $('orderRows').querySelectorAll('input[data-key=order],input[data-key=arrival]').forEach(el=>{
  let label=el.parentElement.querySelector('.s-order-date');
  if(!label){label=document.createElement('small');label.className='s-order-date';el.after(label);}
  const o=orders[+el.dataset.index];if(o)label.textContent=date(o[el.dataset.key]);
 });
}
let proposal=[];
function planPreview(){
 const demandMode=a.planMode!=='fixed',safety=Number($('pSafety').value)||0;
 $('sPlanSafety').value=safety;$('sPlanSafetyWrap').hidden=!demandMode;
 document.querySelector('[data-field="qty"]').hidden=demandMode;
 proposal=demandMode?F.planDemand(a,a.interval,a.lead,safety):F.plan(a,a.qty,a.interval,a.lead);
 const sum=xs=>xs.reduce((n,o)=>n+o.qty,0),total=sum(proposal),currentTotal=sum(orders),cost=F.unit(a).cost;
 const predicted=F.simulate({...a,funding:'unlimited'},proposal,true),first=proposal.find(o=>o.arrival<=a.horizon);
 const same=JSON.stringify(proposal)===JSON.stringify(orders);
 const demand=predicted.rows.reduce((n,r)=>n+r.demand,0);
 let hint=demandMode?'Расчёт учитывает стартовый товар и выкуп. Если запас уже достаточен, новая поставка не нужна. Резерв считается по будущим заказам и не выходит за горизонт прогноза.':'Все партии одинакового размера, независимо от спроса.';
 if(demandMode&&predicted.lost)hint+=' До первой возможной приёмки не хватит товара на '+num(predicted.lost)+' заказов: нужны стартовые остатки или меньший срок доставки.';
 if(demandMode&&!proposal.length&&!predicted.lost)hint+=' Новые поставки не нужны.';
 if(!demandMode&&predicted.lost)hint+=' В этом варианте не хватит товара на '+num(predicted.lost)+' заказов.';
 $('sPlanExample').textContent=hint;
 $('generate').textContent=same?'План уже соответствует предложению':'Применить план поставок';
 $('generate').disabled=same;
 const totals=[['Заказов по прогнозу',num(demand)+' шт.'],['Предлагаемые закупки',num(total)+' шт.'],['Количество партий',num(proposal.length)],['Стоимость закупок',rub(total*cost)]];
 const cards='<div class="p-kpis">'+totals.map(([label,value])=>'<div class="p-kpi"><small>'+label+'</small><b>'+value+'</b></div>').join('')+'</div>';
 const grouped=proposal.reduce((m,o)=>{const v=m.get(o.arrival)||{...o,qty:0};v.qty+=o.qty;m.set(o.arrival,v);return m;},new Map());
 const rows=[...grouped.values()].map(o=>{
   const end=Math.min(a.horizon,o.arrival+a.interval-1),q=predicted.rows.filter(r=>r.day>=o.arrival&&r.day<=end).reduce((n,r)=>n+r.demand,0);
   const last=predicted.rows[end-1];
   return [date(o.order),date(o.arrival),num(o.qty)+' шт.',o.arrival<=a.horizon?num(q)+' шт.':'—',last?num(last.stock)+' шт.':'—',rub(o.qty*cost)];
 });
 const late=proposal.filter(o=>o.arrival>a.horizon).length;
 const headers=['Оплата','Приёмка','Привезти','Заказы до следующей возможной приёмки','Остаток перед следующей возможной приёмкой','Стоимость'];
 $('sPlanPreview').innerHTML='<h3>'+ (same?'Текущий календарь соответствует расчёту':'Предложение по поставкам (ещё не применено)')+'</h3>'+cards+
 '<p>В текущем календаре: '+num(orders.length)+' партий / '+num(currentTotal)+' шт. · Разница нового плана: '+(total-currentTotal>0?'+':'')+num(total-currentTotal)+' шт.</p>'+
 (first?'<p>Первая приёмка: <b>'+date(first.arrival)+'</b>. Остаток на конец прогноза при выполнении плана: <b>'+num(predicted.stock)+' шт.</b></p>':'')+
 (rows.length?tbl(rows.slice(0,6),headers):'<p>Нет партий в предложении.</p>')+
 (grouped.size>6?'<details><summary>Оставшиеся даты поставок ('+(grouped.size-6)+')</summary>'+tbl(rows.slice(6),headers)+'</details>':'')+
 (late?'<p>Часть фиксированных партий поступит после окончания прогноза.</p>':'')+
 '<p class="s-caption">Предложение рассчитывается при условии оплаты всех партий. Хватит ли свободных денег, покажет шаг 5 после применения.</p>';
}
$('sPlanSafety').addEventListener('change',e=>{
 if(!e.target.validity.valid||e.target.value===''){$('sPlanSafety').value=$('pSafety').value;return;}
 $('pSafety').value=e.target.value;$('pSafety').dispatchEvent(new Event('change',{bubbles:true}));
});
function lockHint(){
 $('dLockHint').textContent=$('dLock').checked?'Общий объём сохранится. Например, если из плана 2 000 заказов добавить 100 на один день, остальные дни суммарно потеряют 100.':'Общий объём изменится. Если добавить 100 заказов на один день, план за 30 дней вырастет на 100.';
}
$('dLock').addEventListener('change',lockHint);
function report(){
 if(!current)return;
 const r=current, safety=Number($('pSafety').value)||0, relevant=r.rows.filter(z=>z.day<a.horizon);
 const firstLow=safety?relevant.find(z=>{const c=F.coverage(a,z.day,z.stock);return !c.bounded&&c.days<safety;}):null;
 $('sStockNotice').textContent=firstLow?'Первый день, когда запас ниже желаемого: '+date(firstLow.day)+' (день '+firstLow.day+'). Осталось '+num(firstLow.stock)+' шт., хватит примерно на '+num(F.coverage(a,firstLow.day,firstLow.stock).days,1)+' дн.':safety?'В пределах доступных данных запас не опускается ниже выбранного ориентира.':'Желаемый запас не задан. Обеспеченность рассчитывается без новых поставок.';
 const full=F.simulate({...a,capital:0,funding:'unlimited'},orders,true), gap=Math.max(0,full.needed-a.capital);
 const el=$('sFundingNotice');el.className=gap>0.005||r.lost?'s-alert s-warn':'s-alert s-good';
 let msg=gap>0.005?'Для оплаты всех запланированных партий не хватает '+rub(gap)+'. '+(a.funding==='limited'?'В текущем режиме пропущено партий: '+r.rejected.length+'.':'Прогноз прибыли и продаж условный: предполагается, что вся нехватка финансируется.')+' Рассмотри перенос закупки, меньшую партию, дополнительный капитал или другой график выплат.':'По заданному плану дополнительное финансирование не требуется.';
 const cashDay=r.rows.find(z=>z.cash<0);if(cashDay)msg+=' Первый отрицательный остаток на конец дня: '+date(cashDay.day)+'.';else if(r.rejected.length)msg+=' Первая неоплаченная партия: '+date(r.rejected[0].day)+'.';
 if(r.lost){const first=r.rows.find(z=>z.lost);msg+=' Не хватило товара для '+num(r.lost)+' заказов ('+r.oos+' дн.). Первый дефицит: '+date(first.day)+'.';}else msg+=' Дефицита товара по текущему прогнозу нет.';
 el.textContent=msg;
}
function previewAdd(){
 const o=Number($('sAddOrder').value),t=Number($('sAddArrival').value),q=Number($('sAddQty').value);
 $('sAddArrival').min=Math.max(1,o||1);
 $('sAddPreview').textContent=Number.isInteger(o)&&o>=1&&o<=365&&Number.isInteger(t)&&t>=o&&t<=730&&Number.isInteger(q)&&q>0&&q<=1e7?'Оплата '+date(o)+' · поступление '+date(t)+' · стоимость '+rub(q*F.unit(a).cost)+'.':'Проверь дни и количество. Приёмка не может быть раньше оплаты.';
}
$('add').onclick=()=>{
 const d=Math.min(a.horizon,Math.max(1,Number($('dDay').value)||1));
 $('sAddOrder').value=d;$('sAddArrival').value=d+a.lead;$('sAddQty').value=proposal.find(o=>o.arrival===d+a.lead)?.qty??(a.planMode==='fixed'?a.qty:Math.max(1,Math.min(1e7,Array.from({length:Math.max(0,Math.min(a.interval,a.horizon-d-a.lead+1))},(_,i)=>F.demandAt(a,d+a.lead+i)).reduce((n,q)=>n+q,0))));$('sAddForm').hidden=false;previewAdd();$('sAddOrder').focus();
};
$('sCancelAdd').onclick=()=>{$('sAddForm').hidden=true;$('add').focus();};
$('sAddForm').addEventListener('input',previewAdd);
$('sAddForm').onsubmit=e=>{
 e.preventDefault();
 const o={order:Number($('sAddOrder').value),arrival:Number($('sAddArrival').value),qty:Number($('sAddQty').value)};
 try{orders=validState({a,orders:[...orders,o]}).orders;orderForm();refresh();selectView('table');$('sAddForm').hidden=true;$('pStatus').textContent='Партия добавлена: '+date(o.arrival)+', '+num(o.qty)+' шт.';$('add').focus();}catch(err){$('sAddPreview').textContent='Не удалось добавить партию: '+err.message;}
};
$('generate').onclick=()=>{
 if(orders.length&&!confirm('Заменить текущий календарь предложенным планом? Ручные изменения можно вернуть кнопкой «Отменить» в шаге 3.'))return;
 try{orders=validState({a,orders:proposal}).orders;orderForm();refresh();$('pStatus').textContent='План применён: '+orders.length+' партий.';selectView('table');}catch(err){$('pStatus').textContent='Не удалось применить график: '+err.message;}
};
const previous=render;render=function(){previous();context();lockHint();report();if(!$('sAddForm').hidden)previewAdd();};
for(const [id,event] of [['pStart','input'],['pZoom','change'],['pPrev','click'],['pNext','click'],['dDay','change']])$(id).addEventListener(event,context);
$('pSafety').addEventListener('change',()=>{report();planPreview();});
setMode(advanced);selectView('table');context();lockHint();report();
})();
