import {createRequire} from 'node:module';
import {professions,normalizeName,validPoints} from './domain.mjs';
import {readTextLines} from './ocr.mjs';
import {recognizePercent} from './profession-percent.mjs';
import {checkRegion,defaults} from './image.mjs';
const require=createRequire(import.meta.url),sharp=require('sharp');
const names=new Map(professions.map(p=>[normalizeName(p.name),p.name]));
export const categories=['Combat','Construction','Resource Collecting','Mindforce','Miscellaneous'];
names.set(normalizeName('Archaelogist'),'Archaeologist');
export function resolveProfession(name){return names.get(normalizeName(name));}
export function registerProfession(name,category='Unclassified'){
 name=String(name).trim();if(!name||name.length>120||!normalizeName(name)||['__proto__','constructor','prototype'].includes(name)||isProfessionAverage(name))throw Error('Invalid profession name');
 const existing=resolveProfession(name);if(existing)return existing;
 const p={name,category:categories.includes(category)?category:'Unclassified',categoryProvisional:true,skills:[],custom:true};professions.push(p);names.set(normalizeName(name),name);return name;
}
// Category averages are summary rows, not professions (even when they have a rank/percentage).
export function isProfessionAverage(...parts){return parts.some(p=>/\baverages?\b|\bavg\b/i.test(String(p??'')));}
export function professionRow(name,rank,progress,confidence,verified=false){
 if(isProfessionAverage(name,rank))return {skip:'average'};
 const canonical=resolveProfession(name);
 if(/\b(?:unachieved|not achieved|not available)\b/i.test(rank))return {skip:'unachieved'};
 if(!canonical&&!normalizeName(name))return null;
 const l=rank.trim().match(/(?:^|[ ,])([0-9]{1,4})$/), p=progress.replace(/\s/g,'').match(/^(\d{1,3}(?:\.\d{1,4})?)%$/);
 const wholeLevel=l?+l[1]:null,progressPercent=p&&+p[1]<=100?+p[1]:null;
 return {name:canonical??name.trim(),unknown:!canonical,wholeLevel,progressPercent,level:wholeLevel!==null&&progressPercent!==null?Number((wholeLevel+progressPercent/100).toFixed(6)):null,confidence,needsReview:!canonical||(!verified&&confidence<85)||wholeLevel===null||progressPercent===null,reviewReason:!canonical?'Unknown profession — confirm or correct name':wholeLevel===null?'Whole level unreadable':progressPercent===null?'Progress percentage unreadable':!verified&&confidence<85?'Low OCR confidence':null};
}
// Confidence in descriptive rank words is irrelevant; only the numeric token matters.
export function wholeLevelEvidence(read){
 const m=read.text.trim().match(/(?:^|[ ,])([0-9]{1,4})$/);
 if(!m)return {value:null,confidence:0};
 const last=read.words?.at(-1),lastConfidence=read.wordConfidences?.at(-1);
 return {value:Number(m[1]),confidence:last===m[1]&&Number.isFinite(lastConfidence)?lastConfidence:read.confidence};
}
// A high-confidence single read is sufficient; two agreeing medium-confidence
// reads are sufficient too. A contradictory valid read must be reviewed.
export function fieldEvidence(first,second){
 if(second&&first.value!==null&&second.value!==null&&first.value!==second.value)return {trusted:false,conflict:true};
 const available=[first,second].filter(r=>r&&r.value!==null);
 return {trusted:available.some(r=>r.confidence>=85)||available.length===2&&available.every(r=>r.confidence>=60)&&Math.max(...available.map(r=>r.confidence))>=65,conflict:false};
}
// Require a known profession name at the beginning and a numeric level at the end.
// A rank or other text may be between the two; no interpretation of progress bars.
export function parseProfessionLine(line){
 const t=line.text.trim();if(isProfessionAverage(t))return null;
 // Game displays whole level and progress to the next level separately.
 const progress=t.match(/(?:\s|:)(\d{1,4})\s+(\d{1,3}(?:\.\d{1,4})?)\s*%\s*$/);
 const decimal=t.match(/(?:\s|:)(\d{1,4})(?:\.(\d{1,4}))?\s*$/);
 const m=progress??decimal;if(!m)return null;
 const prefix=t.slice(0,m.index).trim(),key=normalizeName(prefix);
 const matches=[...names].filter(([k])=>key.startsWith(k)).sort((a,b)=>b[0].length-a[0].length);
 if(!matches.length)return null;
 const [k,name]=matches[0];if(/\d/.test(key.slice(k.length)))return null;
 const percent=progress?Number(m[2]):decimal[2]?Number('0.'+decimal[2])*100:null;
 if(percent!==null&&(percent<0||percent>100))return null;
 const level=Number(m[1])+(percent??0)/100;
 if(!validPoints(level)||level>10000)return null;
 return {name,level,wholeLevel:Number(m[1]),progressPercent:percent,confidence:line.confidence,needsReview:line.confidence<85||percent===null};
}
// These are global profession counts, not sums of levels.
export function parseProfessionTotal(text){
 const flat=String(text).replace(/\s+/g,' ');
 const achieved=[...flat.matchAll(/\bachieved\s+professions\s*:\s*(\d{1,4})(?!\d)/gi)];
 const unachieved=[...flat.matchAll(/\bunachieved\s+professions\s*:\s*(\d{1,4})(?!\d)/gi)];
 if(achieved.length!==1||unachieved.length>1)return null;
 return {achieved:Number(achieved[0][1]),unachieved:unachieved.length?Number(unachieved[0][1]):null};
}
export function professionCheck(values,expected,reviewCount=0){
 const count=new Set(Object.keys(values).map(n=>resolveProfession(n)??n)).size;
 // Ignore numeric totals persisted by v0.1.11; they were not counts.
 const target=Number.isSafeInteger(expected?.achieved)&&expected.achieved>=0?expected.achieved:null;
 const unachieved=Number.isSafeInteger(expected?.unachieved)&&expected.unachieved>=0?expected.unachieved:null;
 const difference=target===null?null:target-count;
 const state=reviewCount?'review':target===null?'unavailable':difference===0?'matched':difference>0?'remaining':'excess';
 const catalogCount=professions.length, expectedCatalog=target!==null&&unachieved!==null?target+unachieved:null;
 const catalogDifference=expectedCatalog===null?null:catalogCount-expectedCatalog;
 const observed=new Set(Object.keys(values).map(n=>resolveProfession(n)??n));
 const missing=professions.filter(p=>!observed.has(p.name)).map(p=>p.name).sort();
 const inferredUnachieved=state==='matched'&&catalogDifference===0&&missing.length===unachieved?missing:null;
 return {count,expected:target,unachieved,difference,state,catalogCount,catalogDifference,inferredUnachieved};
}
// Profession tables have two dividers, a checkbox, and a progress bar.
// Detect their actual header and row separators instead of reading the window as prose.
export function locateProfessionTable(data,width,height,channels=3){
 const rule=(x,y)=>{const i=(y*width+x)*channels,r=data[i],g=data[i+1],b=data[i+2];return (Math.min(r,g,b)>=29&&Math.max(r,g,b)<=160&&Math.max(r,g,b)-Math.min(r,g,b)<=20)||(g>100&&g>r*1.15&&g>b*1.4);};
 // Gather individual horizontal runs: background pixels can extend one end of a rule,
 // so do not require identical endpoints for every row.
 const runs=[];const minimum=Math.max(180,width*.22);
 for(let y=0;y<height;y++){
  let start=-1,last=-1;const add=()=>{if(start>=0&&last-start+1>=minimum)runs.push({left:start,right:last,y});};
  for(let x=0;x<width;x++)if(rule(x,y)){if(start<0)start=x;else if(x-last>5){add();start=x;}last=x;}add();
 }
 const overlap=(r,l,h)=>Math.max(0,Math.min(r.right,h)-Math.max(r.left,l)+1)/(h-l+1);
 const out=[];
 for(let i=0;i<runs.length;i++){
  const h=runs[i];
  for(let j=i+1;j<runs.length;j++){
   const t=runs[j],hh=t.y-h.y;if(hh>65)break;if(hh<12)continue;
   const left=Math.max(h.left,t.left),right=Math.min(h.right,t.right),w=right-left+1;
   if(w<minimum||w<.85*Math.max(h.right-h.left+1,t.right-t.left+1))continue;
   const header=h.y,top=t.y;let div=[];
   for(let x=left+Math.round(w*.17);x<left+w*.88;x++){let n=0;for(let y=header+2;y<top-2;y++)if(rule(x,y))n++;if(n>=(hh-4)*.85){if(div.length&&x-div.at(-1).at(-1)<=3)div.at(-1).push(x);else div.push([x]);}}
   if(div.length!==2)continue;const [a,b]=div.map(v=>v[Math.floor(v.length/2)]);if((a-left)/w<.2||(a-left)/w>.45||(b-left)/w<.55||(b-left)/w>.8)continue;
   const ys=[];for(let k=j+1;k<runs.length;k++){const r=runs[k];if(r.y<=top+3||overlap(r,left,right)<.94)continue;if(!ys.length||r.y-ys.at(-1)>3)ys.push(r.y);}
   for(const step of ys.map(y=>y-top).filter(d=>d>=hh*1.5&&d<=hh*2.4)){
    const edges=[top];for(const y of ys){const k=edges.length;if(Math.abs(y-(top+k*step))<=Math.max(5,k*1.2))edges.push(y);else if(y>top+k*step+Math.max(5,k*1.2))break;}
    if(edges.length<2)continue;const bottom=edges.at(-1);
    if(![a,b].every(x=>{let n=0;for(let y=top+3;y<bottom-3;y++)if([-3,-2,-1,0,1,2,3].some(d=>rule(x+d,y)))n++;return n>=(bottom-top-6)*.85;}))continue;
    out.push({left,right,header,top,bottom,edges,a,b,step,score:w*(edges.length-1)});
   }
  }
 }
 return out.sort((a,b)=>b.score-a.score)[0]??null;
}
export async function scanProfessions(buffer,region=defaults){
 checkRegion(region);const m=await sharp(buffer,{limitInputPixels:30000000}).metadata();const left=Math.round(m.width*region.x),top=Math.round(m.height*region.y),width=Math.min(m.width-left,Math.round(m.width*region.w)),height=Math.min(m.height-top,Math.round(m.height*region.h));
 const {data,info}=await sharp(buffer).extract({left,top,width,height}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
 const box=locateProfessionTable(data,width,height,info.channels);
 if(!box)return {rows:[],total:null,errors:['Profession table geometry not recognised. Open the Professions tab and capture the full window.']};
 const {a,b,edges,step}=box,w=box.right-box.left+1;
 async function crop(x1,x2,y1,y2,factor=3,threshold=null){
  const cw=x2-x1,ch=y2-y1;const gray=await sharp(data,{raw:info}).extract({left:x1,top:y1,width:cw,height:ch}).greyscale().raw().toBuffer();
  const hist=new Uint32Array(256);for(const v of gray)hist[v]++;let base=0,high=255,n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>=gray.length*.5){base=i;break;}}n=0;for(let i=255;i>=0;i--){n+=hist[i];if(n>=Math.max(3,gray.length*.003)){high=i;break;}}
  const pixels=Buffer.from(gray.map(v=>255-Math.max(0,Math.min(255,Math.round((v-base)*255/Math.max(20,high-base))))));
  let p=sharp(pixels,{raw:{width:cw,height:ch,channels:1}}).resize({width:Math.round(cw*factor),height:Math.round(ch*factor)});if(threshold!==null)p=p.threshold(threshold);return p.extend({top:10,bottom:10,left:10,right:10,background:'#fff'}).png().toBuffer();
 }
 const header=(await readTextLines(await crop(box.left+5,b-3,box.header+3,box.top-3,2),6)).map(x=>x.text).join(' ');
 let headerOK=/profession\s*name/i.test(header)&&/rank/i.test(header);
 if(!headerOK){const h1=(await readTextLines(await crop(box.left+5,a-4,box.header+2,box.top-2,4,170),7)).map(x=>x.text).join(' ');const h2=(await readTextLines(await crop(a+4,b-4,box.header+2,box.top-2,4,170),7)).map(x=>x.text).join(' ');headerOK=/profession/i.test(h1)&&/rank/i.test(h2);if(!headerOK)return {rows:[],total:null,errors:['Profession table header not confirmed: '+header+' / '+h1+' / '+h2]};}
 const rows=[],errors=[];let unachievedRows=0,averageRows=0;
 const text=async(x1,x2,y1,y2,factor=3,threshold=null,whitelist=false)=>{const ls=await readTextLines(await crop(x1,x2,y1,y2,factor,threshold),7,whitelist);return {text:ls.map(x=>x.text).join(' '),confidence:ls.length?Math.min(...ls.map(x=>x.confidence)):0,words:ls.flatMap(x=>x.words??[]),wordConfidences:ls.flatMap(x=>x.wordConfidences??[])};};
 for(let i=0;i<edges.length-1;i++){
  const y1=edges[i]+5,y2=edges[i+1]-5;
  let name=await text(box.left+Math.round(step*.8),a-4,y1,y2),rank=await text(a+4,b-4,y1,y2),progress;
  if(isProfessionAverage(name.text,rank.text)){averageRows++;continue;}
  let canonical=resolveProfession(name.text);if(!canonical){const retry=await text(box.left+Math.round(step*.8),a-4,y1,y2,4,170);if(resolveProfession(retry.text)||retry.text&&retry.confidence>=name.confidence)name=retry;canonical=resolveProfession(name.text);}
  if(!canonical){const wide=await text(box.left+5,a-4,y1,y2,4,170);if(isProfessionAverage(wide.text)){averageRows++;continue;}}
  if(isProfessionAverage(name.text,rank.text)){averageRows++;continue;}
  if(/\b(?:unachieved|not achieved|not available)\b/i.test(rank.text)){unachievedRows++;continue;}
  const progressRead=t=>t.replace(/\s/g,'').match(/^(\d{1,3}(?:\.\d{1,4})?)%$/);
  const px1=box.right-Math.round(w*.055),px2=box.right-4;
  const gray=await sharp(data,{raw:info}).extract({left:px1,top:y1,width:px2-px1,height:y2-y1}).greyscale().raw().toBuffer();
  const visual=recognizePercent(gray,px2-px1,y2-y1);
  let progressReads=[];
  if(visual){progress={text:visual.text,confidence:null};progressReads=visual.reads;}
  else{
   // OCR fallback on the isolated cell, with a dedicated numeric whitelist.
   const first=await text(px1,px2,y1,y2,4,null,'0123456789.%');
   const second=await text(px1,px2,y1,y2,5,180,'0123456789.%');
   progressReads=[first.text,second.text];
   const valid=[first,second].filter(r=>{const m=progressRead(r.text);return m&&Number(m[1])<=100;});
   if(!valid.length){const third=await text(px1,px2,y1,y2,4);progressReads.push(third.text);progress=third;}
   else if(valid.length===2&&Number(progressRead(valid[0].text)[1])!==Number(progressRead(valid[1].text)[1])){progress={text:'',confidence:0};}
   else progress=valid.sort((a,b)=>b.confidence-a.confidence)[0];
  }
  // Retry only fields with weak evidence; do not retry rank prose simply
  // because an irrelevant word was misread. Preserve contradictory readings.
  const firstName={value:resolveProfession(name.text)??null,confidence:name.confidence};
  let nameRetry=null;
  if(firstName.value!==null&&firstName.confidence<85){
   const retry=await text(box.left+Math.round(step*.8),a-4,y1,y2,4,170);
   nameRetry={value:resolveProfession(retry.text)??null,confidence:retry.confidence};
  }
  const nameEvidence=fieldEvidence(firstName,nameRetry);
  const firstLevel=wholeLevelEvidence(rank);let levelRetry=null;
  if(firstLevel.value===null||firstLevel.confidence<85){
   const retry=await text(a+4,b-4,y1,y2,4,170);levelRetry=wholeLevelEvidence(retry);
   if(firstLevel.value===null&&levelRetry.value!==null)rank=retry;
  }
  const levelEvidence=fieldEvidence(firstLevel,levelRetry);
  const verified=nameEvidence.trusted&&levelEvidence.trusted&&(visual||progress.confidence>=85);
  const confidence=Math.min(Math.max(firstName.confidence,nameRetry?.value===firstName.value?nameRetry.confidence:0),Math.max(firstLevel.confidence,levelRetry&&levelRetry.value!==null&&(firstLevel.value===null||levelRetry.value===firstLevel.value)?levelRetry.confidence:0),...(visual?[]:[progress.confidence]));
  const result=professionRow(name.text,rank.text,progress.text,confidence,verified);
  if(result&&!result.skip){
   result.progressMethod=visual?'pixel glyphs':'OCR fallback';result.progressReads=progressReads;
   result.nameReads=[firstName,nameRetry].filter(Boolean);result.levelReads=[firstLevel,levelRetry].filter(Boolean);
   if(nameEvidence.conflict||levelEvidence.conflict){result.needsReview=true;result.reviewReason=nameEvidence.conflict?'Profession name readings disagree':'Whole level readings disagree';}
   else if(!nameEvidence.trusted&&canonical){result.needsReview=true;result.reviewReason='Profession name needs verification';}
   else if(!levelEvidence.trusted&&result.wholeLevel!==null&&canonical){result.needsReview=true;result.reviewReason='Whole level needs verification';}
   else if(!visual&&progress.confidence===0&&progressReads.filter(Boolean).length>=2)result.reviewReason='Progress OCR readings disagree';
  }
  if(result?.skip==='average'){averageRows++;continue;}
  if(result?.skip==='unachieved'){unachievedRows++;continue;}
  if(!result){errors.push(`Row ${i+1}: name "${name.text}", rank "${rank.text}", progress "${progress.text}" — unknown or unreadable profession name`);continue;}
  if(rows.some(r=>r.name===result.name)){errors.push(`Row ${i+1}: duplicate profession ${result.name}`);continue;}rows.push(result);
 }
 const totals=[];let headerText='';const bandTop=Math.max(0,box.header-Math.round(step*1.4));
 for(const t of [null,155]){const ls=await readTextLines(await crop(box.left+4,box.right-3,bandTop,box.header-3,2,t),6);const h=ls.map(l=>l.text).join(' ');if(!headerText)headerText=h;const total=parseProfessionTotal(h);if(total)totals.push(total);}
 const total=totals.length===2&&totals.every(t=>t.achieved===totals[0].achieved&&t.unachieved===totals[0].unachieved)?totals[0]:null;
 const category=categories.find(c=>new RegExp('\\b'+c+'\\b','i').test(headerText))??'Unclassified';for(const r of rows)r.category=category;
 return {rows,total,errors,unachievedRows,averageRows,headerText,geometry:{x:(left+box.left)/m.width,y:(top+box.top)/m.height,w:w/m.width,h:(box.bottom-box.top)/m.height}};
}
