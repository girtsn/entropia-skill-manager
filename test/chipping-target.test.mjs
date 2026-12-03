import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chipOutToFilledTT,chipOut,skillToTT,MAX_SKILL} from '../src/conversion.mjs';
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('filled TT target inverts 10% loss and recommends closest whole-point result',()=>{
 for(const [s,t] of [[25000,100],[35179.73,353.53],[1000.25,1],[90000.12,586.26]]){
  const r=chipOutToFilledTT(s,t);
  near(chipOut(s,r.exactRemaining).filledTT,t);
  near(r.requiredEsiTT*.9,t);
  assert.ok(Number.isInteger(r.recommendedPoints));
  near(r.remaining,s-r.recommendedPoints);
  near(chipOut(s,r.remaining).filledTT,r.filledTT);
  assert.ok(r.alternatives.every(a=>Math.abs(a.filledTT-t)>=Math.abs(r.difference)-1e-9));
  assert.ok(r.alternatives.every(a=>a.pointsRemoved>=0&&a.pointsRemoved<=s));
 }
});
test('filled target supports zero, rejects impossible and invalid targets, clamps whole point extraction',()=>{
 assert.equal(chipOutToFilledTT(0,0).recommendedPoints,0);
 assert.equal(chipOutToFilledTT(100.5,0).recommendedPoints,0);
 const s=100.25,r=chipOutToFilledTT(s,(skillToTT(s)-skillToTT(1))*.9);
 assert.equal(r.recommendedPoints,99);near(r.exactRemaining,1);near(r.remaining,1.25);
 for(const [points,target] of [[0,1],[100,100000],[-1,0],[MAX_SKILL+1,0],[100,-1],[100,NaN],[100,null]])assert.throws(()=>chipOutToFilledTT(points,target));
});
test('filled TT is the first and selected calculator mode, with optional skill and explicit input units',()=>{
 const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
 assert.match(html,/<select id="calcMode"><option value="filled" selected>/);
 assert.match(html,/<option value="">Any extractable skill/);
 assert.match(html,/Desired filled implant TT \(PED\)/);
 for(const mode of ['preview','in','target'])assert.match(html,new RegExp(`<option value="${mode}">`));
});
