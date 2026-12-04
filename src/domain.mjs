import {readFileSync} from 'node:fs';
import {skillGainTT,maxRemovablePoints,coverage,MAX_SKILL} from './conversion.mjs';
const load=n=>{try{return JSON.parse(readFileSync(new URL('../data/'+n+'.json',import.meta.url)));}catch(e){if(e.code==='ENOENT')throw Error('Reference data missing. Run npm run setup-data, or use the manual local catalogue setup described in README.md.');throw e;}};
export const skills=load('skills'),professions=load('professions'),byName=new Map(skills.map(s=>[s.name,s]));
export const isAttribute=n=>byName.get(n)?.category==='Attributes';
export const countsAsSkill=n=>!isAttribute(n)&&byName.get(n)?.category!=='Social';
export const isTradable=n=>!!byName.has(n)&&!isAttribute(n)&&!byName.get(n)?.custom&&!['Mentor','Sweat Gatherer','Promoter Rating','Reputation','Angler Intuition','Food Technology'].includes(n); // conservative provisional exclusions; not authoritative
export function professionLevels(values){return professions.map(p=>{let level=0,knownWeight=0,scannedWeight=0;const breakdown=p.skills.filter(s=>s.weight>0).map(s=>{let v=values[s.name],present=typeof v==='number'&&Number.isFinite(v);let contribution=present?v*s.weight*(isAttribute(s.name)?20:1)/10000:null;knownWeight+=s.weight;if(present){scannedWeight+=s.weight;level+=contribution;}return {...s,points:present?v:null,contribution};});const unknownWeights=p.skills.filter(s=>!Number.isFinite(s.weight)).map(s=>s.name);return {name:p.name,category:p.category,categoryProvisional:p.categoryProvisional,level:scannedWeight?level:null,knownWeight,scannedWeight,unknownWeights,complete:knownWeight===100&&scannedWeight===100&&unknownWeights.length===0,breakdown};});}
export function skillRows(values,markups={},esiMarkup=null,eligibility={}){return Object.entries(values).map(([name,points])=>{let category=byName.get(name)?.category??'Unknown',tt=null,extractablePoints=null,raw=null,net=null,estimate=null;let eligible=!!byName.has(name)&&!isAttribute(name)&&category!=='Social'&&(eligibility[name]==='confirmed'||(!eligibility[name]||eligibility[name]==='assumed')&&isTradable(name));if(eligible&&points<=MAX_SKILL){extractablePoints=maxRemovablePoints(points);tt=skillGainTT(points-extractablePoints,points);estimate=coverage(points)+(points>=2&&points<=2.10?"; minimum extraction eligibility uncertain — verify in game":"");let mu=markups[name];if(Number.isFinite(mu)&&mu>0){raw=tt*.9*mu/100;if(Number.isFinite(esiMarkup)&&esiMarkup>0)net=raw-tt*esiMarkup/100;}}return{name,category,points,extractablePoints,tt,raw,net,estimate,markup:markups[name]??null};});}
export function normalizeName(s){return s.trim().toLowerCase().replace(/[^a-z0-9]/g,'');}
export const canonical=new Map(skills.map(s=>[normalizeName(s.name),s.name]));
export function registerSkill(name){const v=Object.keys(cleanValues({[name]:0}))[0];if(!canonical.has(normalizeName(v))){const row={name:v,category:'Unknown',custom:true};skills.push(row);byName.set(v,row);canonical.set(normalizeName(v),v);}return canonical.get(normalizeName(v));}
// OCR-only resolver. Exact names first; a truncated label must identify a
// single known skill. No fuzzy substitutions or guessing between candidates.
export function resolveOCRName(text){
 const key=normalizeName(text), exact=canonical.get(key);
 const truncated=/(?:\.{2,}|…)[\s.]*$/.test(text.trim());
 if(exact&&!truncated)return exact;
 if(key.length<6)return undefined;
 const matches=[...canonical].filter(([name])=>name.startsWith(key));
 return matches.length===1?matches[0][1]:undefined;
}
export function validPoints(n){return typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=10000000;}
export function cleanValues(obj){if(!obj||typeof obj!=='object'||Array.isArray(obj))throw new Error('Expected skill map');let result=Object.create(null);for(let [name,v] of Object.entries(obj)){name=name.trim();if(!name||name.length>120||['__proto__','constructor','prototype'].includes(name)||!validPoints(v))throw new Error('Invalid skill: '+name);result[canonical.get(normalizeName(name))??name]=v;}return result;}

