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
console.log('Comparison model: all assertions passed.');