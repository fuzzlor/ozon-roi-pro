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