// Use exact historical HP contribution percentages for overlapping known skills,
// including the empirically supported Stamina rate of 0.0925 HP/point.
// Retain newer locally installed community contributors. This is an empirical model.
const hpRates=load('health-rates');
const legacyHpPercent=Object.freeze({
  "Agility": 2.5,
  "Intelligence": 1.25,
  "Psyche": 1.25,
  "Strength": 5,
  "Commando": 0.5,
  "Courage": 0.3125,
  "Coolness": 0.25,
  "Athletics": 0.1875,
  "Melee Combat": 0.1875,
  "Dexterity": 0.125,
  "Combat Sense": 0.125,
  "Perception": 0.0625,
  "Serendipity": 0.0625,
  "Combat Reflexes": 0.0625,
  "Handgun": 0.0625,
  "Rifle": 0.0625,
  "Weapons Handling": 0.0625,
  "Drilling": 0.0625,
  "Mining": 0.0625,
  "Prospecting": 0.0625,
  "Surveying": 0.0625,
  "Stamina": 9.25,
  "Heavy Weapons": 0.0625,
  "Spacecraft Pilot": 0.1875,
  "Spacecraft Weaponry": 0.0625,
  "Treasure Sense": 0.0625,
  "Artefact Preservation": 0.0625,
  "Manufacture Weapons": 0.03125,
  "Manufacture Armor": 0.03125,
  "Manufacture Attachments": 0.03125,
  "Texture Engineering": 0.03125,
  "Manufacture Methodology": 0.0625,
  "Industrialist": 0.125,
  "Martial Arts": 0.25,
  "Bravado": 0.05,
  "Make Textile": 0.03125,
  "Tailoring": 0.0625,
  "Coloring": 0.03125,
  "Glamor": 0.125,
  "Intuition": 0.0625,
  "Quickness": 0.03125,
  "Diagnosis": 0.03125,
  "Medical Therapy": 0.0625,
  "Doctor": 0.125,
  "Concentration": 0.03125,
  "Power Catalyst": 0.05,
  "Mindforce Harmony": 0.0625,
  "Force Merge": 0.125,
  "Engineering": 0.03125,
  "Scientist": 0.0625
});
function healthSkillName(values,name){
 const aliases=name==='Make Textile'||name==='Make Textiles'?['Make Textile','Make Textiles']:[name];
 return aliases.find(key=>Object.hasOwn(values,key)&&Number.isFinite(values[key])&&values[key]>=0)??aliases.find(key=>byName.has(key))??name;
}
function healthPoints(values,name){
 const key=healthSkillName(values,name);return Object.hasOwn(values,key)&&Number.isFinite(values[key])&&values[key]>=0?values[key]:null;
}
function hpBreakdown(values,rates){
 const seen=new Set(),breakdown=[];
 for(const [name,pointsPerHP] of Object.entries(rates)){
  const canonical=name==='Make Textiles'?'Make Textile':name;
  if(seen.has(canonical)||!Number.isFinite(pointsPerHP)||pointsPerHP<=0)continue;
  seen.add(canonical);
  const skillName=healthSkillName(values,name),points=healthPoints(values,skillName);
  breakdown.push({name:skillName,pointsPerHP,percent:100/pointsPerHP,points,contribution:points===null?null:points/pointsPerHP});
 }
 const captured=breakdown.filter(r=>r.contribution!==null),base=88,gained=captured.reduce((a,r)=>a+r.contribution,0);
 return {base,gained,estimated:captured.length?base+gained:null,knownCount:breakdown.length,capturedCount:captured.length,complete:captured.length===breakdown.length,breakdown};
}
export function healthEstimate(values){
 const exactRates=Object.fromEntries(Object.entries(legacyHpPercent).map(([name,p])=>[name,100/p]));
 const corrected={...exactRates};
 for(const [name,rate] of Object.entries(hpRates)){
  const canonical=name==='Make Textiles'?'Make Textile':name;
  if(!Object.hasOwn(corrected,canonical))corrected[canonical]=rate;
 }
 const primary=hpBreakdown(values,corrected);
 const legacy=hpBreakdown(values,exactRates);
 const observed=healthPoints(values,'Health');
 const difference=estimated=>observed!==null&&estimated!==null?estimated-observed:null;
 return {...primary,model:'HP-2026-exact-percent',observed,difference:difference(primary.estimated),legacy:{...legacy,difference:difference(legacy.estimated)}};
}
