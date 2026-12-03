import test from 'node:test';import assert from 'node:assert/strict';import {consensus,pairLines,readSkillName} from '../src/ocr.mjs';
const row=(points,pointsConfidence=76,nameConfidence=95,unknown=false)=>({name:'Handgun',points,pointsConfidence,nameConfidence,unknown});
test('two agreeing OCR passes outweigh one conflicting read',()=>{const r=consensus([row(27516.72),row(27516.72,90),row(27916.72,97)]);assert.equal(r.points,27516.72);assert.equal(r.votes,2);assert.equal(r.needsReview,false);});
test('unresolved disagreement, unknown names and low confidence still need review',()=>{assert.equal(consensus([row(10),row(11),row(12)]).needsReview,true);assert.equal(consensus([row(10,40),row(10,60)]).needsReview,true);assert.equal(consensus([row(10,90,95,true),row(10,90,95,true)]).needsReview,true);assert.equal(consensus([row(10)]).needsReview,true);});

test('a single valid known-skill reading at 85% or higher needs no review',()=>{for(const confidence of [85,91,96])assert.equal(consensus([null,row(9975.77,confidence),null]).needsReview,false);assert.equal(consensus([row(9851.69,96)]).needsReview,false);assert.equal(consensus([row(10,84)]).needsReview,true);assert.equal(consensus([row(10,96,84)]).needsReview,true);assert.equal(consensus([row(10,96,95,true)]).needsReview,true);assert.equal(consensus([row(10,96),row(11,91)]).needsReview,true);});

import {resolveOCRName} from '../src/domain.mjs';
test('truncated skill names resolve only to unique prefixes',()=>{
 const name='Explosive Projectile Weaponry Technology';
 for(const input of ['Explosive Projectile Weaponry Tec...', 'Explosive Projectile Weaponry Tec…','Explosive Projectile Weaponry Tec','explosive projectile weaponry tec . . .'])assert.equal(resolveOCRName(input),name);
 assert.equal(resolveOCRName('Melee Damage Assess...'),'Melee Damage Assessment');
 assert.equal(resolveOCRName('Manufacture ...'),undefined);
 assert.equal(resolveOCRName('Fishing...'),undefined);
 assert.equal(resolveOCRName('Fishing'),'Fishing');
 assert.equal(resolveOCRName('Expl'),undefined);
 assert.equal(resolveOCRName('Unrecognised skill'),undefined);
 const result=pairLines([{text:'Explosive Projectile Weaponry Tec...',y:40,height:20,confidence:96}],[{text:'1.26',y:40,height:20,confidence:94}]);
 assert.equal(result.rows[0].name,name);assert.equal(result.rows[0].unknown,false);assert.equal(result.rows[0].points,1.26);assert.equal(consensus(result.rows).needsReview,false);
});

test('low confidence clipped token does not override a unique confident full-word prefix',()=>{
 const n={text:'Explosive Projectile Weaponry Tec...',words:['Explosive','Projectile','Weaponry','Tec...'],wordConfidences:[96,96,96,27],confidence:27,y:40,height:20};
 const r=pairLines([n],[{text:'1.26',y:40,height:20,confidence:96}]).rows[0];assert.equal(r.nameConfidence,96);assert.equal(consensus([r]).needsReview,false);
 assert.equal(readSkillName({text:'Manufacture Armor...',words:['Manufacture','Armor...'],wordConfidences:[96,27],confidence:27}).confidence,27);
 assert.equal(consensus([{...r,pointsConfidence:50}]).needsReview,true);
});

import {decimalRiskRows,verifyIntegerReading} from '../src/ocr.mjs';
test('integer verification is independent of sort order and skill values',()=>{const rows=[131,1.34,1000,13,1.28,2,0].map(points=>({points}));assert.deepEqual(decimalRiskRows(rows).map(r=>r.points),[131,1000,13,2,0]);assert.deepEqual(decimalRiskRows([...rows].reverse()).map(r=>r.points),[0,2,13,1000,131]);});
test('independent cell readings can correct dropped decimals but never guess them',()=>{const original={...row(131,96),y:5,readings:[131,131]};const read=(n,votes=2)=>({...row(n,96),votes,needsReview:false,readings:[n,n]});assert.equal(verifyIntegerReading(original,read(1.31)).points,1.31);assert.equal(verifyIntegerReading(original,read(131)).needsReview,undefined);assert.equal(verifyIntegerReading(original,read(1.31,1)).points,131);assert.equal(verifyIntegerReading(original,read(1.31,1)).needsReview,true);assert.equal(verifyIntegerReading(original,null).needsReview,true);});

import {retryRow} from '../src/ocr.mjs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
test('unknown name from isolated row is surfaced for review rather than dropped',{skip:spawnSync('tesseract',['--version']).status!==0},async()=>{
 const sharp=createRequire(import.meta.url)('sharp');
 const render=async text=>sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="650" height="90"><rect width="650" height="90" fill="white"/><text x="12" y="62" font-family="DejaVu Sans" font-size="42" fill="black">${text}</text></svg>`)).png().toBuffer();
 const n=await render('Future Quantum Skill'),p=await render('123.45');
 const r=await retryRow(n,[p,p],n);assert.equal(r.row.name,'Future Quantum Skill');assert.equal(r.row.points,123.45);assert.equal(r.row.unknown,true);assert.equal(r.row.needsReview,true);
});
