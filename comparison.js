'use strict';
/* Standalone comparison model. No dependency on calculator settings or engines. */
const ComparisonModel = (() => {
  const YEAR = 365, MONTH = 30;
  const calculate = (s, days = YEAR, advanced = false, rate = 0) => {
    const capital = s.capital * 1e6;
    const working = capital * (advanced ? 1 - s.frozen / 100 : 1);
    const cost = working * days / s.days;
    const tradeProfit = cost * s.roi / 100;
    const fixed = (advanced ? s.fixed * 1000 : 0) * days / MONTH;
    const profit = tradeProfit - fixed;
    const capitalCost = capital * (advanced ? rate / 100 : 0) * days / YEAR;
    return {capital, working, cost, tradeProfit, fixed, profit, capitalCost,
      economic:profit-capitalCost, returnRate:profit/capital*100,
      payback:profit>0?capital/profit*days:null};
  };
  const thresholds = (a,b,target,advanced=false) => {
    const aProfit = calculate(a,YEAR,advanced).profit;
    if (aProfit <= 0) return null;
    const targetProfit = aProfit * target;
    const bResult = calculate(b,YEAR,advanced);
    const neededTradeProfit = targetProfit + bResult.fixed;
    const workingShare = bResult.working / bResult.capital;
    return {
      targetProfit,
      capital:neededTradeProfit/(workingShare*b.roi/100*YEAR/b.days),
      roi:neededTradeProfit/bResult.cost*100,
      equalRoi:(aProfit+bResult.fixed)/bResult.cost*100,
      days:bResult.working*b.roi/100*YEAR/neededTradeProfit
    };
  };
  const sensitivity = (s, days, advanced) => {
    const base=calculate(s,days,advanced).profit;
    return [
      {...s,roi:s.roi+1}, {...s,roi:s.roi+5},
      {...s,days:Math.max(5,s.days-5)}, {...s,capital:s.capital+1}
    ].map(x=>calculate(x,days,advanced).profit-base);
  };
  const stress = (s,days,advanced) => [
    s, {...s,roi:s.roi-5}, {...s,days:s.days+10},
    {...s,roi:s.roi-5,days:s.days+10}
  ].map(x=>calculate(x,days,advanced).profit);
  return {calculate,thresholds,sensitivity,stress,YEAR,MONTH};
})();
if (typeof module !== 'undefined') module.exports=ComparisonModel;
if (typeof document !== 'undefined') (() => {
  const $ = id => document.getElementById(id);
  const model = ComparisonModel;
  const {YEAR,MONTH} = model;
  const storageKey = 'ozon-roi-pro.company-comparison.v1';
  const defaults = () => ({
    a:{capital:1,roi:40,days:56,fixed:0,frozen:0},
    b:{capital:10.5,roi:10,days:41,fixed:0,frozen:0},
    advanced:false,rate:20,period:365,target:2
  });
  const specs = {
    capital:{label:'Вложенный капитал',min:0.5,max:50,step:0.5,unit:'млн ₽'},
    roi:{label:'ROI реализованного товара',min:1,max:100,step:1,unit:'%'},
    days:{label:'Период оборачиваемости',min:5,max:180,step:1,unit:'дн.'},
    fixed:{label:'Доп. постоянные расходы за 30 дней',min:0,max:1000,step:10,unit:'тыс. ₽'},
    frozen:{label:'Замороженный капитал',min:0,max:80,step:1,unit:'%'},
    rate:{label:'Стоимость капитала годовых',min:0,max:60,step:1,unit:'%'}
  };
  const normalize = (value,spec,fallback) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(spec.min,Math.min(spec.max,Math.round((value-spec.min)/spec.step)*spec.step+spec.min));
  };
  const restore = () => {
    const d=defaults();
    try {
      const o=JSON.parse(localStorage.getItem(storageKey));
      if (!o || typeof o!=='object') return d;
      for(const side of ['a','b']) for(const k of Object.keys(d[side])) d[side][k]=normalize(o[side]?.[k],specs[k],d[side][k]);
      d.advanced=o.advanced===true;
      d.rate=normalize(o.rate,specs.rate,d.rate);
      if([30,365].includes(o.period)) d.period=o.period;
      if([1,1.5,2,3,5].includes(o.target)) d.target=o.target;
    } catch {}
    return d;
  };
  let state=restore();
  const persist=()=>{try{localStorage.setItem(storageKey,JSON.stringify(state));}catch{}};
  const num=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d}):'—';
  const rub=n=>Number.isFinite(n)?num(n,0)+' ₽':'—';
  const pct=n=>Number.isFinite(n)?num(n)+'%':'—';
  const sign=(n,formatter=rub)=>Number.isFinite(n)?(n>0?'+':'')+formatter(n):'—';
  const color=n=>n<0?'negative':n>0?'positive':'';
  const set=(id,html)=>{$(id).innerHTML=html;};
  const periodLabel=()=>state.period===YEAR?'год':'30 дней';
  const read=(side,k)=>side?state[side][k]:state[k];
  function write(side,k,v){if(side)state[side][k]=v;else state[k]=v;}
  const controls=[];
  function makeControl(container,side,k) {
    const sp=specs[k],id=(side||'common')+'-'+k, suffix=side?' (компания '+(side==='a'?'А':'Б')+')':'';
    const node=document.createElement('div');
    node.className='param';
    node.innerHTML='<div class="param-head"><label for="'+id+'-number">'+sp.label+'</label><div class="param-value"><input type="number" id="'+id+'-number" aria-label="'+sp.label+suffix+', '+sp.unit+'" min="'+sp.min+'" max="'+sp.max+'" step="'+sp.step+'"><span>'+sp.unit+'</span></div></div>'+
      '<input type="range" id="'+id+'-range" aria-label="'+sp.label+suffix+', '+sp.unit+'" min="'+sp.min+'" max="'+sp.max+'" step="'+sp.step+'"><div class="range-labels"><span>'+num(sp.min)+' '+sp.unit+'</span><span>'+num(sp.max)+' '+sp.unit+'</span></div>';
    $(container).append(node);
    const number=$(id+'-number'),range=$(id+'-range');
    const sync=()=>{number.value=range.value=read(side,k);};
    controls.push(sync);
    range.addEventListener('input',()=>{write(side,k,Number(range.value));number.value=range.value;update();});
    number.addEventListener('input',()=>{if(number.value===''||!Number.isFinite(number.valueAsNumber))return;const v=normalize(number.valueAsNumber,sp,read(side,k));write(side,k,v);range.value=v;update();});
    number.addEventListener('change',()=>{sync();update();});
  }
  for(const [side,cap] of [['a','A'],['b','B']]){
    for(const k of ['capital','roi','days'])makeControl('inputs'+cap,side,k);
    $('inputs'+cap).insertAdjacentHTML('beforeend','<div class="annual-turns" id="turns'+cap+'"></div>');
    for(const k of ['fixed','frozen'])makeControl('advanced'+cap,side,k);
    $('advanced'+cap).insertAdjacentHTML('beforeend','<div class="annual-turns" id="working'+cap+'"></div>');
  }
  makeControl('commonAdvanced',null,'rate');
  function row(label,a,b,opts={}){
    return '<tr class="'+(opts.emphasis?'emphasis':'')+'"><td>'+label+'</td><td class="'+(opts.aClass||'')+'">'+a+'</td><td class="'+(opts.bClass||'')+'">'+b+'</td></tr>';
  }
  function chart(id,a,b){
    const lo=Math.min(0,a,b),hi=Math.max(0,a,b),span=hi-lo||1,zero=(0-lo)/span*100;
    set(id,[['А',a,'var(--a)'],['Б',b,'var(--b)']].map(([label,v,hue])=>{
      const left=(Math.min(0,v)-lo)/span*100, width=Math.abs(v)/span*100;
      return '<div class="comparison-bar-row"><span>Компания '+label+'</span><b class="'+color(v)+'">'+rub(v)+'</b></div><div class="bar-track" aria-hidden="true"><span class="zero-line" style="left:'+zero+'%"></span><i style="left:'+left+'%;width:'+width+'%;background:'+(v<0?'var(--red)':hue)+'"></i></div>';
    }).join(''));
  }
  function kpi(label,value,cls='',subtitle=''){
    return '<div class="kpi '+cls+'"><small>'+label+'</small><b>'+value+'</b>'+(subtitle?'<small>'+subtitle+'</small>':'')+'</div>';
  }
  function renderThreshold(a,b){
    const t=model.thresholds(state.a,state.b,state.target,state.advanced);
    if(!t){set('thresholdResults','<p class="warning">Для расчёта относительных целей прибыль компании А должна быть положительной.</p>');return;}
    const r=state.b.roi,max=Math.max(r,t.roi,t.equalRoi)*1.12;
    const percent=x=>Math.max(0,Math.min(100,x/max*100));
    const equal=percent(t.equalRoi),goal=percent(t.roi),marker=percent(r);
    const isReached=b.profit>=t.targetProfit-1e-6;
    const reserve=r-t.roi;
    set('thresholdResults','<small>Целевая годовая прибыль компании Б</small><div class="target-profit '+(isReached?'positive':'')+'">'+rub(t.targetProfit)+'</div>'+
      '<div class="scroll"><table class="comparison-table threshold-table"><thead><tr><th>Параметр Б</th><th>Сейчас</th><th>Необходимо</th></tr></thead><tbody>'+
      row('Капитал',num(state.b.capital)+' млн ₽',num(t.capital/1e6)+' млн ₽',{bClass:b.capital>=t.capital-1e-6?'positive':''})+
      row('Минимальный ROI',pct(r),pct(t.roi),{bClass:r>=t.roi-1e-9?'positive':''})+
      row('Макс. срок оборота',num(state.b.days)+' дн.',num(t.days)+' дн.',{bClass:state.b.days<=t.days+1e-9?'positive':''})+
      '</tbody></table></div><p class="footnote">Каждый порог рассчитан при неизменных остальных параметрах. Это теоретические значения, в том числе за пределами бегунков.</p>'+
      '<div class="roi-scale" aria-hidden="true"><span class="low" style="left:0;width:'+equal+'%"></span><span class="mid" style="left:'+equal+'%;width:'+Math.max(0,goal-equal)+'%"></span><span class="marker" style="left:'+marker+'%"></span></div>'+
      '<div class="roi-legend"><span>Равенство: '+pct(t.equalRoi)+'</span><span>Цель: '+pct(t.roi)+'</span><span>Сейчас: '+pct(r)+'</span></div>'+
      '<p class="insight">'+(reserve>=-1e-9?'Цель достигнута. Запас снижения ROI: '+num(Math.max(0,reserve))+' п. п.':'До цели не хватает '+num(-reserve)+' п. п. ROI при текущих капитале и сроке оборота.')+'</p>');
  }
  function render(){
    const adv=state.advanced, rate=state.rate,d=state.period, label=periodLabel();
    const A=model.calculate(state.a,YEAR,adv,rate),B=model.calculate(state.b,YEAR,adv,rate);
    const AM=model.calculate(state.a,MONTH,adv,rate),BM=model.calculate(state.b,MONTH,adv,rate);
    const AP=d===YEAR?A:AM,BP=d===YEAR?B:BM;
    $('advancedEnabled').checked=adv;$('advancedFields').disabled=!adv;
    $('economicCard').hidden=!adv;
    for(const side of ['a','b']){
      const cap=side.toUpperCase(),s=state[side],result=side==='a'?A:B;
      $('turns'+cap).textContent=num(YEAR/s.days)+' оборотов в год';
      $('working'+cap).textContent='Работающий капитал: '+rub(result.working);
    }
    document.querySelectorAll('[data-period]').forEach(e=>e.setAttribute('aria-pressed',String(Number(e.dataset.period)===d)));
    document.querySelectorAll('[data-target]').forEach(e=>e.setAttribute('aria-pressed',String(Number(e.dataset.target)===state.target)));
    const ratio=AP.profit>0&&BP.profit>=0?BP.profit/AP.profit:null;
    const difference=BP.profit-AP.profit;
    set('summaryCards',kpi('Прибыль А · '+label,rub(AP.profit),'company-a '+color(AP.profit), 'Доходность капитала: '+pct(AP.returnRate))+
      kpi('Прибыль Б · '+label,rub(BP.profit),'company-b '+color(BP.profit),'Доходность капитала: '+pct(BP.returnRate))+
      kpi('Разница Б − А',sign(difference),color(difference))+
      kpi('Отношение прибыли Б / А',ratio===null?'—':num(ratio)+'×'));
    $('profitChartTitle').textContent='Прибыль за '+label;
    chart('profitBars',AP.profit,BP.profit);
    const leader=difference>1e-6?'Компания Б зарабатывает на '+rub(difference)+' больше компании А.':difference< -1e-6?'Компания А зарабатывает на '+rub(-difference)+' больше компании Б.':'Абсолютная прибыль компаний одинакова.';
    const effective=BP.returnRate>AP.returnRate+1e-9?'Б':AP.returnRate>BP.returnRate+1e-9?'А':null;
    $('profitInsight').textContent=leader+' '+(effective?'По доходности каждого вложенного рубля лидирует компания '+effective+'.':'Доходность вложенного капитала одинакова.');
    set('metrics',[
      row('Себестоимость продаж за 30 дней',rub(AM.cost),rub(BM.cost)),
      row('Себестоимость продаж за год',rub(A.cost),rub(B.cost)),
      row('Прибыль за 30 дней',rub(AM.profit),rub(BM.profit),{aClass:color(AM.profit),bClass:color(BM.profit)}),
      row('Прибыль за год',rub(A.profit),rub(B.profit),{emphasis:true,aClass:color(A.profit),bClass:color(B.profit)}),
      row('Доходность капитала за 30 дней',pct(AM.returnRate),pct(BM.returnRate)),
      row('Доходность капитала за год',pct(A.returnRate),pct(B.returnRate),{emphasis:true}),
      row('Прибыль на 1 млн ₽ за 30 дней',rub(AM.profit/A.capital*1e6),rub(BM.profit/B.capital*1e6)),
      row('Прибыль на 1 млн ₽ за год',rub(A.profit/A.capital*1e6),rub(B.profit/B.capital*1e6)),
      row('Окупаемость капитала прибылью',A.payback===null?'Не окупается':num(A.payback,1)+' дн.',B.payback===null?'Не окупается':num(B.payback,1)+' дн.')
    ].join(''));
    $('capitalChartPeriod').textContent='За '+label;
    chart('capitalBars',AP.profit/A.capital*1e6,BP.profit/B.capital*1e6);
    renderThreshold(A,B);
    const delta=B.capital-A.capital;
    const box=(label,value)=>'<div><small>'+label+'</small><b>'+value+'</b></div>';
    set('deltaMetrics',box('Капитал Б − А',sign(delta))+box('Годовая прибыль Б − А',sign(B.profit-A.profit))+
      box('Доходность разницы за 30 дней',delta>0?pct((BM.profit-AM.profit)/delta*100):'—')+
      box('Доходность разницы за год',delta>0?pct((B.profit-A.profit)/delta*100):'—')+
      (delta<=0?'<p class="footnote">Для оценки дополнительных вложений капитал Б должен быть выше капитала А.</p>':''));
    $('sensitivityCaption').textContent='Прирост прибыли за '+label+' при улучшении одного параметра.';
    const SA=model.sensitivity(state.a,d,adv),SB=model.sensitivity(state.b,d,adv);
    set('sensitivity',['ROI выше на 1 п. п.','ROI выше на 5 п. п.','Оборот быстрее на 5 дней','Капитал больше на 1 млн ₽'].map((l,i)=>row(l,sign(SA[i]),sign(SB[i]),{aClass:color(SA[i]),bClass:color(SB[i])})).join(''));
    $('stressCaption').textContent='Прибыль за '+label+' при ухудшении условий.';
    const XA=model.stress(state.a,d,adv),XB=model.stress(state.b,d,adv);
    set('stressTest',['Текущий сценарий','ROI ниже на 5 п. п.','Оборот медленнее на 10 дней','Оба фактора одновременно'].map((l,i)=>row(l,rub(XA[i]),rub(XB[i]),{emphasis:i===0,aClass:color(XA[i]),bClass:color(XB[i])})).join(''));
    if(adv)set('economicMetrics',[
      row('Прибыль от торговли',rub(A.tradeProfit),rub(B.tradeProfit)),
      row('Доп. постоянные расходы',rub(A.fixed),rub(B.fixed)),
      row('Прибыль после расходов',rub(A.profit),rub(B.profit)),
      row('Стоимость капитала',rub(A.capitalCost),rub(B.capitalCost)),
      row('Экономическая прибыль',rub(A.economic),rub(B.economic),{emphasis:true,aClass:color(A.economic),bClass:color(B.economic)}),
      row('Экономическая доходность',pct(A.economic/A.capital*100),pct(B.economic/B.capital*100))
    ].join(''));
  }
  function update(){render();persist();}
  $('advancedEnabled').addEventListener('change',e=>{state.advanced=e.target.checked;update();});
  document.querySelectorAll('[data-period]').forEach(e=>e.addEventListener('click',()=>{state.period=Number(e.dataset.period);update();}));
  document.querySelectorAll('[data-target]').forEach(e=>e.addEventListener('click',()=>{state.target=Number(e.dataset.target);update();}));
  $('resetComparison').addEventListener('click',()=>{state=defaults();controls.forEach(sync=>sync());$('advancedDetails').open=false;update();});
  controls.forEach(sync=>sync());$('advancedDetails').open=state.advanced;
  render();
})();