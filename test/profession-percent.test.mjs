import {readFileSync} from "node:fs";
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {recognizePercent} from '../src/profession-percent.mjs';
const sharp=createRequire(import.meta.url)('sharp');
const templates=JSON.parse(readFileSync(new URL('../data/profession-percent-glyphs.json',import.meta.url),'utf8'));
test('independent percentage reader requires visible digits, punctuation and percent sign',()=>{
 function render(text){const width=100,height=48,gray=Buffer.alloc(width*height,12);let x=3;for(const c of text){const g=templates[c][0];for(let y=0;y<g.length;y++)for(let i=0;i<g[y].length;i++)if(g[y][i]==='1')gray[(28-g.length+y)*width+x+i]=170;x+=g[0].length+2;}return recognizePercent(gray,width,height);}
 for(const text of ['0.0%','0.3%','1.8%','9.0%','12.34%','100%','37%'])assert.equal(render(text)?.text,text);
 assert.equal(render('45.6'),null);assert.equal(render('101%'),null);assert.equal(render('456%'),null);assert.equal(render(''),null);assert.equal(render('4..5%'),null);
});
