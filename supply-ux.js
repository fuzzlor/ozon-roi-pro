/* Presentation and workflow only. Existing financial engine, orders and scenario storage are unchanged. */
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
 $('sPlanExample').textContent='Пример первой закупки: '+num(a.qty)+' шт. за '+rub(a.qty*F.unit(a).cost)+' · оплата '+date(1)+' · товар доступен '+date(1+a.lead)+'.';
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
 $('sAddOrder').value=d;$('sAddArrival').value=d+a.lead;$('sAddQty').value=a.qty;$('sAddForm').hidden=false;previewAdd();$('sAddOrder').focus();
};
$('sCancelAdd').onclick=()=>{$('sAddForm').hidden=true;$('add').focus();};
$('sAddForm').addEventListener('input',previewAdd);
$('sAddForm').onsubmit=e=>{
 e.preventDefault();
 const o={order:Number($('sAddOrder').value),arrival:Number($('sAddArrival').value),qty:Number($('sAddQty').value)};
 try{orders=validState({a,orders:[...orders,o]}).orders;orderForm();refresh();selectView('table');$('sAddForm').hidden=true;$('pStatus').textContent='Партия добавлена: '+date(o.arrival)+', '+num(o.qty)+' шт.';$('add').focus();}catch(err){$('sAddPreview').textContent='Не удалось добавить партию: '+err.message;}
};
$('generate').onclick=()=>{
 if(orders.length&&!confirm('Заменить весь календарь регулярными закупками? Ручные изменения можно вернуть кнопкой «Отменить» в шаге 3.'))return;
 orders=F.plan(a,a.qty,a.interval,a.lead);orderForm();refresh();$('pStatus').textContent='Создано партий: '+orders.length+'.';selectView('table');
};
const previous=render;render=function(){previous();context();lockHint();report();if(!$('sAddForm').hidden)previewAdd();};
for(const [id,event] of [['pStart','input'],['pZoom','change'],['pPrev','click'],['pNext','click'],['dDay','change']])$(id).addEventListener(event,context);
$('pSafety').addEventListener('change',report);
setMode(advanced);selectView('table');context();lockHint();report();
})();
