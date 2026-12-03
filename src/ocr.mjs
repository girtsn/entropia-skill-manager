import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {resolveOCRName,normalizeName,validPoints} from './domain.mjs';
let worker;
async function jsOCR(buffer,numeric=false,psm=6){const {createWorker}=await import('tesseract.js');if(!worker){worker=await createWorker('eng',1,{cachePath:fileURLToPath(new URL('../runtime/',import.meta.url))});}await worker.setParameters({user_defined_dpi:'300',tessedit_pageseg_mode:String(psm),tessedit_char_whitelist:typeof numeric==='string'?numeric:numeric?'0123456789.,':''});let r=await worker.recognize(buffer,{}, {tsv:true});return r.data.tsv;}
function nativeOCR(buffer,numeric=false,psm=6){return new Promise((resolve,reject)=>{const p=spawn(process.env.TESSERACT_PATH||'tesseract',['stdin','stdout','--psm',String(psm),'--dpi','300',...(numeric?['-c','tessedit_char_whitelist='+(typeof numeric==='string'?numeric:'0123456789.,')]:[]),'tsv'],{windowsHide:true});let out='',err='';p.stdout.on('data',d=>out+=d);p.stderr.on('data',d=>err+=d);p.on('error',reject);p.stdin.on('error',()=>{});let timer=setTimeout(()=>{p.kill();reject(new Error('OCR timeout'));},30000);p.on('close',c=>{clearTimeout(timer);c===0?resolve(out):reject(new Error(err||'OCR failed'));});p.stdin.end(buffer);});}
async function run(buffer,numeric=false,psm=6){try{return await nativeOCR(buffer,numeric,psm);}catch(e){if(e.code!=='ENOENT')throw e;try{return await jsOCR(buffer,numeric,psm);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')throw new Error('OCR unavailable. Run npm install or install Tesseract and set TESSERACT_PATH.');throw e;}}}
export async function readHeader(buffer){return lines(await run(buffer)).map(x=>x.text).join(' ');}
export function lines(tsv){let groups=new Map();for(let l of tsv.split(/\r?\n/).slice(1)){let a=l.split('\t');if(a[0]!=='5'||!a[11]?.trim())continue;let k=a.slice(1,5).join('.'),y=+a[7]+ +a[9]/2,g=groups.get(k)??{words:[],ys:[],conf:[],height:+a[9]};g.words.push(a[11]);g.ys.push(y);g.conf.push(+a[10]);groups.set(k,g);}return [...groups.values()].map(g=>({text:g.words.join(' '),y:g.ys.reduce((a,b)=>a+b,0)/g.ys.length,confidence:Math.min(...g.conf),height:g.height,words:g.words,wordConfidences:g.conf})).sort((a,b)=>a.y-b.y);}
// A clipped last word can have low confidence because of the ellipsis.
// Ignore that token's confidence only if the preceding whole words already
// uniquely identify the same skill. Numeric confidence is never relaxed.
export function readSkillName(line){
 const name=resolveOCRName(line.text);let confidence=line.confidence;
 if(name&&normalizeName(name)!==normalizeName(line.text)&&line.words?.length>=3){
   const prefix=line.words.slice(0,-1).join(' ');
   if(resolveOCRName(prefix)===name)confidence=Math.max(confidence,Math.min(...line.wordConfidences.slice(0,-1)));
 }
 return {name,confidence};
}
export function pairLines(names,points){let used=new Set(),errors=[],rows=[];for(let n of names){let options=points.map((p,i)=>({...p,i,d:Math.abs(p.y-n.y)})).filter(p=>!used.has(p.i)).sort((a,b)=>a.d-b.d);let p=options[0];if(!p||p.d>Math.max(n.height,p.height)*1.4){errors.push(`No matching points: ${n.text}`);continue;}used.add(p.i);let raw=p.text.replace(/\s/g,'');let {name,confidence:nameConfidence}=readSkillName(n);let val=/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(raw)?Number(raw.replace(/,/g,'')):NaN;if(!validPoints(val)){errors.push(`Unreadable points: ${n.text} / ${p.text}`);continue;}rows.push({name:name??n.text,y:n.y,points:val,confidence:Math.min(nameConfidence,p.confidence),nameConfidence,pointsConfidence:p.confidence,unknown:!name});}for(let [i,p] of points.entries())if(!used.has(i))errors.push(`Unmatched numeric value: ${p.text}`);return {rows,errors};}
// Independent preprocessing passes are votes, not automatic proof of correctness.
export function consensus(rows){const available=rows.filter(Boolean);if(!available.length)return null;const groups=new Map();for(const row of available){const g=groups.get(row.points)??[];g.push(row);groups.set(row.points,g);}const ranked=[...groups.values()].sort((a,b)=>b.length-a.length||Math.max(...b.map(r=>r.pointsConfidence))-Math.max(...a.map(r=>r.pointsConfidence)));const winner=ranked[0],best=winner.reduce((a,b)=>a.pointsConfidence>=b.pointsConfidence?a:b);const votes=winner.length,readings=available.map(r=>r.points);const trusted=!best.unknown&&((votes>=2&&best.pointsConfidence>=65&&best.nameConfidence>=60)||(available.length===1&&best.pointsConfidence>=85&&best.nameConfidence>=85));return {...best,confidence:Math.min(best.nameConfidence,best.pointsConfidence),votes,readings,needsReview:!trusted,alternative:ranked[1]?.[0]?.points,reviewReason:trusted?'':ranked.length>1?'OCR passes disagree':votes===1?'Single reading below 85% confidence':'Low recognition confidence'};}
let busy=false;
export async function scan(names,points,pointsAlternative,pointsThird){if(busy)throw new Error('OCR is busy');busy=true;try{const nameLines=lines(await run(names)).filter(n=>/[a-zA-Z]/.test(n.text));const passes=[];for(const variant of [points,pointsAlternative,pointsThird].filter(Boolean)){passes.push(pairLines(nameLines,lines(await run(variant,true)).filter(p=>/\d/.test(p.text))));}const keys=[...new Set(passes.flatMap(p=>p.rows.map(r=>r.name)))];const rows=keys.map(name=>consensus(passes.map(p=>p.rows.find(r=>r.name===name))));const errors=passes.reduce((a,b)=>a.errors.length<=b.errors.length?a:b).errors;return {rows,errors};}finally{busy=false;}}

// Retry only a geometry-confirmed row; never OCR the surrounding game screen.
export async function retryRow(nameImage,pointImages,nameAlternative){
 let names=lines(await run(nameImage,false,7));const nameRead=()=>readSkillName({text:names.map(x=>x.text).join(' '),confidence:Math.min(...names.map(x=>x.confidence)),words:names.flatMap(x=>x.words),wordConfidences:names.flatMap(x=>x.wordConfidences)});let {name,confidence:nameConfidence}=nameRead();let rawName=names.map(x=>x.text).join(' ').trim();if(!name&&nameAlternative){const original=names;names=lines(await run(nameAlternative,false,7));const retry=nameRead();const rawRetry=names.map(x=>x.text).join(' ').trim();if(retry.name||rawRetry&&(!rawName||retry.confidence>=nameConfidence)){name=retry.name;nameConfidence=retry.confidence;rawName=rawRetry;}else names=original;}const unknown=!name;if(!name&&/[a-zA-Z]/.test(rawName))name=rawName;if(!name)return {row:null,reason:'skill name unreadable'};
 const votes=[];for(const image of pointImages){const p=lines(await run(image,true,7));const raw=p.map(x=>x.text).join('').replace(/\s/g,'');const v=/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(raw)?Number(raw.replace(/,/g,'')):NaN;if(validPoints(v))votes.push({name,points:v,nameConfidence,pointsConfidence:Math.min(...p.map(x=>x.confidence)),unknown});}
 return {row:consensus(votes),reason:votes.length?'':'points unreadable',name};
}

// Verify the numeric cell of a visually blank name row independently.
export async function retryBlankPoints(images){let votes=0;for(const image of images){const p=lines(await run(image,true,7));if(p.map(x=>x.text).join('').trim()==='1'&&p.every(x=>x.confidence>=65))votes++;}return votes;}

// An integer reading is valid, but can also result from a dropped decimal.
// Check each numeric cell independently; never use row ordering or neighbors.
export function decimalRiskRows(rows){return rows.filter(r=>Number.isInteger(r.points));}

// Reconcile independent, punctuation-preserving reads with the original.
// An actual decimal read is required; never divide a value to fit the checksum.
export function verifyIntegerReading(original,verified){
 if(!verified)return {...original,needsReview:true,reviewReason:'Integer reading could not be independently verified'};
 if(verified.points===original.points&&!verified.needsReview)return original;
 if(verified.points!==original.points&&!verified.needsReview&&verified.votes>=2)return {...verified,y:original.y};
 return {...original,needsReview:true,reviewReason:'Numeric cell readings disagree — check punctuation',readings:[...new Set([...(original.readings??[original.points]),...(verified.readings??[verified.points])])],alternative:verified.points===original.points?undefined:verified.points};
}
export async function readTextLines(buffer,psm=6,whitelist=false){return lines(await run(buffer,whitelist,psm));}
