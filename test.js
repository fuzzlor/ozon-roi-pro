const assert=require('node:assert/strict'), F=require('./engine.js');
const a={price:1330,cost:370,discount:45,commission:40,logistics:120,acquiring:1,drr:3,vat:5,usn:15,eligible:100,premiumVat:true,minTax:false,extra:0,sales:2000,horizon:90,capital:740000,initialStock:0,funding:'unlimited',delay:25,batchDays:1,earlyDelay:5,earlyShare:100,fee:3,feeDeductible:false};
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,`${x} != ${y}`);
const u=F.unit(a);assert.equal(u.profit.toFixed(2),'186.97');close(u.payout,624.8);
const orders=F.plan(a,500,7,0), x=F.simulate(a,orders,true), y=F.simulate(a,orders,false);assert.equal(x.sold,y.sold);close(x.profit,y.profit-x.fees);assert.ok(x.needed<=y.needed);assert.ok(x.rows.every(r=>r.stock>=0&&r.transit>=0));close(x.cash,a.capital-x.buys+x.receipts-x.taxes);close(x.ar,x.pending.reduce((t,e)=>t+e.gross,0));close(x.receipts+x.pending.reduce((t,e)=>t+e.gross-e.fee,0),x.sold*u.payout-x.fees);
const no=F.simulate({...a,fee:0},orders);close(no.profit,y.profit);const z=F.simulate({...a,capital:0,funding:'limited'},orders);assert.equal(z.sold,0);assert.equal(z.rejected.length,orders.length);const req=F.simulate({...a,capital:0},orders).needed;assert.ok(F.simulate({...a,capital:req},orders).min>=-1e-6);const late=F.simulate(a,[{order:1,arrival:8,qty:500}]);assert.equal(late.rows[0].sold,0);assert.equal(late.rows[6].stock,0);assert.ok(late.rows[7].sold>0);const zero=F.simulate({...a,earlyDelay:0,earlyShare:100,fee:3},orders);close(zero.ar,0);console.log('PASS: unit calculation, payout reconciliation, fee, funding, stock, delay, zero-day payout, minimum capital');

const burst=Array(365).fill(0);burst[0]=2000;
const spike=F.simulate({...a,dailyDemand:burst},orders,false);assert.equal(spike.rows[0].demand,2000);assert.equal(spike.sold,500);assert.equal(spike.lost,1500);
const bought=F.simulate({...a,dailyDemand:burst,buyout:80},orders,false);assert.equal(bought.accepted,500);assert.equal(bought.sold,400);assert.equal(bought.notBought,100);assert.equal(bought.lost,1500);close(bought.profit,400*u.profit);close(bought.cycleDays,25);assert.equal(bought.rows[0].stock,100);
const c=F.coverage({...a,dailyDemand:Array(365).fill(10)},1,25);close(c.days,2.5);assert.equal(c.bounded,false);
const customFlat=Array.from({length:365},(_,i)=>F.demandAt(a,i+1));const same=F.simulate({...a,dailyDemand:customFlat,buyout:100},orders,true);close(same.profit,x.profit);close(same.cash,x.cash);close(same.needed,x.needed);
console.log('PASS: nonlinear demand, buyout, coverage, financial cycle, backwards compatibility');


