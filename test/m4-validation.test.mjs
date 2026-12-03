import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chipIn,chipOut,chipOutToFilledTT,esiPreview,planEsi,skillToTT,skillGainTT,maxRemovablePoints,MODEL_VERSION} from '../src/conversion.mjs';
import {createSkillCurve} from '../src/skill-curve.mjs';
import {skillRows} from '../src/domain.mjs';
const read=name=>JSON.parse(readFileSync(new URL(`./fixtures/m4/${name}.json`,import.meta.url),'utf8'));
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
const curve=createSkillCurve();
test('M4 rate and integral at low-skill crossings',()=>{
 assert.equal(MODEL_VERSION,'4.0.0-M4-unshifted'); assert.equal(curve.lowSkill,'m4');
 const rate=s=>1/Math.max((100/Math.sqrt(s)+425*Math.exp(-s/1250))*(1-.3*Math.cos(2*Math.PI*s/500)),250*Math.exp(-s/4)+908-1.622*s);
 for(const s of [.0001,.006624,1,2.04,100,297.707306,500,7000,35000,100000])near(curve.marginalRate(s),rate(s),1e-12);
 for(const s of [.006624,1,2.06,297.707306,500,8289,33008.86,100656])near(skillToTT(s),curve.F(s),1e-7);
});
test('52 actual implant observations: 51 exact matches and known Kill Strike miss',()=>{
 const rows=read('actual');assert.equal(rows.length,52);const misses=[];
 for(const [s,t,g,b] of rows){const end=chipIn(s,t);if(Math.floor(end)!==b||(g!==null&&Math.floor(end-s)!==g))misses.push([s,t]);}
 assert.deepEqual(misses,[[21384.56,22.57]]);
});
test('14 generic chip-ins: 12 exact and two known +1 game discrepancies',()=>{
 const rows=read('generic');assert.equal(rows.length,14);const misses=[];
 for(const [s,t,b] of rows){const e=b-Math.floor(chipIn(s,t));if(e)misses.push([s,e]);}
 assert.deepEqual(misses,[[35179.73,1],[1.15,1]]);
});
test('72 historical and 18 recent extraction observations: nominal M4 benchmark',()=>{
 for(const [name,count,expected] of [['historical',72,56],['recent',18,9]]){
  const rows=read(name);assert.equal(rows.length,count);let matches=0;
  for(const [s,c,n] of rows){const p=planEsi(s,c),pred=p.maxFill?.pointsRemoved??0;if(pred===n)matches++;if(name==='recent')assert.ok(pred>=n);assert.ok(pred<=maxRemovablePoints(s));assert.ok(chipOut(s,s-pred).esiTT<=c+1e-9);}
  assert.equal(matches,expected);
 }
});
test('minimum remaining skill, low eligibility warning, no invented minimum TT',()=>{
 for(const s of [0,.5,1,1.99,2,2.04,2.06,4.21,6450.87]){
  const n=Math.max(0,Math.floor(s-1));assert.equal(maxRemovablePoints(s),n);assert.equal(planEsi(s,1250).maxFill?.pointsRemoved??0,n);near(esiPreview(s,1250),Math.max(0,s-1));assert.equal(curve.previewEsiCapacity(s,1250).floorCandidate.pointsRemoved,n);
  assert.equal(chipOutToFilledTT(s,0).recommendedPoints,0);
 }
 assert.throws(()=>chipOut(4.21,.21),/at least 1/);assert.throws(()=>curve.chipOut(4.21,4),/at least 1/);
 assert.ok(chipOut(2.04,1.04).warnings.some(w=>w.code==='LOW_EXTRACTION_ELIGIBILITY_UNCERTAIN'));
 const row=skillRows({Rifle:6450.87})[0];near(row.tt,skillGainTT(1.87,6450.87));assert.equal(row.extractablePoints,6449);
 assert.equal(skillRows({Rifle:1.99})[0].tt,0);
});
