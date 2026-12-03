import {createRequire} from 'node:module';
import {scan,readHeader,retryRow,retryBlankPoints,decimalRiskRows,verifyIntegerReading} from './ocr.mjs';
import {parseGameTotal} from './checksum.mjs';
import {detectDecimalGlyph} from './punctuation.mjs';
const require=createRequire(import.meta.url),sharp=require('sharp');
export const defaults={x:0,y:0,w:1,h:1};
export function checkRegion(r){if(!r||!['x','y','w','h'].every(k=>Number.isFinite(r[k]))||r.x<0||r.y<0||r.w<.05||r.h<.05||r.x+r.w>1.00001||r.y+r.h>1.00001)throw Error('Invalid table selection');return {x:r.x,y:r.y,w:r.w,h:r.h};}
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
// Geometry only: no OCR, text extraction, or transmission during table location.
// Dark EU UI: horizontal gray rules and three full-height column dividers.
export function locateTable(data,width,height,channels=3){
 const mask=new Uint8Array(width*height);for(let i=0,j=0;i<mask.length;i++,j+=channels){let r=data[j],g=data[j+1],b=data[j+2],lo=Math.min(r,g,b),hi=Math.max(r,g,b);mask[i]=lo>=23&&hi<=160&&hi-lo<=20?1:0;}
 const minWidth=Math.max(240,Math.floor(width*.20)),groups=[];
 for(let y=0;y<height;y++){let start=-1,last=-1;const add=()=>{if(last-start+1<minWidth||start<0)return;let g=groups.find(g=>Math.abs(g.left-start)<=5&&Math.abs(g.right-last)<=5);if(!g){g={left:start,right:last,ys:[]};groups.push(g);}if(!g.ys.length||y-g.ys.at(-1)>2)g.ys.push(y);};for(let x=0;x<width;x++){if(mask[y*width+x] && (y===0||y===height-1||Math.abs(data[(y*width+x)*channels]-data[((y-1)*width+x)*channels])>=10||Math.abs(data[(y*width+x)*channels]-data[((y+1)*width+x)*channels])>=10)){if(start<0)start=x;else if(x-last>5){add();start=x;}last=x;}}add();}
 let candidates=[];
 for(let g of groups){let ys=g.ys,w=g.right-g.left+1;if(ys.length<5)continue;let ds=ys.slice(1).map((y,i)=>y-ys[i]).filter(d=>d>=20&&d<=180);if(ds.length<4)continue;let steps=[...new Set(ds)];for(let step of steps){let run=[];const consider=()=>{if(run.length<5)return;let top=run[0],bottom=run.at(-1),span=bottom-top;if(span<step*4)return;
 // Include preceding selected/highlighted row only when a matching rule anchors it.
 let prev=ys.filter(y=>y<top&&Math.abs((top-y)-step*2)<=3).at(-1);if(prev!==undefined)top=prev;
 let counts=[];for(let x=g.left+Math.round(w*.16);x<=g.left+Math.round(w*.94);x++){let n=0;for(let y=run[0]+2;y<bottom-1;y++)n+=mask[y*width+x];if(n>=span*.91)counts.push(x);}
 let div=[];for(let x of counts){if(div.length&&x-div.at(-1).at(-1)<=3)div.at(-1).push(x);else div.push([x]);}div=div.map(median);if(div.length!==3)return;let [a,b,c]=div,rel=x=>(x-g.left)/w;if(rel(a)<.18||rel(a)>.48||rel(b)<.39||rel(b)>.80||rel(c)<.65||rel(c)>.95||b-a<w*.12||c-b<w*.10)return;
 let nameL=g.left+Math.round(step*1.17),nameR=a-3,pointsL=c+3,pointsR=g.right-2;if(nameR-nameL<55||pointsR-pointsL<35)return;
 candidates.push({left:g.left,top:top+1,width:w,height:bottom-top-1,nameL,nameR,pointsL,pointsR,step,score:run.length*w});};
 for(let y of ys){if(!run.length){run=[y];continue;}let d=y-run.at(-1);if(Math.abs(d-step)<=2||Math.abs(d-2*step)<=2)run.push(y);else{consider();run=[y];}}consider();}}
 // A short final page may have only one or two body rows. Detect the header
 // and infer row pitch from the header height and actual separators, including
 // the green selected-row border which the gray-rule detector excludes.
 if(!candidates.length)for(const g of groups){
   const w=g.right-g.left+1, ys=g.ys;
   for(let j=0;j<ys.length-1;j++){
     const header=ys[j],top=ys[j+1],hh=top-header;
     if(hh<12||hh>100)continue;
     const div=[];for(let x=g.left+Math.round(w*.16);x<=g.left+Math.round(w*.94);x++){
       let n=0;for(let y=header+2;y<top-1;y++)n+=mask[y*width+x];
       if(n>=(hh-3)*.85){if(div.length&&x-div.at(-1).at(-1)<=3)div.at(-1).push(x);else div.push([x]);}
     }
     if(div.length!==3)continue;
     const [a,b,c]=div.map(median),rel=x=>(x-g.left)/w;
     if(rel(a)<.18||rel(a)>.48||rel(b)<.39||rel(b)>.80||rel(c)<.65||rel(c)>.95||b-a<w*.12||c-b<w*.10)continue;
     const greens=[];
     for(let y=top+1;y<Math.min(height,top+Math.round(hh*2.6)*60+5);y++){
       let n=0;for(let x=g.left;x<=g.right;x++){const i=(y*width+x)*channels,r=data[i],gg=data[i+1],b=data[i+2];if(gg>90&&gg>r*1.1&&gg>b*1.4)n++;}
       if(n>w*.85)greens.push(y);
     }
     const steps=new Set();for(const y of ys.slice(j+2))for(let k=1;k<=60;k++){let pitch=Math.round((y-top)/k);if(pitch>=hh*1.55&&pitch<=hh*2.35)steps.add(pitch);}
     for(const y of greens){let pitch=y-top;if(pitch>=hh*1.55&&pitch<=hh*2.35)steps.add(pitch);}
     for(const step of steps){
       let bottom=top,count=0;
       for(let k=1;k<=60;k++){
         let target=top+k*step;
         let rule=ys.find(y=>y>top&&Math.abs(y-target)<=3)??greens.find(y=>Math.abs(y-target)<=3);
         if(rule===undefined)break;
         bottom=rule;count=k;
       }
       if(!count||Math.abs(bottom-top-count*step)>3)continue;
       // Reject candidates whose body dividers do not continue through the rows.
       if(![a,b,c].every(x=>{let n=0;for(let y=top+4;y<bottom-3;y++)n+=Math.max(...[-2,-1,0,1,2].map(dx=>mask[y*width+x+dx]));return n>=Math.max(1,bottom-top-7)*.75;}))continue;
       let nameL=g.left+Math.round(step*1.17),nameR=a-3,pointsL=c+3,pointsR=g.right-2;
       if(nameR-nameL<55||pointsR-pointsL<35)continue;
       candidates.push({left:g.left,top:top+1,width:w,height:bottom-top-1,nameL,nameR,pointsL,pointsR,step,header,short:true,score:(count+.1)*w});
     }
   }
 }
 candidates.sort((a,b)=>b.score-a.score);let best=candidates[0];if(!best)return null;let conflict=candidates.find(c=>c.short===best.short&&(Math.abs(c.left-best.left)>10||Math.abs(c.top-best.top)>best.step*2||Math.abs(c.width-best.width)>10));if(conflict&&conflict.score>=best.score*.9)return null;return best;
}
export async function scanImage(buffer,region=defaults,{scanColumns=scan}={}){checkRegion(region);let meta=await sharp(buffer,{limitInputPixels:30000000}).metadata();if(!['png','jpeg','webp','bmp'].includes(meta.format))throw Error('Unsupported image');let {width,height}=meta;let left=Math.round(region.x*width),top=Math.round(region.y*height),w=Math.min(width-left,Math.round(region.w*width)),h=Math.min(height-top,Math.round(region.h*height));let {data,info}=await sharp(buffer).extract({left,top,width:w,height:h}).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});let box=locateTable(data,info.width,info.height,info.channels);if(!box)return {rows:[],errors:['Table geometry not recognised'],reason:'table_not_found'};
 // A sparse candidate has less geometric evidence: require the actual table
 // labels before OCR of body cells. Header strip stays inside detected table.
 if(box.short){
   const header=await sharp(data,{raw:info}).extract({left:box.left,top:box.header+1,width:box.width,height:box.top-box.header-2}).greyscale().negate().resize({width:Math.min(3000,box.width*2)}).png().toBuffer();
   const label=await readHeader(header);
   if(!/skill\s*name/i.test(label)||!/rank/i.test(label)||!/points/i.test(label))return {rows:[],errors:['Table header not confirmed'],reason:'table_not_confirmed'};
 }
 // OCR only the two proven column regions. Identical scale keeps row coordinates aligned.
 const scale=Math.min(3,2400/Math.max(box.nameR-box.nameL,box.pointsR-box.pointsL));
 const count=Math.round((box.height+1)/box.step);
 const grid=count>=1&&count<=60&&Math.abs(box.height+1-count*box.step)<=3;
 // Normalize each row independently: locked skills have dim gray text,
 // but the same data and layout as unlocked skills. Ignore separator pixels.
 async function cell(x1,x2,i,threshold=null,factor=3,pad=0,tight=false){
   const y=box.top+i*box.step+4,hh=Math.min(box.step-8,box.top+box.height-y);
   if(hh<8)throw Error('Incomplete cell');
   const width=x2-x1;
   const gray=await sharp(data,{raw:info}).extract({left:x1,top:y,width,height:hh}).greyscale().raw().toBuffer();
   const hist=new Uint32Array(256);for(const v of gray)hist[v]++;
   let low=0,high=255,n=0;for(let v=0;v<256;v++){n+=hist[v];if(n>=gray.length*.5){low=v;break;}}
   n=0;for(let v=255;v>=0;v--){n+=hist[v];if(n>=Math.max(3,gray.length*.003)){high=v;break;}}
   const range=Math.max(20,high-low);const pixels=Buffer.from(gray.map(v=>255-Math.max(0,Math.min(255,Math.round((v-low)*255/range)))));
   // Keep faint punctuation: crop to the text bounding box before scaling,
   // using a low ink threshold so isolated decimal dots are not discarded.
   let p=sharp(pixels,{raw:{width,height:hh,channels:1}});
   let cw=width,ch=hh;
   if(tight){let l=width,r=-1,t=hh,b=-1;for(let yy=0;yy<hh;yy++)for(let xx=0;xx<width;xx++)if(pixels[yy*width+xx]<215){l=Math.min(l,xx);r=Math.max(r,xx);t=Math.min(t,yy);b=Math.max(b,yy);}
      if(r>=l&&b>=t){l=Math.max(0,l-2);t=Math.max(0,t-2);r=Math.min(width-1,r+2);b=Math.min(hh-1,b+2);cw=r-l+1;ch=b-t+1;p=p.extract({left:l,top:t,width:cw,height:ch});}}
   p=p.resize({width:Math.round(cw*factor),height:Math.round(ch*factor)});
   if(threshold!==null)p=p.threshold(threshold);
   if(pad)p=p.extend({top:pad,bottom:pad,left:pad,right:pad,background:'#ffffff'});
   return p.png().toBuffer();
 }
 async function crop(x1,x2,threshold=160){
   if(!grid){let p=sharp(data,{raw:info}).extract({left:x1,top:box.top,width:x2-x1,height:box.height}).greyscale().negate();if(threshold!==null)p=p.threshold(threshold);return p.resize({width:Math.round((x2-x1)*scale),height:Math.round(box.height*scale)}).png().toBuffer();}
   const width=Math.round((x2-x1)*scale),height=Math.round(box.height*scale),pitch=box.step*scale;
   const layers=[];for(let i=0;i<count;i++){let input=await cell(x1,x2,i,threshold,scale);layers.push({input,left:0,top:Math.round(i*pitch+4*scale)});}
   return sharp({create:{width,height,channels:3,background:'#fff'}}).composite(layers).png().toBuffer();
 }
 let result=await scanColumns(await crop(box.nameL,box.nameR),await crop(box.pointsL,box.pointsR),await crop(box.pointsL,box.pointsR,null),await crop(box.pointsL,box.pointsR,135));
 if(grid){
   const slots=new Map();for(const row of result.rows){const i=Math.floor(row.y/scale/box.step);if(i<0||i>=count)continue;let rows=slots.get(i)??[];rows.push(row);slots.set(i,rows);}
   const rows=[],errors=[],blankRows=[];
   for(let i=0;i<count;i++){
     let candidates=slots.get(i)??[],r=candidates.length===1?candidates[0]:null;
     // Retry every missing, ambiguous, unknown or low-confidence row, even on
     // a page containing mostly locked skills; do not skip recovery because
     // several rows were missed by the column pass.
     if(!r||r.unknown||r.needsReview){
       const retry=await retryRow(await cell(box.nameL,box.nameR,i,null,3,8),await Promise.all([160,null,135].map(t=>cell(box.pointsL,box.pointsR,i,t,3,8))),await cell(box.nameL,box.nameR,i,160,3,8));
       if(retry.row&&(!r||r.unknown||!retry.row.needsReview))r=retry.row;
       if(!r){
         // A truly blank name cell can be the game's unnamed placeholder. Do
         // not confuse dim locked text with blank: inspect original pixel contrast.
         const namePixels=await sharp(data,{raw:info}).extract({left:box.nameL+4,top:box.top+i*box.step+6,width:box.nameR-box.nameL-4,height:box.step-12}).greyscale().raw().toBuffer();
         const base=median(namePixels);const ink=namePixels.filter(v=>v>base+25).length;
         if(ink<=2){const votes=await retryBlankPoints(await Promise.all([160,null,135].map(t=>cell(box.pointsL,box.pointsR,i,t,3,8))));if(votes>=2){blankRows.push(i+1);continue;}}
         errors.push(`Row ${i+1}${retry.name?' ('+retry.name+')':''}: ${retry.reason}`);continue;}
     }
     if(rows.some(x=>x.name===r.name)){errors.push(`Row ${i+1}: duplicate skill`);continue;}
     rows.push({...r,y:(i+.5)*box.step*scale});
   }
   // Independently reread all integer results, even on unsorted or mixed
   // pages. Tight crops and permissive thresholds preserve decimal dots.
   for(const r of decimalRiskRows(rows)){
     const i=Math.floor(r.y/scale/box.step);
     const retry=await retryRow(await cell(box.nameL,box.nameR,i,null,4,12),await Promise.all([[null,5],[205,5],[225,4]].map(([t,f])=>cell(box.pointsL,box.pointsR,i,t,f,12,true))),await cell(box.nameL,box.nameR,i,190,4,12));
     const verified=retry.row?.name===r.name?retry.row:null;
     const digits=String(r.points);
     const y=box.top+i*box.step+4,hh=Math.min(box.step-8,box.top+box.height-y),ww=box.pointsR-box.pointsL;
     const raw=await sharp(data,{raw:info}).extract({left:box.pointsL,top:y,width:ww,height:hh}).greyscale().raw().toBuffer();
     const dot=detectDecimalGlyph(raw,ww,hh,digits.length);
     const visual=dot===null?null:Number(digits.slice(0,dot)+'.'+digits.slice(dot));
     const digitString=n=>String(n).replace('.','');
     const sameDigits=verified&&digitString(verified.points)===digits;
     const evidence=[...(r.readings??[r.points]),...(verified?.readings??[])];
     const noConflict=evidence.every(n=>digitString(n)===digits&&(n===r.points||n===visual));
     if(visual!==null&&sameDigits&&noConflict&&!r.unknown&&!r.needsReview&&!verified.needsReview){
       Object.assign(r,{points:visual,readings:[...new Set([...evidence,visual])],punctuationVerified:true});
     }else{
       Object.assign(r,verifyIntegerReading(r,verified));
       if(visual!==null&&r.points!==visual){r.needsReview=true;r.reviewReason='Visible decimal glyph conflicts with OCR — check numeric cell';r.alternative=visual;}
     }
   }
   result={rows,errors,blankRows};
 }
 if(Math.abs(box.step-58)>4)for(let row of result.rows){row.needsReview=true;row.reviewReason="Unvalidated UI scale";};let known=result.rows.filter(r=>!r.unknown).length;// Read only a narrow toolbar band immediately above the recognised table.
 // No full-screen OCR; exact category and total labels are mandatory.
 let totalReads=[],pageReads=[];const bandTop=Math.max(0,box.top-Math.round(box.step*2.1));
 const bandHeight=box.top-bandTop-2;
 if(bandHeight>=12){try{for(const threshold of [null,155]){let p=sharp(data,{raw:info}).extract({left:box.left,top:bandTop,width:box.width,height:bandHeight}).greyscale().negate();if(threshold!==null)p=p.threshold(threshold);let img=await p.resize({width:Math.round(box.width*Math.min(2,2600/box.width))}).png().toBuffer();let text=await readHeader(img);let n=parseGameTotal(text);if(n!==null)totalReads.push(n);let m=text.match(/(?:^|\s)(\d{1,2})\s*\/\s*(\d{1,2})(?:\s|$)/);if(m&&+m[1]>=1&&+m[1]<=+m[2])pageReads.push([+m[1],+m[2]]);}}catch{/* header is optional; never discard successful skill OCR */}}
 // Only ignore a blank 1-point row at the end of a confirmed last page.
 const lastPage=pageReads.length>0&&pageReads.every(([p,n])=>p===n);
 const blankRows=result.blankRows??[];
 const unnamedPoints=lastPage&&blankRows.length===1&&blankRows[0]===count?1:0;
 if(known<(box.short?1:2)&&!unnamedPoints&&!(totalReads.length>=2&&totalReads.every(n=>n===totalReads[0])&&result.rows.length))return {rows:[],errors:['Insufficient recognised skill names'],reason:'table_not_confirmed'};
 if(blankRows.length&&!unnamedPoints)result.errors.push(...blankRows.map(i=>`Row ${i}: unnamed entry needs review`));
 return {...result,totalReads,unnamedPoints,pageReads,geometry:{x:(left+box.left)/width,y:(top+box.top)/height,w:box.width/width,h:box.height/height}};
}