const cal={...a,startDate:'2026-08-31',payoutMode:'standard',payoutBank:'other',autoFee:true,deferralDays:'56',holdback:0,minimumBalance:0,holidays:'',horizon:90};
assert.equal(F.dateLabel(cal,F.standardDay(cal,1)),'2026-09-30');
assert.equal(F.dateLabel(cal,F.standardDay(cal,7)),'2026-09-30');
assert.equal(F.dateLabel(cal,F.paymentDay({...cal,payoutMode:'week0'},1,{mode:'week0'})),'2026-09-09');
assert.equal(F.dateLabel(cal,F.paymentDay({...cal,payoutMode:'daily'},5,{mode:'daily'})),'2026-09-07');
assert.equal(F.dateLabel(cal,F.paymentDay({...cal,payoutMode:'deferred'},1,{mode:'deferred'})),'2026-11-25');
assert.equal(F.dateLabel(cal,F.standardDay({...cal,holidays:'2026-09-30'},1)),'2026-10-01');
const std=F.simulate(cal,orders), fast=F.simulate({...cal,payoutMode:'daily'},orders), defer=F.simulate({...cal,payoutMode:'deferred'},orders);
close(std.fees,0);close(fast.fees,fast.sold*fast.u.payout*.0499);close(defer.u.commission,(cal.commission-1)*cal.price/100);
assert.ok(defer.needed>=std.needed);assert.ok(fast.needed<=std.needed);assert.ok(defer.profit>std.profit);
for(const scenario of [cal,{...cal,payoutMode:'daily',holdback:25,minimumBalance:100000},{...cal,payoutMode:'deferred'},{...cal,payoutMode:'oneoff',oneoffDay:10},{...cal,payoutMode:'week1',payoutBank:'ozon'}]){
 const r=F.simulate(scenario,orders);close(r.cash,scenario.capital-r.minimumBalance-r.buys+r.receipts-r.taxes);close(r.ar,r.pending.reduce((t,e)=>t+e.gross,0));close(r.receipts+r.pending.reduce((t,e)=>t+e.gross-e.fee,0),r.sold*r.u.payout-r.fees);
}
assert.equal(F.payoutConfig({...cal,payoutMode:'daily',payoutBank:'ozon'}).rate,3.74);
assert.equal(F.payoutConfig({...cal,payoutMode:'daily',autoFee:false,fee:2.35}).rate,2.35);
assert.equal(F.payoutConfig({...cal,payoutMode:'deferred'},false).discount,0);
console.log('PASS: calendar, all payout modes, tariffs, deferral, reserves, conservation of money');


// Growth is calculated from the unrounded expected daily rate, not rounded yesterday's orders.
assert.deepEqual(F.growthDemand(2,10,10),[2,2,2,3,3,3,4,4,4,5]);
assert.deepEqual(F.growthDemand(2,0,4),[2,2,2,2]);
assert.deepEqual(F.growthDemand(2,-50,4),[2,1,1,0]);
assert.equal(F.growthDemand(1e7,100,365).every(v=>v===1e7),true);
assert.equal(F.growthDemand(0,100,365).every(v=>v===0),true);
assert.throws(()=>F.growthDemand(2,101));
const profile=F.growthDemand(2,10),scenario={...cal,dailyDemand:profile};
const modeled=F.simulate(scenario,orders);
assert.equal(modeled.rows[9].demand,profile[9]);
console.log('PASS: compound daily growth, rounding, bounds, and simulation integration');

