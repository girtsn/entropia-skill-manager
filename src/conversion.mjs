import {createSkillCurve, MAX_SKILL, MODEL_VERSION, EFFICIENCY,maxRemovablePoints,continuousRemovablePoints,extractionWarnings} from './skill-curve.mjs';
export {MAX_SKILL, MODEL_VERSION, EFFICIENCY,maxRemovablePoints,continuousRemovablePoints,extractionWarnings};
const curve=createSkillCurve();
// Numerical integration cache, generated from the equation at startup; not a fitted lookup table.
const STEP=62.5, prefix=[0];
for(let i=1;i<=Math.floor(MAX_SKILL/STEP);i++)prefix.push(prefix[i-1]+curve.integral((i-1)*STEP,i*STEP));
function check(s){if(!Number.isFinite(s)||s<0||s>MAX_SKILL)throw new RangeError(`Skill must be 0–${MAX_SKILL}`);return s;}
function positive(t){if(!Number.isFinite(t)||t<0)throw new RangeError('PED must be nonnegative');return t;}
export function skillToTT(s){check(s);const i=Math.floor(s/STEP);return prefix[i]+curve.integral(i*STEP,s);}
export function ttToSkill(t){positive(t);if(t>skillToTT(MAX_SKILL))throw new RangeError('TT outside model range');if(t===0)return 0;let lo=0,hi=MAX_SKILL;for(let i=0;i<52;i++){let m=(lo+hi)/2;if(skillToTT(m)<t)lo=m;else hi=m;}return (lo+hi)/2;}
export function skillGainTT(a,b){check(a);check(b);return b>=a?curve.integral(a,b):-curve.integral(b,a);}
export function chipIn(s,t){check(s);positive(t);return t===0?s:ttToSkill(skillToTT(s)+t);}
export function chipOut(s,target){check(s);check(target);if(target<Math.min(s,1))throw new RangeError('Extraction must leave at least 1 skill point');const t=skillGainTT(target,s);if(t<0)throw new RangeError('Target exceeds current points');return {pointsRemoved:s-target,esiTT:t,filledTT:t*EFFICIENCY,remaining:target,warnings:[...curve.assessInterval(target,s),...extractionWarnings(s)]};}
export function esiPreview(s,t){check(s);positive(t);if(t===0||s<=1)return 0;return Math.min(continuousRemovablePoints(s),s-ttToSkill(Math.max(skillToTT(1),skillToTT(s)-t)));}
export function chipOutToFilledTT(s,filledTT){
  check(s);const total=skillToTT(s);positive(filledTT);const maxFilledTT=skillGainTT(Math.min(s,1),s)*EFFICIENCY;
  if(filledTT>maxFilledTT+1e-9)throw new Error(`Target exceeds available skill volume (maximum ${maxFilledTT.toFixed(2)} PED filled TT)`);
  const exactRemaining=filledTT===0?s:Math.max(Math.min(s,1),ttToSkill(Math.max(skillToTT(Math.min(s,1)),total-filledTT/EFFICIENCY))),exactPointsRemoved=Math.max(0,s-exactRemaining),maxWhole=maxRemovablePoints(s);
  const candidates=[...new Set([Math.floor(exactPointsRemoved),Math.ceil(exactPointsRemoved)].map(n=>Math.max(0,Math.min(maxWhole,n))))].map(n=>({...chipOut(s,s-n),pointsRemoved:n}));
  candidates.sort((a,b)=>Math.abs(a.filledTT-filledTT)-Math.abs(b.filledTT-filledTT)||a.pointsRemoved-b.pointsRemoved);
  const best=candidates[0];return {targetFilledTT:filledTT,exactPointsRemoved,exactRemaining,requiredEsiTT:filledTT/EFFICIENCY,maxFilledTT,recommendedPoints:best.pointsRemoved,remaining:best.remaining,filledTT:best.filledTT,esiTT:best.esiTT,difference:best.filledTT-filledTT,minimumReusableEsiTT:best.pointsRemoved>0?Math.ceil((best.esiTT+MIN_ESI_REMAINDER)*100-1e-8)/100:null,warnings:best.warnings,alternatives:candidates.sort((a,b)=>a.pointsRemoved-b.pointsRemoved)};
}
export function coverage(s){check(s);return s<500?'M4 empirical low-skill model (<500)':s<=35000?'M4 validated central range (500–35,000)':'exploratory extrapolation (>35,000)';}
export const intervalWarnings=(a,b)=>curve.assessInterval(a,b);
export const MIN_ESI_REMAINDER=10;
export function esiOutcome(capacity,consumed,markup=null){
  positive(capacity);positive(consumed);if(markup!==null&&(!Number.isFinite(markup)||markup<=0))throw new RangeError('Invalid ESI markup');
  const fits=consumed<=capacity+1e-9;
  if(!fits)return {fits:false,capacity,unusedTT:null,remainingEsiTT:null,pedRefund:null,markupLoss:null,effectiveEsiCost:null,thresholdRisk:false};
  const unusedTT=Math.max(0,capacity-consumed),preserved=unusedTT>=MIN_ESI_REMAINDER-1e-9;
  const remainingEsiTT=consumed===0?capacity:preserved?unusedTT:0,pedRefund=consumed===0||preserved?0:unusedTT;
  return {fits,capacity,unusedTT,remainingEsiTT,pedRefund,markupLoss:markup===null?null:pedRefund*Math.max(0,markup/100-1),effectiveEsiCost:markup===null?null:(consumed+pedRefund)*markup/100-pedRefund,thresholdRisk:consumed>0&&Math.abs(unusedTT-10)<.02};
}
function maxWholeFor(s,cap){if(cap<=0)return 0;let n=Math.min(maxRemovablePoints(s),Math.max(0,Math.floor(esiPreview(s,cap))));while(n>0&&chipOut(s,s-n).esiTT>cap+1e-9)n--;while(n<maxRemovablePoints(s)&&chipOut(s,s-n-1).esiTT<=cap+1e-9)n++;return n;}
// All candidate searches are monotonic: only points adjacent to the target or capacity boundary are required.
export function planEsi(s,capacity,targetFilledTT=null,markup=null){
  check(s);positive(capacity);if(capacity===0)throw new RangeError('ESI TT must be positive');if(targetFilledTT!==null)positive(targetFilledTT);
  const maxN=maxWholeFor(s,capacity),safeN=maxWholeFor(s,Math.max(0,capacity-MIN_ESI_REMAINDER));
  const goal=targetFilledTT===null?chipOut(s,s-maxN).filledTT:targetFilledTT;
  const exact=esiPreview(s,goal/EFFICIENCY);
  const make=n=>{const r=chipOut(s,s-n);return {...r,pointsRemoved:n,...esiOutcome(capacity,r.esiTT,markup),difference:r.filledTT-goal};};
  const ns=[...new Set([Math.floor(exact),Math.ceil(exact),maxN,safeN,Math.min(safeN,Math.floor(exact)),Math.min(safeN,Math.ceil(exact))].map(n=>Math.max(0,Math.min(maxN,n))))];
  const candidates=ns.filter(n=>n>0||goal===0).map(make).sort((a,b)=>Math.abs(a.difference)-Math.abs(b.difference)||a.pedRefund-b.pedRefund||a.pointsRemoved-b.pointsRemoved);
  const closest=candidates[0]??null,closestNoRefund=candidates.find(r=>r.pedRefund<1e-9)??null;
  return {capacity,targetFilledTT:goal,closest,closestNoRefund,maxFill:maxN?make(maxN):null,maxPreserve:safeN?make(safeN):null,candidates};
}
export function compareEsis(s,capacities,targetFilledTT,markup=null){
  if(!Array.isArray(capacities)||capacities.length>50)throw new RangeError('Enter up to 50 individual ESI TT values');
  const plans=[...new Set(capacities)].map(c=>planEsi(s,c,targetFilledTT,markup));
  const rank=(a,b)=>Math.abs(a.difference)-Math.abs(b.difference)||a.pedRefund-b.pedRefund||a.capacity-b.capacity;
  return {plans,closest:plans.map(p=>p.closest).filter(Boolean).sort(rank)[0]??null,closestNoRefund:plans.map(p=>p.closestNoRefund).filter(Boolean).sort(rank)[0]??null};
}
