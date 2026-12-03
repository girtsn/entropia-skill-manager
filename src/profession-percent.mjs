// Game-font percentage recognition: independently inspect original glyph pixels.
// Templates are binary shapes from labelled Combat and Construction fixtures.
// Conservative rejection on unsupported geometry, low match margin or disagreement.
import {readFileSync} from 'node:fs';
const templates=JSON.parse(readFileSync(new URL('../data/profession-percent-glyphs.json',import.meta.url),'utf8'));
function distance(g,t){
 const h=g.length,w=g[0].length,th=t.length,tw=t[0].length;
 if(Math.abs(h-th)>1||Math.abs(w-tw)>1)return Infinity;
 let diff=0,union=0;
 for(let y=0;y<th;y++)for(let x=0;x<tw;x++){
  const a=g[Math.min(h-1,Math.floor((y+.5)*h/th))][Math.min(w-1,Math.floor((x+.5)*w/tw))],b=t[y][x]==='1';
  diff+=a!==b;union+=a||b;
 }
 return union?diff/union:Infinity;
}
export function recognizePercent(gray,width,height){
 if(gray.length!==width*height)return null;
 const hist=new Uint32Array(256);for(const v of gray)hist[v]++;
 let base=0,n=0,peak=255;for(let i=0;i<256;i++){n+=hist[i];if(n>=gray.length/2){base=i;break;}}while(peak>base&&!hist[peak])peak--;
 if(peak-base<35)return null;
 const reads=[];
 for(const fraction of [.40,.50,.60]){
  const threshold=base+(peak-base)*fraction,groups=[];let g=null;
  for(let x=0;x<width;x++){
   let top=height,bottom=-1;for(let y=0;y<height;y++)if(gray[y*width+x]>=threshold){top=Math.min(top,y);bottom=y;}
   if(bottom<0){g=null;continue;}if(!g){g={left:x,right:x,top,bottom};groups.push(g);}else{g.right=x;g.top=Math.min(g.top,top);g.bottom=Math.max(g.bottom,bottom);}
  }
  if(groups.length<2||groups.length>7)continue;
  let result='',valid=true;
  const baseline=Math.max(...groups.map(g=>g.bottom));
  for(const g of groups){
   if(Math.abs(g.bottom-baseline)>1){valid=false;break;}
   const bitmap=Array.from({length:g.bottom-g.top+1},(_,y)=>Array.from({length:g.right-g.left+1},(_,x)=>gray[(g.top+y)*width+g.left+x]>=threshold));
   const scores=Object.entries(templates).map(([c,ts])=>[c,Math.min(...ts.map(t=>distance(bitmap,t)))]).sort((a,b)=>a[1]-b[1]);
   if(scores[0][1]>.16||scores[1][1]-scores[0][1]<.07){valid=false;break;}
   result+=scores[0][0];
  }
  if(valid&&/^\d{1,3}(?:\.\d{1,4})?%$/.test(result)&&Number(result.slice(0,-1))<=100)reads.push(result);
 }
 // Never infer the decimal from numeric magnitude, bar length or other rows.
 if(reads.length>=2&&reads.every(r=>r===reads[0]))return {text:reads[0],method:'pixel glyphs',reads};
 return null;
}