// Demand-driven supply: varying quantities, safety, existing stock and lead time.
const daily=(xs)=>Array.from({length:365},(_,i)=>xs[i]??0);
const supplyBase={...cal,horizon:30,initialStock:0,funding:'unlimited',buyout:100,dailyDemand:Array(365).fill(10)};
let p=F.planDemand(supplyBase,7,0,3);
assert.deepEqual(p.map(o=>o.qty),[100,70,70,60]); // final 2 days already covered by reserve
let sim=F.simulate(supplyBase,p);
assert.equal(sim.lost,0);assert.equal(sim.stock,0);
assert.ok(sim.rows.every(r=>r.stock>=Math.min(3,30-r.day)*10));
const growing={...supplyBase,dailyDemand:daily(Array.from({length:30},(_,i)=>i+1))};
p=F.planDemand(growing,7,0,3);
assert.ok(p[1].qty>p[0].qty);
sim=F.simulate(growing,p);assert.equal(sim.lost,0);
assert.ok(sim.rows.every(r=>r.stock>=Array.from({length:Math.min(3,30-r.day)},(_,i)=>F.demandAt(growing,r.day+i+1)).reduce((n,x)=>n+x,0)));
const stocked={...supplyBase,initialStock:180};p=F.planDemand(stocked,7,0,0);assert.equal(p[0].arrival,15);assert.equal(p.reduce((n,o)=>n+o.qty,0),120);
assert.deepEqual(F.planDemand({...supplyBase,initialStock:300},7,0,3),[]);
const leadPlan=F.planDemand(supplyBase,7,3,0);assert.equal(leadPlan[0].arrival,4);assert.equal(leadPlan[0].order,1);
sim=F.simulate(supplyBase,leadPlan);assert.equal(sim.lost,30);assert.ok(sim.rows.slice(3).every(r=>r.lost===0));
assert.deepEqual(F.planDemand(supplyBase,7,30,3),[]);
assert.deepEqual(F.planDemand({...supplyBase,dailyDemand:daily([])},7,0,3),[]);
for(const buyout of [0,17.3,63,100])for(const interval of [1,5,14,30])for(const lead of [0,3,29])for(const safety of [0,3,90]){
 const q={...growing,buyout,initialStock:5};const plan=F.planDemand(q,interval,lead,safety);const r=F.simulate(q,plan);
 assert.ok(r.rows.slice(lead).every(z=>z.lost===0));
 assert.ok(r.rows.slice(lead).every(z=>z.stock>=Array.from({length:Math.min(safety,q.horizon-z.day)},(_,i)=>F.demandAt(q,z.day+i+1)).reduce((n,x)=>n+x,0)));
 assert.ok(plan.every(o=>o.order>=1&&o.arrival===o.order+lead&&o.qty>0&&o.qty<=1e7));
}
const large={...supplyBase,dailyDemand:Array(365).fill(1e7)};
p=F.planDemand(large,30,0,0);assert.equal(p.length,30);assert.ok(p.every(o=>o.qty===1e7));assert.equal(F.simulate(large,p).lost,0);
console.log('PASS: demand-driven supply, varying volume, safety, initial stock, lead, buyout and large orders');

// No shortage warning due solely to the end of the forecast, including idle days.
const lastDays=F.simulate(supplyBase,F.planDemand(supplyBase,7,0,3));
assert.ok(lastDays.rows.every(r=>r.stock>=F.reserveDemand(supplyBase,r.day,3)));
assert.deepEqual(F.coverage(supplyBase,28,20),{days:2,bounded:true});
assert.deepEqual(F.coverage({...supplyBase,dailyDemand:daily([0,0,0,2])},1,0),{days:2,bounded:false});
console.log('PASS: reserve is clipped to forecast, no false end-of-period shortage');

// Weekly editing uses exactly the same calendar as the financial model.
const weeks=[{lo:1,hi:7},{lo:8,hi:14},{lo:15,hi:21}];
const weekly=[{order:1,arrival:3,qty:30},{order:2,arrival:5,qty:70},{order:7,arrival:8,qty:50},{order:23,arrival:24,qty:99}];
assert.deepEqual(F.replanWeeks(weekly,weeks,[100,50,0],3),weekly);
let edited=F.replanWeeks(weekly,weeks,[50,50,0],3);
assert.deepEqual(edited,[{order:1,arrival:3,qty:15},{order:2,arrival:5,qty:35},{order:7,arrival:8,qty:50},{order:23,arrival:24,qty:99}]);
assert.deepEqual(F.replanWeeks(weekly,weeks,[0,50,30],3),[{order:7,arrival:8,qty:50},{order:23,arrival:24,qty:99},{order:15,arrival:18,qty:30}]);
assert.throws(()=>F.replanWeeks([],weeks,[20,0,0],8));
const flatOrders=F.planDemand(supplyBase,7,0,0), reduced=F.replanWeeks(flatOrders,weeks,[0,70,70],0);
const oldFin=F.simulate(supplyBase,flatOrders), newFin=F.simulate(supplyBase,reduced);
assert.ok(newFin.lost>oldFin.lost);assert.ok(newFin.profit<oldFin.profit);assert.notEqual(newFin.rows[0].stock,oldFin.rows[0].stock);
const plenty=[{order:1,arrival:1,qty:500}];
const lowerPlenty=F.replanWeeks(plenty,weeks,[400,0,0],0);
const s1=F.simulate(supplyBase,plenty),s2=F.simulate(supplyBase,lowerPlenty);
assert.equal(s1.profit,s2.profit);assert.equal(s1.capitalTotal,s2.capitalTotal);assert.ok(s2.buys<s1.buys);assert.ok(s2.stock<s1.stock);
const need1=F.simulate({...supplyBase,capital:0},plenty).needed,need2=F.simulate({...supplyBase,capital:0},lowerPlenty).needed;
assert.ok(need2<need1);assert.ok(s2.profit/need2>s1.profit/need1);
console.log('PASS: weekly calendar updates, date preservation, missing stock, fixed ROI vs capital-efficiency ROI');

