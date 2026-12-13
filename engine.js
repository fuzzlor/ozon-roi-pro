/* Daily financial simulation. All values are rubles; dates are day indices starting at 1. */
(function(root){
'use strict';
function unit(a){
 const discount=a.price*a.discount/100, real=a.price-discount, commission=a.price*a.commission/100, acquiring=a.price*a.acquiring/100, ads=a.price*a.drr/100, nominal=commission+acquiring+ads+a.logistics, credit=Math.min(discount,nominal*a.eligible/100), premium=discount-credit, actual=nominal-credit, vatBase=real+(a.premiumVat?premium:0), vat=vatBase*a.vat/(100+a.vat), payout=real+premium-actual, cost=a.cost+(a.extra||0), before=payout-cost, taxBase=before-vat, tax=Math.max(0,taxBase*a.usn/100,a.minTax?Math.max(0,real+premium-vat)*.01:0), profit=taxBase-tax;
 return {discount,real,commission,acquiring,ads,nominal,credit,premium,actual,vatBase,vat,payout,cost,before,taxBase,tax,profit};
}
// Ozon tariffs: flexible schedule from 2026-08-28, deferral from 2026-09-28.
const rates={daily:[4.99,3.74],week0:[3.89,2.91],week1:[2.59,1.94],week2:[1.29,.97],standard:[0,0],deferred:[0,0],oneoff:[4.49,3.39]};
const discounts={14:.22,28:.44,42:.70,56:1,84:1.5,112:2,168:3};
const DAY=86400000;
function dateAt(a,d){return new Date(Date.parse((a.startDate||'2026-12-07')+'T00:00:00Z')+(d-1)*DAY);}
function dateLabel(a,d){return dateAt(a,d).toISOString().slice(0,10);}
function workday(a,d){while([0,6].includes(dateAt(a,d).getUTCDay())||(a.holidays||'').split(/[,\s]+/).includes(dateLabel(a,d)))d++;return d;}
function payoutConfig(a,selected=true){
 const mode=a.payoutMode||'manual';
 if(mode==='manual')return {mode,discount:0,rate:a.fee||0,reserve:0,balance:0};
 if(!selected)return {mode:'standard',discount:0,rate:0,reserve:0,balance:0};
 const paid=['daily','week0','week1','week2','oneoff'].includes(mode);
 return {mode,discount:mode==='deferred'?Math.min(a.commission,discounts[a.deferralDays]||0):0,rate:paid?(a.autoFee===false?a.fee:rates[mode][a.payoutBank==='ozon'?1:0]):0,reserve:paid?(a.holdback||0)/100:0,balance:a.minimumBalance||0};
}
function standardDay(a,d,weeks=3,extra=0){const dow=dateAt(a,d).getUTCDay();const sunday=d+(7-dow)%7;return workday(a,sunday+3+7*weeks+extra);}
function paymentDay(a,d,c){
 if(c.mode==='standard')return standardDay(a,d);
 if(c.mode==='deferred')return standardDay(a,d,3,Number(a.deferralDays||0));
 if(c.mode==='daily')return workday(a,d+1);
 if(/^week[012]$/.test(c.mode))return standardDay(a,d,Number(c.mode.slice(-1)));
 return standardDay(a,d);
}
function reserveDay(a,d){const dt=dateAt(a,d),first=Date.UTC(dt.getUTCFullYear(),dt.getUTCMonth()+1,1);return standardDay(a,Math.round((first-Date.parse((a.startDate||'2026-12-07')+'T00:00:00Z'))/DAY)+1,0);}
// Daily rate compounds from an unrounded base; round only the daily forecast.
function growthDemand(initial,percent,days=365){if(!Number.isFinite(initial)||initial<0||initial>1e7||!Number.isFinite(percent)||percent<-100||percent>100||!Number.isInteger(days)||days<1||days>365)throw Error('Некорректный темп роста');return Array.from({length:days},(_,i)=>Math.min(1e7,Math.round(initial*Math.pow(1+percent/100,i))));}
function demandAt(a,d){const v=a.dailyDemand?.[d-1];return Number.isInteger(v)&&v>=0?v:Math.floor(d*a.sales/30+1e-8)-Math.floor((d-1)*a.sales/30+1e-8);}
function coverage(a,day,stock){let left=Math.max(0,stock),days=0;for(let d=day+1;d<=a.horizon;d++){const q=demandAt(a,d);if(q>left)return {days:days+left/q,bounded:false};left-=q;days++;}return {days,bounded:true};}
function reserveDemand(a,day,safety){let n=0;for(let d=day+1;d<=Math.min(a.horizon,day+safety);d++)n+=demandAt(a,d);return n;}
function simulate(a,orders,accelerate=true){
 const cfg=payoutConfig(a,accelerate), u=unit({...a,commission:a.commission-cfg.discount}), H=a.horizon, events=[], rows=[], rejected=[], stock0=a.initialStock, investedStock=stock0*u.cost;
 let principalPending=0;
 let stock=stock0, transit=0, cash=a.capital-cfg.balance, min=cash, ar=0, profit=0, sold=0, lost=0, fees=0, taxes=0, receipts=0, buys=0, oos=0, pending=[];
 let accepted=0,notBought=0,cycleSum=0,cycleUnits=0,discountSaving=0;const lots=stock0?[{qty:stock0,paid:0}]:[], buyout=Number.isFinite(a.buyout)?a.buyout:100;
 const mode=a.funding==='limited'; const due=new Map(), arrivals=new Map();
 const add=(m,d,x)=>{if(!m.has(d))m.set(d,[]);m.get(d).push(x)};
 const ordinaryDay=d=>cfg.mode==='manual'?Math.ceil(d/a.batchDays)*a.batchDays+a.delay:standardDay(a,d);
 const quote=a.oneoffDay||1, oneoff=cfg.mode==='oneoff'?workday(a,quote+1):null;
 function receive(d){let gross=0,net=0,fee=0,reserve=0;for(const e of due.get(d)||[]){gross+=e.gross;net+=e.gross-e.fee;fee+=e.fee;reserve+=e.tax; ar-=e.gross;principalPending-=e.principal||0;} due.delete(d);cash+=net-reserve;receipts+=net;taxes+=reserve;min=Math.min(min,cash);return {net,fee,reserve};}
 const byDay=new Map();orders.forEach((o,i)=>add(byDay,o.order,{...o,i}));
 for(let d=1;d<=H;d++){
  let received=receive(d), purchased=0, arrived=0;
  for(const n of arrivals.get(d)||[]){stock+=n.qty;transit-=n.qty;arrived+=n.qty;lots.push({...n});} arrivals.delete(d);
  for(const o of byDay.get(d)||[]){let q=o.qty; if(mode&&cash+1e-8<q*u.cost){rejected.push({day:d,qty:q});continue;} let cost=q*u.cost;cash-=cost;buys+=cost;purchased+=cost;min=Math.min(min,cash); if(o.arrival===d){stock+=q;arrived+=q;lots.push({qty:q,paid:d});}else{transit+=q;add(arrivals,o.arrival,{qty:q,paid:d});} }
  const demand=demandAt(a,d), fulfilled=Math.min(stock,demand);
  const s=Math.floor((accepted+fulfilled)*buyout/100+1e-8)-Math.floor(accepted*buyout/100+1e-8);accepted+=fulfilled;notBought+=fulfilled-s;stock-=s;sold+=s;lost+=demand-fulfilled;if(fulfilled<demand)oos++;
  let left=s,age=0;while(left>0&&lots.length){const lot=lots[0],q=Math.min(left,lot.qty);age+=q*(d-lot.paid);lot.qty-=q;left-=q;if(!lot.qty)lots.shift();}
  const gross=s*u.payout, regular=ordinaryDay(d);
  let pieces=[];
  if(cfg.mode==='manual'){
   const early=d+a.earlyDelay, share=accelerate&&early<regular&&gross>0?a.earlyShare/100:0;
   if(share>0)pieces.push({day:early,gross:gross*share,paid:true});
   if(share<1)pieces.push({day:regular,gross:gross*(1-share),paid:false});
  }else if(cfg.mode==='oneoff'){
   const paid=d<=quote&&oneoff<regular;
   pieces.push({day:paid?oneoff:regular,gross,paid});
  }else{
   const day=paymentDay(a,d,cfg);
   pieces.push({day,gross,paid:cfg.rate>0||cfg.reserve>0});
  }
  if(gross<=0)pieces=[{day:d,gross,paid:false}];
  let dayFee=0,taxSaving=0;
  if(s>0){
   for(const part of pieces){
    const held=part.paid?part.gross*cfg.reserve:0, transferred=part.gross-held;
    const fee=part.paid?transferred*cfg.rate/100:0;
    const fraction=gross>0?part.gross/gross:1;
    const ts=a.feeDeductible?Math.min(u.tax*s*fraction,Math.max(0,fee*a.usn/100)):0;
    const tax=(u.vat+u.tax)*s*fraction-ts;
    const holdDay=held?Math.max(part.day,reserveDay(a,part.day)):part.day;
    const share=part.gross>0?held/part.gross:0;
    // Capital is measured at purchase cost, not the gross receivable.
    // Allocate principal proportionally across accelerated, ordinary and retained payouts.
    const principal=s*u.cost*fraction;
    principalPending+=principal;
    add(due,part.day,{gross:transferred,fee,tax:tax*(1-share),principal:principal*(1-share)});
    if(held)add(due,holdDay,{gross:held,fee:0,tax:tax*share,principal:principal*share,held:true});
    dayFee+=fee;taxSaving+=ts;
    if(gross>0)cycleSum+=s*fraction*((1-share)*(part.day-d)+share*(holdDay-d));
   }
   if(gross>0){cycleSum+=age;cycleUnits+=s;}
  }
  discountSaving+=s*a.price*cfg.discount/100;
  profit+=s*u.profit-dayFee+taxSaving;fees+=dayFee;ar+=gross;
  const same=receive(d);received.net+=same.net;received.fee+=same.fee;received.reserve+=same.reserve;
  const stockCapital=stock*u.cost, transitCapital=transit*u.cost, payoutCapital=Math.max(0,principalPending), totalCapital=stockCapital+transitCapital+payoutCapital;
  rows.push({stockCapital,transitCapital,payoutCapital,totalCapital,day:d, demand,fulfilled,notBought:fulfilled-s,sold:s,lost:demand-fulfilled,stock,transit,arrived,purchased,receipt:received.net,reserve:received.reserve,paidFee:received.fee,cash,ar,profit,fees,discountSaving});
 }
 for(const [day,es] of due)for(const e of es)pending.push({day,...e});
 return {u,cfg,discountSaving,minimumBalance:cfg.balance,rows,sold,lost,accepted,notBought,cycleDays:cycleUnits?cycleSum/cycleUnits:null,oos,profit,fees,taxes,receipts,buys,cash,min,ar,stock,transit,investedStock,rejected,pending,needed:Math.max(0,a.capital-min),capitalTotal:a.capital+investedStock};
}
// Realised period results; daily closing balances are averaged over actual calendar days.
function capitalMetrics(sim,from=1,to=sim.rows.length){
 const rows=sim.rows.filter(r=>r.day>=from&&r.day<=to), days=rows.length;
 const sum=k=>rows.reduce((n,r)=>n+r[k],0), average=k=>days?sum(k)/days:0;
 const sold=sum('sold'), cogs=sold*sim.u.cost, profit=days?rows[days-1].profit-(sim.rows[rows[0].day-2]?.profit||0):0;
 const stock=average('stockCapital'), transit=average('transitCapital'), payout=average('payoutCapital'), total=stock+transit+payout;
 const calc=(capital,peak)=>({capital,peak,turnover:capital>0?cogs/capital:null,days:cogs>0&&capital>0?days*capital/cogs:null,roi:capital>0?profit/capital*100:null});
 return {days,sold,cogs,profit,lost:sum('lost'),unitROI:cogs>0?profit/cogs*100:null,stock,transit,payout,total,
  warehouse:calc(stock,Math.max(0,...rows.map(r=>r.stockCapital))),cycle:calc(total,Math.max(0,...rows.map(r=>r.totalCapital)))};
}
function plan(a,qty,interval,lead){const out=[];for(let d=1;d<=a.horizon;d+=interval)out.push({order:d,arrival:d+lead,qty});return out;}
// Demand-driven replenishment. Each arrival covers demand until the next arrival
// plus the desired end-of-day reserve, with the same immediate non-buyout return
// and cumulative buyout rounding as simulate(). Financing is checked separately.
function planDemand(a,interval=a.interval,lead=a.lead,safety=0){
 const H=a.horizon,cap=1e7,buyout=Number.isFinite(a.buyout)?a.buyout:100;
 if(!Number.isInteger(H)||H<1||H>365||!Number.isInteger(interval)||interval<1||interval>365||!Number.isInteger(lead)||lead<0||lead>365||!Number.isInteger(safety)||safety<0||safety>90)throw Error('Некорректный график поставок');
 const q=Array.from({length:H+1},(_,d)=>d?demandAt(a,d):0),prefix=[0],result=[];
 for(let d=1;d<=H;d++)prefix[d]=prefix[d-1]+q[d];
 const sold=accepted=>Math.floor(accepted*buyout/100+1e-8);
 let stock=a.initialStock,accepted=0;
 // The first delivery cannot arrive before the lead time has elapsed.
 for(let d=1;d<=Math.min(H,lead);d++){const fulfilled=Math.min(stock,q[d]),used=sold(accepted+fulfilled)-sold(accepted);stock-=used;accepted+=fulfilled;}
 for(let arrival=1+lead;arrival<=H;arrival+=interval){
  const last=Math.min(H,arrival+interval-1),baseSold=sold(accepted);let need=0,expected=accepted;
  for(let d=arrival;d<=last;d++){
   // Enough stock at the start of each day to accept all orders.
   need=Math.max(need,sold(expected)-baseSold+q[d]);expected+=q[d];
   // Enough remaining at end of day for upcoming safety days (within forecast).
   const reserve=prefix[Math.min(H,d+safety)]-prefix[d];
   need=Math.max(need,sold(expected)-baseSold+reserve);
  }
  const qty=Math.max(0,need-stock);
  for(let left=qty;left>0;left-=cap)result.push({order:arrival-lead,arrival,qty:Math.min(cap,left)});
  stock+=qty-(sold(expected)-baseSold);accepted=expected;
 }
 return result;
}
// Rebalance only changed arrival weeks, preserving existing payment and receipt dates.
// New weeks use the midpoint adjusted to the configured lead time.
function replanWeeks(existing,weeks,quantities,lead){
 const cap=1e7,changed=new Map(),newOrders=[];
 if(weeks.length!==quantities.length)throw Error('Некорректные недели');
 for(let i=0;i<weeks.length;i++){
  const w=weeks[i],q=quantities[i];
  if(!Number.isInteger(q)||q<0)throw Error('Некорректное количество на неделю');
  const matches=existing.map((o,j)=>({o,j})).filter(({o})=>o.arrival>=w.lo&&o.arrival<=w.hi);
  const total=matches.reduce((n,{o})=>n+o.qty,0);
  if(q===total)continue;
  if(!matches.length){
   if(!q)continue;
   const min=Math.max(w.lo,1+lead),max=Math.min(w.hi,365+lead);
   if(min>max)throw Error('Нельзя создать поставку '+w.lo+'–'+w.hi+': срок доставки не позволяет. Измени срок в шаге 2.');
   const arrival=Math.max(min,Math.min(max,Math.round((w.lo+w.hi)/2)));
   for(let left=q;left>0;left-=cap)newOrders.push({order:arrival-lead,arrival,qty:Math.min(cap,left)});
   continue;
  }
  // Integer largest-remainder allocation; split a rare oversized increase into valid lots.
  const raw=matches.map(({o})=>q*o.qty/total),counts=raw.map(Math.floor);
  let rem=q-counts.reduce((n,x)=>n+x,0);
  const rank=raw.map((x,j)=>({j,f:x-counts[j]})).sort((a,b)=>b.f-a.f);
  for(let j=0;j<rem;j++)counts[rank[j].j]++;
  matches.forEach(({o,j},k)=>{
   const n=counts[k],parts=[];
   for(let left=n;left>0;left-=cap)parts.push({...o,qty:Math.min(cap,left)});
   changed.set(j,parts);
  });
 }
 return existing.flatMap((o,j)=>changed.has(j)?changed.get(j):[{...o}]).concat(newOrders);
}
const api={unit,simulate,capitalMetrics,plan,planDemand,replanWeeks,demandAt,growthDemand,coverage,reserveDemand,rates,discounts,payoutConfig,dateLabel,standardDay,workday,paymentDay}; if(typeof module!=='undefined')module.exports=api;else root.Finance=api;
})(globalThis);


