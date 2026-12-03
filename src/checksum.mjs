// Candidate game total rule based on a complete CSV reconciliation: named whole points, including attributes/Health, excluding Social and the unnamed placeholder. Confirm in live game.
import {countsAsSkill,isAttribute} from "./domain.mjs";
export function parseGameTotal(text){
  const flat=String(text).replace(/\s+/g,' ');
  // Explicitly require all categories; never interpret a category subtotal.
  if(!/\bALL\s+CATEGORIES\b/i.test(flat)||/\btotal\s+skill\s+points\s+in\s+category\b/i.test(flat))return null;
  const matches=[...flat.matchAll(/\bTotal\s*:\s*(\d{1,3}(?:,\d{3})+|\d+)(?![\d,.])/gi)];
  if(matches.length!==1)return null;
  const total=Number(matches[0][1].replace(/,/g,''));
  return Number.isSafeInteger(total)&&total>=0&&total<=1000000000?total:null;
}
export function recordGameTotal(observation,reads){
  const valid=reads.filter(v=>Number.isSafeInteger(v)&&v>=0);
  if(!valid.length)return;
  const distinct=[...new Set(valid)];
  for(const v of distinct)observation.counts[v]=(observation.counts[v]??0)+valid.filter(n=>n===v).length;
}
export function gamePointTotals(values,names=Object.keys(values)){
 const included=[...new Set(names)].filter(n=>Object.hasOwn(values,n)&&(countsAsSkill(n)||isAttribute(n)));
 return {exact:included.reduce((a,n)=>a+values[n],0),whole:included.reduce((a,n)=>a+Math.floor(values[n]),0)};
}
export function checksum(values,captured,pending,observation){
  const names=[...captured].filter(n=>Object.hasOwn(values,n));
  const unnamedPoints=observation.unnamedPoints??0;
  const sum=gamePointTotals(values,names).whole;
  const includedAttributes=names.filter(isAttribute).reduce((a,n)=>a+Math.floor(values[n]),0);
  const excludedSocial=names.filter(n=>!countsAsSkill(n)&&!isAttribute(n)).reduce((a,n)=>a+Math.floor(values[n]),0);
  const totals=Object.entries(observation.counts).map(([v,count])=>({v:Number(v),count}));
  let conflict=totals.length>1&&observation.manual===null;
  let expected=observation.manual??(totals.length===1?totals[0].v:null);
  let confirmed=observation.manual!==null||(totals.length===1&&totals[0].count>=2);
  let difference=expected===null?null:expected-sum;
  let state=conflict?'conflict':expected===null?'unavailable':!confirmed?'unconfirmed':pending.length?'review':difference===0?'matched':difference>0?'remaining':'excess';
  return {rule:"named-points-v2",state,expected,sum,difference,includedAttributes,excludedSocial,unnamedPoints,confirmed,source:observation.manual!==null?'manual':totals.length?'ocr':null,captured:names.length,observed:totals.map(x=>x.v)};
}
export const newObservation=()=>({manual:null,counts:{},unnamedPoints:0});
