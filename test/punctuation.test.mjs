import test from 'node:test';
import assert from 'node:assert/strict';
import {detectDecimalGlyph} from '../src/punctuation.mjs';
// Original-size game-style pixel patterns, with bright/dim digits and the
// one-decimal two-pixel dot; tests use no knowledge of skill values.
function pixels({dot=true,dim=false,third=false,comma=false,noise=false}={}){
 const w=48,h=24,p=Buffer.alloc(w*h,12),v=dim?96:170;
 const fill=(x,y,ww,hh)=>{for(let i=y;i<y+hh;i++)for(let j=x;j<x+ww;j++)p[i*w+j]=v;};
 fill(5,7,5,10);if(dot)fill(12,15,2,comma?4:2);fill(16,7,6,10);if(third)fill(24,7,6,10);if(noise)fill(30,4,1,1);return [p,w,h,third?3:2];
}
test('isolated original-pixel decimal glyph is recognized independently of OCR',()=>{
 for(const dim of [false,true])for(const third of [false,true])assert.equal(detectDecimalGlyph(...pixels({dim,third})),1);
 for(const opts of [{dot:false},{comma:true},{noise:true},{dot:false,third:true}])assert.equal(detectDecimalGlyph(...pixels(opts)),null);
});
