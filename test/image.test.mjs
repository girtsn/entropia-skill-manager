import test from 'node:test';import assert from 'node:assert/strict';import {locateTable,scanImage} from '../src/image.mjs';import {createRequire} from 'node:module';const sharp=createRequire(import.meta.url)('sharp');
function fake(w,h,left,top,scale){let d=Buffer.alloc(w*h*3,12);let step=Math.round(58*scale),tw=Math.round(1280*scale),bottom=top+step*8;const line=(x,y)=>{let p=(y*w+x)*3;d[p]=d[p+1]=d[p+2]=58;};for(let y=top;y<=bottom;y+=step)for(let x=left;x<left+tw;x++)line(x,y);for(let n of [.26,.61,.875])for(let y=top;y<=bottom;y++)line(left+Math.round(tw*n),y);return {d,step,tw};}
test('geometry locates translated and scaled skill table',()=>{for(let [w,h,x,y,s] of [[1920,1080,230,100,1],[2560,1440,500,260,1.2],[1366,768,80,90,.8],[3840,2160,700,430,1.5]]){let {d,step,tw}=fake(w,h,x,y,s);let box=locateTable(d,w,h);assert.ok(box);assert.equal(box.left,x);assert.equal(box.top,y+1);assert.equal(box.step,step);assert.equal(box.width,tw);assert.ok(box.nameR<box.pointsL);}});
test('unrecognised screen fails before OCR',async()=>{const img=await sharp({create:{width:800,height:600,channels:3,background:'#555555'}}).png().toBuffer();const r=await scanImage(img);assert.equal(r.reason,'table_not_found');assert.deepEqual(r.rows,[]);});
// Opt-in integration test uses the same local OCR engine as the server.
// The synthetic fixture contains dimmed rows and deliberately missing column OCR.
test('locked-style dim rows and missing-column recovery', {skip:!process.env.ESM_OCR_TEST}, async()=>{
 const expected=[['Fashion Design',2.04],['Material Extraction Methodology',2.04],['Drilling Expertise',2.03],['Manufacture Methodology',2.03],['Medicine',2.02]];
 const rules=Array.from({length:6},(_,i)=>`<path d="M0 ${3+i*58}H1280"/>`).join('')+[326,775,1120].map(x=>`<path d="M${x} 3V293"/>`).join('');
 const words=expected.map(([name,points],i)=>`<g fill="${i===0||i===4?'#ddd':'#696b6c'}" font-family="DejaVu Sans" font-weight="bold" font-size="13"><text x="74" y="${37+i*58}">${name}</text><text x="1260" text-anchor="end" y="${37+i*58}">${points.toFixed(2)}</text></g>`).join('');
 const image=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="297"><rect width="1300" height="297" fill="#0b0e0f"/><g stroke="#444" fill="none">${rules}</g>${words}</svg>`)).png().toBuffer();
 for(const options of [{},{scanColumns:async()=>({rows:[],errors:['Simulated missing OCR']})}]){
  const result=await scanImage(image,undefined,options);assert.deepEqual(result.rows.map(r=>[r.name,r.points]),expected);assert.deepEqual(result.errors,[]);
 }
});

// Full-window-style sparse pages: rows vary with window size, not page number.
test('short final pages with 1–4 rows and a selected-row border', {skip:!process.env.ESM_OCR_TEST}, async()=>{
 const names=['Provisioning','Food Technology','Rifle','Anatomy'];
 for(let count=1;count<=4;count++){
  const header=60, top=91, pitch=58, bottom=top+count*pitch;
  const h=bottom+160;
  const gray=`<path d="M10 ${header}H1290 M10 ${top}H1290"/>`+Array.from({length:Math.max(0,count-1)},(_,i)=>`<path d="M10 ${top+(i+2)*pitch}H1290"/>`).join('')+[336,785,1130].map(x=>`<path d="M${x} ${header}V${bottom}"/>`).join('');
  const words=names.slice(0,count).map((name,i)=>`<text x="85" y="${top+35+i*pitch}">${name}</text><text x="1270" text-anchor="end" y="${top+35+i*pitch}">1</text>`).join('');
  const image=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="${h}"><rect width="1300" height="${h}" fill="#0b0e0f"/><g stroke="#444" fill="none">${gray}</g><g stroke="#8eea48" fill="none"><path d="M10 ${top+2}H1290 M10 ${top+pitch}H1290"/></g><g fill="#ddd" font-family="DejaVu Sans" font-size="13"><text x="28" y="40">ALL CATEGORIES</text><text x="650" y="40">Total: 123456</text><text x="1200" y="40">16 / 16</text><text x="40" y="80">Skill Name</text><text x="350" y="80">Rank</text><text x="1230" y="80">Points</text>${words}</g></svg>`)).png().toBuffer();
  const result=await scanImage(image);assert.deepEqual(result.rows.map(r=>r.name),names.slice(0,count),JSON.stringify(result));assert.deepEqual(result.errors,[]);
 }
});

// Mixed order, genuine integers and decimals. Simulate a confident initial
// column OCR pass losing decimal punctuation before independent cell OCR.
test('recover decimal dots from numeric cells with unsorted values', {skip:!process.env.ESM_OCR_TEST}, async()=>{
 const expected=[['Coloring',1.9],['Rifle',131],['Surface Composition',1.31],['Anatomy',13],['Biology',1.3],['Metallurgy',1.2],['Provisioning',1],['Ground Assessment',1.3],['Vehicle Technology',1.8],['Telepathy',1.7],['Athletics',10234.5],['Courage',12345.67]];
 const rules=Array.from({length:expected.length+1},(_,i)=>`<path d="M0 ${3+i*58}H1280"/>`).join('')+[326,775,1120].map(x=>`<path d="M${x} 3V${3+expected.length*58}"/>`).join('');
 const words=expected.map(([name,points],i)=>`<g fill="${i%2?'#777':'#ddd'}" font-family="DejaVu Sans" font-weight="bold" font-size="13"><text x="74" y="${37+i*58}">${name}</text><text x="1260" text-anchor="end" y="${37+i*58}">${points}</text></g>`).join('');
 const image=await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="${7+expected.length*58}"><rect width="1300" height="100%" fill="#0b0e0f"/><g stroke="#444" fill="none">${rules}</g>${words}</svg>`)).png().toBuffer();
 const result=await scanImage(image,undefined,{scanColumns:async()=>({rows:expected.map(([name,points],i)=>({name,points:Number(String(points).replace('.','')),y:(i+.5)*58*3,confidence:96,nameConfidence:96,pointsConfidence:96,unknown:false,needsReview:false,votes:3})),errors:[]})});
 assert.deepEqual(result.rows.map(r=>[r.name,r.points]),expected,JSON.stringify(result));assert.deepEqual(result.errors,[]);assert.equal(result.rows.filter(r=>r.needsReview).length,0,JSON.stringify(result));
});
