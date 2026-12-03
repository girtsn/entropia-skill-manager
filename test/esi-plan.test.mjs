import test from 'node:test';
import assert from 'node:assert/strict';
import {esiOutcome,planEsi,compareEsis,chipOut,chipOutToFilledTT,skillToTT,intervalWarnings} from '../src/conversion.mjs';
import {createSkillCurve} from '../src/skill-curve.mjs';
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('new continuous model and live case',()=>{
 const curve=createSkillCurve();for(const s of [0,1.69,179.62,499.12,4799.53,35179.73,100656])near(skillToTT(s),curve.F(s),1e-7);
 near(chipOut(4799.53,4565.53).filledTT,16.4326955121723);assert.equal(chipOutToFilledTT(4799.53,14).recommendedPoints,206);assert.ok(Math.abs(chipOutToFilledTT(4799.53,14).filledTT-14)<.003);
 assert.equal(intervalWarnings(1,179)[0].code,'LOW_SKILL_EMPIRICAL');assert.equal(intervalWarnings(49999,50001)[0].code,'HIGH_SKILL_EXTRAPOLATION');
});
test('ESI accounting: exact 10 PED, cash, full use, insufficient capacity and zero consumption',()=>{
 const small=esiOutcome(20,18.2,842.74);near(small.pedRefund,1.8);near(small.markupLoss,1.8*7.4274);near(small.remainingEsiTT,0);near(small.effectiveEsiCost,20*8.4274-1.8);
 const big=esiOutcome(30,18.2,842.74);near(big.remainingEsiTT,11.8);assert.equal(big.pedRefund,0);assert.equal(big.markupLoss,0);near(big.effectiveEsiCost,18.2*8.4274);
 assert.equal(esiOutcome(20,10).remainingEsiTT,10);assert.ok(esiOutcome(20,10.01).thresholdRisk);assert.equal(esiOutcome(20,20).pedRefund,0);assert.equal(esiOutcome(20,20.01).fits,false);assert.equal(esiOutcome(9,0).remainingEsiTT,9);assert.equal(esiOutcome(20,19).markupLoss,null);assert.throws(()=>esiOutcome(20,-1));
});
test('planner matches exhaustive whole-point search for multiple skills and sizes',()=>{
 for(const s of [100.25,4799.53,10000.25,25000,35179.73])for(const cap of [10,20,30,100]){
  const goal=14,p=planEsi(s,cap,goal,900),all=[];
  for(let n=1;n<=Math.max(0,Math.floor(s-1));n++){const r=chipOut(s,s-n);if(r.esiTT>cap+1e-9)break;const o=esiOutcome(cap,r.esiTT,900);all.push({...r,...o,pointsRemoved:n});}
  if(!all.length){assert.equal(p.closest,null);continue;}
  assert.equal(p.maxFill.pointsRemoved,all.at(-1).pointsRemoved);
  near(Math.abs(p.closest.difference),Math.min(...all.map(r=>Math.abs(r.filledTT-goal))));
  const safe=all.filter(r=>r.pedRefund<1e-9);if(safe.length)near(Math.abs(p.closestNoRefund.difference),Math.min(...safe.map(r=>Math.abs(r.filledTT-goal))));else assert.equal(p.closestNoRefund,null);
 }
});
test('compare individual ESIs, avoid cash refunds on equally close target',()=>{
 const p=compareEsis(25000,[20,30,100],16.38,842.74);assert.equal(p.closestNoRefund.capacity,30);assert.equal(p.closest.capacity,30);assert.equal(p.plans[0].closest.pointsRemoved,8);assert.ok(p.plans[0].closest.markupLoss>0);assert.equal(p.plans[1].closest.markupLoss,0);assert.throws(()=>compareEsis(25000,[0],16));const zero=planEsi(25000,20,0,842.74);assert.equal(zero.closest.pointsRemoved,0);assert.equal(zero.closest.remainingEsiTT,20);
});
