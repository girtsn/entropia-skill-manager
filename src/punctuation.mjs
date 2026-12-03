// Detect an isolated baseline-aligned decimal glyph in original pixels.
// Require separated full-height digit glyphs and agreement at two thresholds.
export function detectDecimalGlyph(gray,width,height,digitCount){
 if(![2,3].includes(digitCount)||gray.length!==width*height)return null;
 const hist=new Uint32Array(256);for(const v of gray)hist[v]++;
 let base=0,n=0,peak=255;for(let v=0;v<256;v++){n+=hist[v];if(n>=gray.length/2){base=v;break;}}
 while(peak>base&&!hist[peak])peak--;
 if(peak-base<35)return null;
 function read(fraction){
  const threshold=base+(peak-base)*fraction,groups=[];let g=null;
  for(let x=0;x<width;x++){
   let t=height,b=-1,ink=0;
   for(let y=0;y<height;y++)if(gray[y*width+x]>=threshold){t=Math.min(t,y);b=y;ink++;}
   if(!ink){g=null;continue;}
   if(!g){g={left:x,right:x,top:t,bottom:b,ink};groups.push(g);}
   else{g.right=x;g.top=Math.min(g.top,t);g.bottom=Math.max(g.bottom,b);g.ink+=ink;}
  }
  if(groups.length!==digitCount+1)return null;
  const h=g=>g.bottom-g.top+1,w=g=>g.right-g.left+1;
  const fullHeight=Math.max(...groups.map(h)),baseline=Math.max(...groups.map(g=>g.bottom));
  if(fullHeight<7||fullHeight>height*.7)return null;
  const dots=groups.map((g,i)=>({g,i})).filter(({g,i})=>i>0&&i<groups.length-1&&h(g)<=fullHeight*.35&&w(g)<=fullHeight*.4&&g.ink>=2&&Math.abs(g.bottom-baseline)<=1&&g.top>=baseline-fullHeight*.35);
  if(dots.length!==1)return null;
  const {i}=dots[0];if(groups.length-i-1>2)return null;
  const digits=groups.filter((_,j)=>j!==i);
  if(!digits.every(g=>h(g)>=fullHeight*.8&&w(g)>=fullHeight*.35&&w(g)<=fullHeight*.95&&Math.abs(g.bottom-baseline)<=1))return null;
  return i;
 }
 const a=read(.40),b=read(.55);return a!==null&&a===b?a:null;
}
