'use strict';
/* Standalone comparison model. No dependency on calculator settings or engines. */
const ComparisonModel = (() => {
  const YEAR = 365, MONTH = 30;
  // Ratio of actual realized revenue to COGS for the SAME sold goods.
  const realizationRatio = s => Number.isFinite(s.referenceCost) && s.referenceCost>0 && Number.isFinite(s.referenceRevenue) && s.referenceRevenue>0
    ? s.referenceRevenue/s.referenceCost : (s.realization||200)/100;
  const calculate = (s, days = YEAR, advanced = false, rate = 0) => {
    const capital = s.capital * 1e6;
    const working = capital * (advanced ? 1 - s.frozen / 100 : 1);
    // The base cycle already includes the ordinary payout lag.
    const early = s.payoutEnabled === true;
    const normalDays = Math.min(Math.max(0, s.payoutNormal || 0), Math.max(0, s.days-1));
    const fastDays = Math.max(0, s.payoutFast || 0);
    const savedDays = early ? normalDays-fastDays : 0;
    const effectiveDays = s.days-savedDays;
    const revenueRatio = realizationRatio(s);
    const feeRate = early ? (s.payoutFee || 0) : 0;
    const roiLoss = feeRate*revenueRatio;
    const netRoi = s.roi-roiLoss;
    const cost = working * days / effectiveDays;
    const revenue = cost*revenueRatio;
    const payoutFee = revenue*feeRate/100;
    const grossTradeProfit = cost*s.roi/100;
    const tradeProfit = grossTradeProfit-payoutFee;
    const fixed = (advanced ? s.fixed * 1000 : 0) * days / MONTH;
    const profit = tradeProfit - fixed;
    const capitalCost = capital * (advanced ? rate / 100 : 0) * days / YEAR;
    return {capital, working, cost, tradeProfit, fixed, profit, capitalCost,
      early, normalDays, fastDays, savedDays, effectiveDays, revenue, revenueRatio, feeRate, roiLoss, netRoi, payoutFee, grossTradeProfit,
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
      capital:bResult.netRoi>0 ? neededTradeProfit/(workingShare*bResult.netRoi/100*YEAR/bResult.effectiveDays) : null,
      roi:bResult.roiLoss+neededTradeProfit/bResult.cost*100,
      equalRoi:bResult.roiLoss+(aProfit+bResult.fixed)/bResult.cost*100,
      days:bResult.netRoi>0 ? bResult.working*bResult.netRoi/100*YEAR/neededTradeProfit : null
    };
  };
  const sensitivity = (s, days, advanced) => {
    const base=calculate(s,days,advanced);
    const minDays=base.early?1:5;
    const faster=base.tradeProfit*base.effectiveDays/Math.max(minDays,base.effectiveDays-5)-base.tradeProfit;
    return [
      calculate({...s,roi:s.roi+1},days,advanced).profit-base.profit,
      calculate({...s,roi:s.roi+5},days,advanced).profit-base.profit,
      faster,
      calculate({...s,capital:s.capital+1},days,advanced).profit-base.profit
    ];
  };
  const stress = (s,days,advanced) => [
    s, {...s,roi:s.roi-5}, {...s,days:s.days+10},
    {...s,roi:s.roi-5,days:s.days+10}
  ].map(x=>calculate(x,days,advanced).profit);
  const payoutComparison = (s,days=YEAR,advanced=false,rate=0) => {
    const ordinary=calculate({...s,payoutEnabled:false},days,advanced,rate);
    const early=calculate({...s,payoutEnabled:true},days,advanced,rate);
    const maxFee=s.roi*(1-early.effectiveDays/s.days)/early.revenueRatio;
    return {ordinary,early,delta:early.profit-ordinary.profit,maxFee};
  };
  return {calculate,thresholds,sensitivity,stress,payoutComparison,YEAR,MONTH};
})();
if (typeof module !== 'undefined') module.exports=ComparisonModel;
if (typeof document !== 'undefined') (() => {
  const $ = id => document.getElementById(id);
  const model = ComparisonModel;
  const {YEAR,MONTH} = model;
  const storageKey = 'ozon-roi-pro.company-comparison.v1';
  const defaults = () => ({
    a:{capital:1,roi:40,days:56,fixed:0,frozen:0,payoutEnabled:false,payoutNormal:14,payoutFast:1,payoutFee:1.5,referenceCost:1000000,referenceRevenue:2000000},
    b:{capital:10.5,roi:10,days:41,fixed:0,frozen:0,payoutEnabled:false,payoutNormal:14,payoutFast:1,payoutFee:1.5,referenceCost:1000000,referenceRevenue:2000000},
    advanced:false,rate:20,period:365,target:2
  });
  const specs = {
    capital:{label:'Вложенный капитал',min:0.5,max:50,step:0.5,unit:'млн ₽'},
    roi:{label:'ROI товара до ранней выплаты',min:1,max:100,step:1,unit:'%'},
    days:{label:'Полный цикл при обычной выплате',min:5,max:180,step:1,unit:'дн.'},
    payoutNormal:{label:'Обычный срок выплаты после реализации',min:0,max:179,step:1,unit:'дн.'},
    payoutFast:{label:'Срок ранней выплаты после реализации',min:0,max:180,step:1,unit:'дн.'},
    payoutFee:{label:'Комиссия от суммы реализации',min:0,max:20,step:0.1,unit:'%'},
    referenceCost:{label:'Себестоимость проданных товаров',min:0.01,max:1e12,step:0.01,unit:'₽'},
    referenceRevenue:{label:'Сумма реализации этих же товаров',min:0.01,max:1e12,step:0.01,unit:'₽'},
    fixed:{label:'Доп. постоянные расходы за 30 дней',min:0,max:1000,step:10,unit:'тыс. ₽'},
    frozen:{label:'Замороженный капитал',min:0,max:80,step:1,unit:'%'},
    rate:{label:'Стоимость капитала годовых',min:0,max:60,step:1,unit:'%'}
  };
  const normalize = (value,spec,fallback) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(spec.min,Math.min(spec.max,Number((Math.round((value-spec.min)/spec.step)*spec.step+spec.min).toFixed(6))));
  };
  const restore = () => {
    const d=defaults();
    try {
      const o=JSON.parse(localStorage.getItem(storageKey));
      if (!o || typeof o!=='object') return d;
      for(const side of ['a','b']) {
        for(const k of Object.keys(d[side])) {
          d[side][k]=k==='payoutEnabled'?o[side]?.[k]===true:normalize(o[side]?.[k],specs[k],d[side][k]);
        }
        // Migrate saved settings from the previous ratio-only version.
        if (typeof o[side]?.referenceCost!=='number' && typeof o[side]?.referenceRevenue!=='number' && Number.isFinite(o[side]?.realization) && o[side].realization>0) {
          d[side].referenceRevenue=normalize(d[side].referenceCost*o[side].realization/100,specs.referenceRevenue,d[side].referenceRevenue);
        }
        d[side].payoutNormal=Math.min(d[side].payoutNormal,d[side].days-1);
      }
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
  function write(side,k,v){
    if(side){
      state[side][k]=v;
      if(k==='days') state[side].payoutNormal=Math.min(state[side].payoutNormal, v-1);
    }else state[k]=v;
  }
  const limits=(side,k)=>k==='payoutNormal'?{...specs[k],max:state[side].days-1}:specs[k];
  const controls=[];
  function makeControl(container,side,k) {
    const sp=limits(side,k),id=(side||'common')+'-'+k, suffix=side?' (компания '+(side==='a'?'А':'Б')+')':'';
    const node=document.createElement('div');
    node.className='param';
    node.innerHTML='<div class="param-head"><label for="'+id+'-number">'+sp.label+'</label><div class="param-value"><input type="number" id="'+id+'-number" aria-label="'+sp.label+suffix+', '+sp.unit+'" min="'+sp.min+'" max="'+sp.max+'" step="'+sp.step+'"><span>'+sp.unit+'</span></div></div>'+
      '<input type="range" id="'+id+'-range" aria-label="'+sp.label+suffix+', '+sp.unit+'" min="'+sp.min+'" max="'+sp.max+'" step="'+sp.step+'"><div class="range-labels"><span>'+num(sp.min)+' '+sp.unit+'</span><span>'+num(sp.max)+' '+sp.unit+'</span></div>';
    $(container).append(node);
    const number=$(id+'-number'),range=$(id+'-range');
    const sync=()=>{number.value=range.value=read(side,k);};
    if(k==='payoutNormal') node.dataset.payoutNormal=side;
    controls.push(sync);
    range.addEventListener('input',()=>{write(side,k,Number(range.value));number.value=range.value;update();});
    number.addEventListener('input',()=>{if(number.value===''||!Number.isFinite(number.valueAsNumber))return;const v=normalize(number.valueAsNumber,limits(side,k),read(side,k));write(side,k,v);range.value=v;update();});
    number.addEventListener('change',()=>{sync();update();});
  }
  function makeAmountControl(container,side,k) {
    const sp=specs[k],id=side+'-'+k+'-number',node=document.createElement('div');
    node.className='reference-amount';
    const company=side==='a'?'А':'Б';
    node.innerHTML='<label for="'+id+'">'+sp.label+'</label><div class="reference-value"><input type="number" id="'+id+'" aria-label="'+sp.label+' (компания '+company+'), ₽" inputmode="decimal" min="'+sp.min+'" max="'+sp.max+'" step="'+sp.step+'"><span>₽</span></div>';
    $(container).append(node);
    const number=$(id);
    const sync=()=>{number.value=read(side,k);};
    controls.push(sync);
    number.addEventListener('input',()=>{if(number.value===''||!Number.isFinite(number.valueAsNumber))return;write(side,k,normalize(number.valueAsNumber,sp,read(side,k)));update();});
    number.addEventListener('change',()=>{sync();update();});
  }
  for(const [side,cap] of [['a','A'],['b','B']]){
    for(const k of ['capital','roi','days'])makeControl('inputs'+cap,side,k);
    $('inputs'+cap).insertAdjacentHTML('beforeend','<div class="annual-turns" id="turns'+cap+'"></div>');
    for(const k of ['payoutFee','payoutNormal','payoutFast'])makeControl('payoutFields'+cap,side,k);
    for(const k of ['referenceCost','referenceRevenue'])makeAmountControl('referenceFields'+cap,side,k);
    $('payoutEnabled'+cap).addEventListener('change',e=>{state[side].payoutEnabled=e.target.checked;update();});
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
      row('Капитал',num(state.b.capital)+' млн ₽',t.capital===null?'Не достижимо':num(t.capital/1e6)+' млн ₽',{bClass:t.capital!==null&&b.capital>=t.capital-1e-6?'positive':''})+
      row('Мин. ROI до ранней выплаты',pct(r),pct(t.roi),{bClass:r>=t.roi-1e-9?'positive':''})+
      row('Макс. фактический цикл',num(b.effectiveDays)+' дн.',t.days===null?'Не достижимо':num(t.days)+' дн.',{bClass:t.days!==null&&b.effectiveDays<=t.days+1e-9?'positive':''})+
      '</tbody></table></div><p class="footnote">Каждый порог рассчитан при неизменных остальных параметрах. ROI до комиссии, срок — фактический после учёта выплаты. Значения теоретические, в том числе за пределами бегунков.'+(t.capital===null?' При неположительном ROI после комиссии увеличение капитала или ускорение оборота не обеспечивает положительную целевую прибыль.':'')+'</p>'+
      '<div class="roi-scale" aria-hidden="true"><span class="low" style="left:0;width:'+equal+'%"></span><span class="mid" style="left:'+equal+'%;width:'+Math.max(0,goal-equal)+'%"></span><span class="marker" style="left:'+marker+'%"></span></div>'+
      '<div class="roi-legend"><span>Равенство: '+pct(t.equalRoi)+'</span><span>Цель: '+pct(t.roi)+'</span><span>Сейчас: '+pct(r)+'</span></div>'+
      '<p class="insight">'+(reserve>=-1e-9?'Цель достигнута. Запас снижения ROI: '+num(Math.max(0,reserve))+' п. п.':'До цели не хватает '+num(-reserve)+' п. п. ROI при текущих капитале и сроке оборота.')+'</p>');
  }
  function renderPayout(side,d,adv,rate) {
    const cap=side.toUpperCase(),s=state[side],enabled=s.payoutEnabled;
    $('payoutEnabled'+cap).checked=enabled;
    $('payoutSettings'+cap).hidden=!enabled;
    const n=$(side+'-payoutNormal-number'),r=$(''+side+'-payoutNormal-range'),max=s.days-1;
    if(Number(n.max)!==max){
      n.max=r.max=max;
      n.value=r.value=s.payoutNormal;
      r.parentElement.querySelector('.range-labels span:last-child').textContent=num(max)+' дн.';
    }
    const result=model.payoutComparison(s,d,adv,rate),x=result.early,y=result.ordinary;
    $('referenceSummary'+cap).textContent='Комиссия по указанным данным: '+rub(s.referenceRevenue*s.payoutFee/100)+' · снижение ROI: '+num(x.roiLoss)+' п. п.';
    $('payoutResult'+cap).innerHTML=enabled?'<div class="payout-pair"><div><small>Полный цикл</small><b>'+num(s.days)+' → '+num(x.effectiveDays)+' дн.</b></div><div><small>ROI товара</small><b>'+pct(s.roi)+' → '+pct(x.netRoi)+'</b></div></div>'+
      (x.savedDays<0?'<p class="warning">Срок ранней выплаты больше обычного: цикл удлиняется.</p>':'')+
      '<div class="scroll"><table class="comparison-table"><tbody>'+
      '<tr><td>Реализация за '+periodLabel()+'</td><td>'+rub(x.revenue)+'</td></tr>'+
      '<tr><td>Удержано за раннюю выплату</td><td class="negative">'+rub(x.payoutFee)+'</td></tr>'+
      '<tr><td>Прибыль без услуги</td><td>'+rub(y.profit)+'</td></tr>'+
      '<tr><td>Прибыль с услугой</td><td>'+rub(x.profit)+'</td></tr>'+
      '<tr class="emphasis"><td>Эффект услуги за '+periodLabel()+'</td><td class="'+color(result.delta)+'">'+sign(result.delta)+'</td></tr>'+
      '<tr><td>Предельная комиссия для равной прибыли</td><td>'+(result.maxFee>=0?pct(result.maxFee):'Нет выгодной ставки')+'</td></tr></tbody></table></div>'+
      '<p class="footnote">При достаточном спросе и неизменном ROI до комиссии. '+(result.delta>0.005?'Ускорение компенсирует расходы на выплату.':result.delta< -0.005?'Комиссия или задержка снижает прибыль.':'Прибыль не меняется.')+'</p>':'<p class="footnote">Услуга отключена. Используется обычный полный цикл и исходный ROI.</p>';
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
      $('turns'+cap).textContent=(result.early?'Фактический цикл: '+num(result.effectiveDays)+' дн. · ROI после комиссии: '+pct(result.netRoi)+' · ':'')+num(YEAR/result.effectiveDays)+' оборотов в год';
      renderPayout(side,d,adv,rate);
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
      row('Фактический полный цикл',num(A.effectiveDays)+' дн.',num(B.effectiveDays)+' дн.'),
      row('ROI товара после комиссии ранней выплаты',pct(A.netRoi),pct(B.netRoi)),
      ...(A.early||B.early?[
        row('Комиссия ранней выплаты за 30 дней',rub(AM.payoutFee),rub(BM.payoutFee)),
        row('Комиссия ранней выплаты за год',rub(A.payoutFee),rub(B.payoutFee))
      ]:[]),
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
    set('sensitivity',['ROI до комиссии выше на 1 п. п.','ROI до комиссии выше на 5 п. п.','Фактический оборот быстрее на 5 дней','Капитал больше на 1 млн ₽'].map((l,i)=>row(l,sign(SA[i]),sign(SB[i]),{aClass:color(SA[i]),bClass:color(SB[i])})).join(''));
    $('stressCaption').textContent='Прибыль за '+label+' при ухудшении условий.';
    const XA=model.stress(state.a,d,adv),XB=model.stress(state.b,d,adv);
    set('stressTest',['Текущий сценарий','ROI до комиссии ниже на 5 п. п.','Оборот медленнее на 10 дней','Оба фактора одновременно'].map((l,i)=>row(l,rub(XA[i]),rub(XB[i]),{emphasis:i===0,aClass:color(XA[i]),bClass:color(XB[i])})).join(''));
    if(adv)set('economicMetrics',[
      row('Прибыль от торговли до ранней выплаты',rub(A.grossTradeProfit),rub(B.grossTradeProfit)),
      row('Комиссия ранней выплаты',rub(A.payoutFee),rub(B.payoutFee)),
      row('Прибыль от торговли после комиссии',rub(A.tradeProfit),rub(B.tradeProfit)),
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