// Capital return follows actual daily stock, receipts and the payout calendar.
const capitalBase={...a,horizon:30,cost:500,extra:0,sales:300,initialStock:0,payoutMode:'manual',batchDays:1,delay:7,earlyShare:0,fee:0};
const capitalOrders=[{order:1,arrival:1,qty:210},{order:5,arrival:10,qty:110},{order:15,arrival:20,qty:150}];
const capitalSim=F.simulate(capitalBase,capitalOrders),capital=F.capitalMetrics(capitalSim);
close(capital.stock,93500);
close(capital.transit,130000*5/30);
close(capital.payout,31500);
close(capital.total,146666.66666666666);
close(capital.warehouse.turnover,150000/93500);
close(capital.warehouse.roi,capital.unitROI*capital.warehouse.turnover);
close(capital.cycle.roi,capital.unitROI*capital.cycle.turnover);
assert.equal(capital.sold,300);
close(capitalSim.rows.at(-1).payoutCapital,capitalSim.pending.reduce((s,e)=>s+e.principal,0));
const capitalLater=F.capitalMetrics(capitalSim,11,30);
assert.equal(capitalLater.days,20);close(capitalLater.profit,capitalSim.rows[29].profit-capitalSim.rows[9].profit);
const capitalEarly=F.capitalMetrics(F.simulate({...capitalBase,earlyShare:100,earlyDelay:0},capitalOrders));
close(capitalEarly.payout,0);close(capitalEarly.stock,capital.stock);assert.ok(capitalEarly.cycle.turnover>capital.cycle.turnover);
const capitalSplit=F.simulate({...capitalBase,earlyShare:50,earlyDelay:1},capitalOrders);
close(capitalSplit.rows[0].payoutCapital,5000);close(capitalSplit.rows[1].payoutCapital,7500);
close(capitalSplit.rows.at(-1).payoutCapital,capitalSplit.pending.reduce((s,e)=>s+e.principal,0));
const capitalHeld=F.simulate({...cal,payoutMode:'daily',holdback:25},orders);
close(capitalHeld.rows.at(-1).payoutCapital,capitalHeld.pending.reduce((s,e)=>s+e.principal,0));
const zeroCapital=F.capitalMetrics(F.simulate({...capitalBase,capital:0,funding:'limited'},capitalOrders));
assert.equal(zeroCapital.warehouse.roi,null);assert.equal(zeroCapital.cycle.turnover,null);
const smallerCapital=F.capitalMetrics(F.simulate(capitalBase,[{order:1,arrival:1,qty:150},{order:10,arrival:10,qty:100},{order:20,arrival:20,qty:50}]));
assert.equal(smallerCapital.sold,capital.sold);assert.ok(smallerCapital.warehouse.roi>capital.warehouse.roi);
console.log('PASS: daily capital average, partial period, transit, payout splits/holdback, zero denominator and inventory efficiency');
