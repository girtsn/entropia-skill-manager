// Entropia skill-to-TT reverse-engineering model, M4.
// Node.js 22+ ES module. No runtime dependencies or skill lookup tables.
// Continuous, fractional endpoints. No half-point shift in the rate.
// M4 is empirically validated, not an official formula; >35k is exploratory.
export const MAX_SKILL = 100656;
export const EFFICIENCY = 0.90;
export const MODEL_VERSION = '4.0.0-M4-unshifted';
export const LOW_SKILL_CANDIDATES = Object.freeze(['m4','tanh125','inverseExp','gaussian97','linear250','none']);
const X = [.1834346424956498,.5255324099163290,.7966664774136267,.9602898564975363];
const W = [.3626837833783620,.3137066458778873,.2223810344533745,.1012285362903763];
function validSkill(s) {
  if (!Number.isFinite(s) || s < 0 || s > MAX_SKILL) throw new RangeError(`skill outside [0, ${MAX_SKILL}]`);
}
function nonnegative(v, name) {
  if (!Number.isFinite(v) || v < 0) throw new RangeError(`${name} must be finite and nonnegative`);
}
function core(s) {
  const z = Math.sqrt(s);
  return z / ((100 + 425*z*Math.exp(-s/1250)) * (1 - 0.3*Math.cos(2*Math.PI*s/500)));
}
export function coreMarginalRate(s) { validSkill(s); return core(s); }
function gauss8(fn,a,b) {
  const m=(a+b)/2,h=(b-a)/2; let sum=0;
  for(let i=0;i<4;i++) sum += W[i]*(fn(m-h*X[i])+fn(m+h*X[i]));
  return h*sum;
}
const R250=core(250);
// Both crossings of the core and M4 low denominator, split for quadrature.
const M4_KINKS=[0.006624013942978045,297.70730633646525];
export const MIN_REMAINING_SKILL=1;
export const maxRemovablePoints=s=>{validSkill(s);return Math.max(0,Math.floor(s-MIN_REMAINING_SKILL));};
export const continuousRemovablePoints=s=>{validSkill(s);return Math.max(0,s-MIN_REMAINING_SKILL);};
export function extractionWarnings(s){
  validSkill(s);
  return s>=2 && s<=2.10?[{code:'LOW_EXTRACTION_ELIGIBILITY_UNCERTAIN',message:'Near the observed minimum extraction threshold (2.04 failed, 2.06 succeeded). Check game eligibility; exact TT rule is unconfirmed.'}]:[];
}
function correctedRate(s,kind) {
  const r=core(s);
  switch(kind) {
    case 'm4': {const d=250*Math.exp(-s/4)+908-1.622*s;return d>0?Math.min(r,1/d):r;}
    case 'tanh125': return r*Math.tanh(s/125);
    case 'inverseExp': return r/(1+3000*r*Math.exp(-s/40));
    case 'gaussian97': return r*(-Math.expm1(-((s/97)**2)));
    case 'linear250': return s<250 ? .001+(R250-.001)*s/250 : r;
    case 'none': return r;
    default: throw new RangeError('unknown low-skill correction');
  }
}
export function assessInterval(a,b) {
  validSkill(a);validSkill(b);if(b<a) throw new RangeError('reversed interval');
  const warnings=[];
  if(b>a && a<500) warnings.push({code:'LOW_SKILL_EMPIRICAL',message:'M4 low-skill correction is supported by live previews but not an exact recovered game formula.'});
  if(b>a && b>35000) warnings.push({code:'HIGH_SKILL_EXTRAPOLATION',message:'Above 35,000 points: exploratory range with regional residuals; verify in-game.'});
  return warnings;
}
export function createSkillCurve({lowSkill='m4', maxStep=62.5, shift=0}={}) {
  if (shift!==0) throw new RangeError('No rate shift: integer display conventions belong in integerDisplayBounds()');
  if (!LOW_SKILL_CANDIDATES.includes(lowSkill)) throw new RangeError('unknown low-skill correction');
  if (!Number.isFinite(maxStep)||maxStep<=0||maxStep>125) throw new RangeError('invalid integration step');
  const rate=s=>correctedRate(s,lowSkill);
  function marginalRate(s){validSkill(s);return rate(s);}
  function integral(a,b){
    validSkill(a);validSkill(b);if(b<a)throw new RangeError('reversed interval');if(a===b)return 0;
    function segment(l,h){
      if(h<=l)return 0;
      if(l<100){const end=Math.min(h,100);const x=Math.sqrt(l),y=Math.sqrt(end),n=Math.ceil((y-x)/.25),ds=(y-x)/n;let sum=0;for(let i=0;i<n;i++)sum+=gauss8(t=>2*t*rate(t*t),x+i*ds,x+(i+1)*ds);return sum+segment(end,h);}
      const n=Math.ceil((h-l)/maxStep),ds=(h-l)/n;let sum=0;for(let i=0;i<n;i++)sum+=gauss8(rate,l+i*ds,l+(i+1)*ds);return sum;
    }
    const cuts=lowSkill==='m4'?M4_KINKS:lowSkill==='linear250'?[250]:[];
    const ends=[a,...cuts.filter(x=>a<x&&x<b),b];let total=0;for(let i=1;i<ends.length;i++)total+=segment(ends[i-1],ends[i]);return total;
  }
  function F(s){return integral(0,s);}
  const maxTT=F(MAX_SKILL);
  function bisect(fn,lo,hi,goal){for(let i=0;i<52;i++){const m=(lo+hi)/2;if(fn(m)<goal)lo=m;else hi=m;}return (lo+hi)/2;}
  function inverseF(tt){nonnegative(tt,'TT');if(tt>maxTT)throw new RangeError('TT outside supported range');if(tt===0)return 0;if(tt===maxTT)return MAX_SKILL;return bisect(F,0,MAX_SKILL,tt);}
  function chipIn(startSkill,endSkill){return {startSkill,endSkill,pointsAdded:endSkill-startSkill,nominalTT:integral(startSkill,endSkill),warnings:assessInterval(startSkill,endSkill)};}
  function chipInFromTT(startSkill,nominalTT){validSkill(startSkill);nonnegative(nominalTT,'implant TT');const cap=integral(startSkill,MAX_SKILL);if(nominalTT>cap)throw new RangeError('implant exceeds supported domain');const endSkill=nominalTT===0?startSkill:nominalTT===cap?MAX_SKILL:bisect(e=>integral(startSkill,e),startSkill,MAX_SKILL,nominalTT);return chipIn(startSkill,endSkill);}
  function chipOut(startSkill,pointsRemoved){validSkill(startSkill);nonnegative(pointsRemoved,'points removed');if(pointsRemoved>continuousRemovablePoints(startSkill))throw new RangeError('Extraction must leave at least 1 skill point');const endSkill=startSkill-pointsRemoved,consumedEsiTT=integral(endSkill,startSkill);return {startSkill,endSkill,pointsRemoved,consumedEsiTT,filledImplantTT:EFFICIENCY*consumedEsiTT,warnings:[...assessInterval(endSkill,startSkill),...extractionWarnings(startSkill)]};}
  function solveConsumed(s,tt){validSkill(s);nonnegative(tt,'consumed TT');const max=continuousRemovablePoints(s),cap=integral(s-max,s);if(tt>cap+1e-9)throw new RangeError('unfeasible TT');if(tt===0)return 0;if(tt>=cap)return max;return bisect(n=>integral(s-n,s),0,max,tt);}
  function extractTargetFilledTT(startSkill,targetFilledTT){validSkill(startSkill);nonnegative(targetFilledTT,'target filled TT');const requiredConsumedTT=targetFilledTT/EFFICIENCY,exactPoints=solveConsumed(startSkill,requiredConsumedTT),max=maxRemovablePoints(startSkill);const ns=[...new Set([Math.min(max,Math.floor(exactPoints)),Math.min(max,Math.ceil(exactPoints))])];const candidates=ns.map(n=>{const r=chipOut(startSkill,n);return {...r,filledErrorPed:r.filledImplantTT-targetFilledTT,absFilledErrorPed:Math.abs(r.filledImplantTT-targetFilledTT)};});const recommended=candidates.reduce((a,b)=>a.absFilledErrorPed<=b.absFilledErrorPed?a:b);return {startSkill,targetFilledTT,requiredConsumedTT,exactPoints,recommended,candidates,wholePointTargetReachable:exactPoints<=max,warnings:[...assessInterval(startSkill-exactPoints,startSkill),...extractionWarnings(startSkill)]};}
  function previewEsiCapacity(startSkill,capacityPed){validSkill(startSkill);nonnegative(capacityPed,'capacity');const avail=integral(startSkill-continuousRemovablePoints(startSkill),startSkill),exactPoints=solveConsumed(startSkill,Math.min(capacityPed,avail)),max=maxRemovablePoints(startSkill);let floorN=Math.min(max,Math.floor(exactPoints));while(floorN>0&&chipOut(startSkill,floorN).consumedEsiTT>capacityPed+1e-9)floorN--;while(floorN<max&&chipOut(startSkill,floorN+1).consumedEsiTT<=capacityPed+1e-9)floorN++;const floorCandidate=chipOut(startSkill,floorN),nearestCandidate=chipOut(startSkill,Math.min(max,Math.round(exactPoints)));return {exactPoints,floorCandidate,nearestCandidate,nearestFitsCapacity:nearestCandidate.consumedEsiTT<=capacityPed+1e-9,cappedBySkill:capacityPed>=avail,warnings:[...assessInterval(startSkill-exactPoints,startSkill),...extractionWarnings(startSkill)]};}
  // Historical floor convention: true endpoints lie in [shown, shown+1).
  // Bounds are conservative closed limits of the half-open display boxes.
  // The midpoint estimate is an observation estimate, NEVER a rate shift.
  function integerDisplayBounds(start,end,nominalTT,tolerancePed=.005){
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end+1>MAX_SKILL)throw new RangeError('integer display boxes outside supported domain');
    nonnegative(nominalTT,'nominal TT');nonnegative(tolerancePed,'TT tolerance');
    const minTT=end>=start+1?integral(start+1,end):0;
    const maxTT=integral(start,end+1),midpointTT=integral(start+.5,end+.5);
    return {start,end,nominalTT,minTT,maxTT,midpointTT,compatible:minTT<=nominalTT+tolerancePed&&maxTT>=nominalTT-tolerancePed,tolerancePed,warnings:assessInterval(start,end+1)};
  }
  return Object.freeze({version:MODEL_VERSION,lowSkill,shift:0,maxTT,efficiency:EFFICIENCY,marginalRate,F,inverseF,integral,chipIn,chipInFromTT,chipOut,extractTargetFilledTT,previewEsiCapacity,integerDisplayBounds,assessInterval});
}
