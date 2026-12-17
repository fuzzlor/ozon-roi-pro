'use strict';
const assert=require('node:assert/strict');
const M=require('./comparison.js');
const a={capital:1,roi:40,days:56,fixed:0,frozen:0};
const b={capital:10.5,roi:10,days:41,fixed:0,frozen:0};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6*Math.max(1,Math.abs(y)),x+' != '+y);
const A=M.calculate(a),B=M.calculate(b);
near(A.profit,2607142.857142857);near(B.profit,9347560.975609756);
near(M.calculate(a,30).profit,214285.7142857143);
near(A.returnRate,260.7142857142857);near(B.payback,410);
near(M.calculate({...a,days:30},30).profit,400000);
near(M.calculate({...b,capital:8,days:30},30).profit,800000);
for(const advanced of [false,true]){
 const x={...a,fixed:20,frozen:5}, y={...b,fixed:100,frozen:20};
 for(const target of [1,1.5,2,3,5]){
  const t=M.thresholds(x,y,target,advanced);
  near(M.calculate({...y,capital:t.capital/1e6},365,advanced).profit,t.targetProfit);
  near(M.calculate({...y,roi:t.roi},365,advanced).profit,t.targetProfit);
  near(M.calculate({...y,days:t.days},365,advanced).profit,t.targetProfit);
  near(M.calculate({...y,roi:t.equalRoi},365,advanced).profit,M.calculate(x,365,advanced).profit);
 }
}
const enhanced=M.calculate({...a,frozen:20,fixed:30},365,true,20);
near(enhanced.working,800000);near(enhanced.fixed,365000);near(enhanced.capitalCost,200000);
near(enhanced.economic,enhanced.profit-200000);
near(M.calculate({...a,frozen:20,fixed:30},365,false,20).profit,A.profit);
near(M.sensitivity(a,365,false)[0],65178.5714285714);
near(M.sensitivity(a,365,false)[2],255602.2408963586);
near(M.sensitivity({...a,days:5},365,false)[2],0);
near(M.stress({...a,roi:1},365,false)[1],-M.calculate({...a,roi:4}).profit);
assert.equal(M.thresholds({...a,fixed:1000},b,2,true),null);
assert.equal(M.calculate({...a,fixed:1000},365,true).payback,null);
// Early payout: the fee is based on realized revenue, not COGS.
const service={...a,payoutEnabled:true,payoutNormal:14,payoutFast:1,payoutFee:1.5,realization:200};
const e=M.calculate(service);
near(e.effectiveDays,43);near(e.roiLoss,3);near(e.netRoi,37);
near(e.cost,1e6*365/43);near(e.revenue,e.cost*2);
near(e.payoutFee,e.revenue*.015);near(e.profit,e.cost*.37);
const p=M.payoutComparison(service);
near(p.ordinary.profit,A.profit);near(p.early.profit,e.profit);near(p.delta,e.profit-A.profit);
near(p.maxFee,40*(1-43/56)/2);
near(M.payoutComparison({...service,payoutFee:p.maxFee}).delta,0);
near(M.calculate({...service,payoutEnabled:false}).profit,A.profit);
near(M.calculate({...service,payoutFee:0}).netRoi,40);
near(M.calculate({...service,payoutFast:20}).effectiveDays,62);
near(M.calculate({...service,days:5,payoutNormal:14,payoutFast:0}).effectiveDays,1);
const loss={...b,payoutEnabled:true,payoutNormal:14,payoutFast:1,payoutFee:10,realization:200};
assert.ok(M.calculate(loss).profit<0);
assert.equal(M.thresholds(service,loss,2).capital,null);
assert.equal(M.thresholds(service,loss,2).days,null);
assert.ok(M.thresholds(service,loss,2).roi>20);
const bEarly={...b,payoutEnabled:true,payoutNormal:14,payoutFast:1,payoutFee:1.5,realization:200,fixed:100,frozen:20};
for(const advanced of [false,true]){
 for(const target of [1,2,5]){
  const t=M.thresholds(service,bEarly,target,advanced);
  near(M.calculate({...bEarly,capital:t.capital/1e6},365,advanced).profit,t.targetProfit);
  near(M.calculate({...bEarly,roi:t.roi},365,advanced).profit,t.targetProfit);
  near(M.calculate({...bEarly,roi:t.equalRoi},365,advanced).profit,M.calculate(service,365,advanced).profit);
  const x=M.calculate(bEarly,365,advanced);
  // Threshold is the effective cycle (including accelerated payout).
  near(x.working*365/t.days*x.netRoi/100-x.fixed,t.targetProfit);
 }
}
near(M.sensitivity(service,365,false)[0],e.cost*.01);
near(M.sensitivity(service,365,false)[2],1e6*365/38*.37-e.profit);
near(M.stress(service,365,false)[2],1e6*365/53*.37);
// Report amounts are independent of total modeled capital / sales volume.
const fromReport={...service,referenceCost:1000000,referenceRevenue:2000000};
near(M.calculate(fromReport).profit,e.profit);
near(M.calculate({...fromReport,referenceCost:500000,referenceRevenue:1000000}).profit,e.profit);
near(M.calculate({...fromReport,referenceCost:1000000,referenceRevenue:1500000}).roiLoss,2.25);
near(M.payoutComparison(fromReport).maxFee,p.maxFee);
console.log('Comparison model: all assertions passed.');