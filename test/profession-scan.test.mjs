import test from 'node:test';
import assert from 'node:assert/strict';
import {parseProfessionLine,parseProfessionTotal,professionCheck,scanProfessions,professionRow,isProfessionAverage,resolveProfession,registerProfession,wholeLevelEvidence,fieldEvidence} from '../src/profession-scan.mjs';
import {importCSV,exportCSV} from '../src/csv.mjs';
import {skillRows,professionLevels,professions} from '../src/domain.mjs';
const line=(text,confidence=95)=>parseProfessionLine({text,confidence});
test('profession progress is converted to fractional levels, never an integer alone',()=>{
 assert.equal(line('Laser Sniper (Hit) 120 37%').level,120.37);
 assert.equal(line('Laser Sniper (Hit) 120 37.25%').level,120.3725);
 assert.equal(line('Laser Sniper (Hit) 120 0%').needsReview,false);
 assert.equal(line('Laser Sniper (Hit) 120').needsReview,true);
 assert.equal(line('Laser Sniper (Hit) 120 101%'),null);
 assert.equal(line('Laser Sniper 120 37%'),null);
 assert.equal(line('Evader 45.17').level,45.17);
});
test('profession completeness compares distinct achieved counts only',()=>{
 const expected={achieved:2,unachieved:6};
 let c=professionCheck({Evader:45.17,Dodger:32.83},expected);assert.equal(c.count,2);assert.equal(c.state,'matched');assert.equal(c.difference,0);
 assert.equal(professionCheck({Evader:45.17},expected).state,'remaining');
 assert.equal(professionCheck({Evader:45.17,Dodger:32.83,Brawler:1},expected).state,'excess');
 assert.equal(professionCheck({Evader:45.17},expected,1).state,'review');
 assert.equal(professionCheck({Evader:45.17},{value:78,decimals:0}).state,'unavailable');
 assert.deepEqual(parseProfessionTotal('COMBAT Achieved professions: 103 Unachieved professions: 6 1/6'),{achieved:103,unachieved:6});
 assert.equal(parseProfessionTotal('Unachieved professions: 6'),null);
 assert.equal(parseProfessionTotal('Total: 1,234.56'),null);
});
test('legacy CSV imports skill inputs only and derived export uses fractional values',()=>{
 const input='[Skills]\nRifle,10000.12,Combat\nAgility,100.25,Attributes\nHealth,999,Attributes\n[Professions]\nLaser Sniper (Hit),999,Combat\n[Totals]\nTotal,999\n';
 let r=importCSV(input);assert.deepEqual(r.rows.map(x=>[x.name,x.points]),[['Rifle',10000.12],['Agility',100.25]]);
 const csv=exportCSV(skillRows(Object.fromEntries(r.rows.map(x=>[x.name,x.points]))));assert.match(csv,/\[Professions\]/);assert.match(csv,/\[Totals\]/);assert.match(csv,/Rifle,10000.12,Combat/);assert.doesNotMatch(csv,/Health,999/);assert.doesNotMatch(csv,/Laser Sniper \(Hit\),999/);assert.equal(professionLevels({Rifle:10000.12,Agility:100.25}).find(p=>p.name==='Laser Sniper (Hit)').category,'Combat');
});

test('average rows are skipped regardless of numeric content; missing levels are reviewable',()=>{
 for(const name of ['Average','Combat Average','Average Combat','Avg.']){
  assert.equal(isProfessionAverage(name),true);
  assert.deepEqual(professionRow(name,'Master, 123','45.6%',98),{skip:'average'});
 }
 assert.equal(professionRow('Evader','Master, 123','45.6%',98).level,123.456);
 let row=professionRow('Evader','Master, 123','',90);assert.equal(row.level,null);assert.equal(row.wholeLevel,123);assert.equal(row.needsReview,true);
 row=professionRow('Evader','Master','45.6%',90);assert.equal(row.level,null);assert.equal(row.progressPercent,45.6);assert.equal(row.needsReview,true);
 assert.deepEqual(professionRow('Evader','Not achieved','0%',90),{skip:'unachieved'});
 const unknown=professionRow('Unknown','Master, 123','45.6%',98);assert.equal(unknown.unknown,true);assert.equal(unknown.needsReview,true);assert.equal(unknown.level,123.456);
});

test('updated catalogue, alias and complete achieved-count inference',()=>{
 assert.equal(professions.length,109);assert.equal(resolveProfession('Archaelogist'),'Archaeologist');assert.equal(resolveProfession('Archaeologist'),'Archaeologist');
 assert.equal(professionRow('Mindforce Chip Engineer','Novice, 9','49.9%',95).level,9.499);
 assert.equal(professionLevels({}).find(p=>p.name==='Mindforce Chip Engineer').level,null);
 const missing=professions.filter(p=>p.name!=='Evader').slice(0,4).map(p=>p.name);
 const values=Object.fromEntries(professions.filter(p=>!missing.includes(p.name)).map(p=>[p.name,0.1]));
 assert.equal(Object.keys(values).length,105);const expected={achieved:105,unachieved:4};
 assert.deepEqual(professionCheck(values,expected).inferredUnachieved,[...missing].sort());
 assert.equal(professionCheck(values,expected,1).inferredUnachieved,null);
 delete values.Evader;assert.equal(professionCheck(values,expected).inferredUnachieved,null);
 assert.equal(registerProfession('Future Profession','Combat'),'Future Profession');assert.equal(resolveProfession('Future Profession'),'Future Profession');assert.equal(professionLevels({}).find(p=>p.name==='Future Profession').level,null);
});

 test('profession confidence uses meaningful fields and retries without accepting conflicts',()=>{
 const rank=wholeLevelEvidence({text:'Great Grand Master, 122',confidence:30,words:['Great','Grand','Master,','122'],wordConfidences:[30,60,80,96]});assert.deepEqual(rank,{value:122,confidence:96});
 const r=(value,confidence)=>({value,confidence});assert.equal(fieldEvidence(r('Mounted Laser (Hit)',80),r('Mounted Laser (Hit)',80)).trusted,true);assert.equal(fieldEvidence(r('Mounted Laser (Hit)',53),r('Mounted Laser (Hit)',89)).trusted,true);assert.equal(fieldEvidence(r(122,80),null).trusted,false);assert.deepEqual(fieldEvidence(r(122,80),r(123,95)),{trusted:false,conflict:true});assert.equal(fieldEvidence(r(null,0),r(0,95)).trusted,true);
 assert.equal(professionRow('Mounted Laser (Hit)','Master, 122','34.0%',80,true).needsReview,false);assert.equal(professionRow('Unrecognised','Master, 122','34.0%',80,true).needsReview,true);
 });
