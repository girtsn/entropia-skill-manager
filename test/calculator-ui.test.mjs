import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as engine from '../src/skill-curve.mjs';

test('browser calculator handlers use shared M4, cover six modes and reproduce benchmark',()=>{
 const nodes=new Map(), listeners={};
 function node(){return {get value(){return this._value??''},set value(v){this._value=String(v)},hidden:false,innerHTML:'',textContent:'',addEventListener(k,f){this[k]=f},setAttribute(){},checkValidity(){return true},querySelector(){return {textContent:'Dataset'}},focus(){}}}
 function get(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)}
 get('out-method').value='capacity';get('dataset').value='actual';
 const parent={},ctx={...engine,document:{getElementById:get,querySelectorAll:()=>[],querySelector:()=>node()},window:{parent,addEventListener:(k,f)=>listeners[k]=f},location:{origin:'http://localhost:3000'}};
 const source=readFileSync(new URL('../public/calculator.js',import.meta.url),'utf8');
 runInNewContext(source.replace(/^import[^\n]*\n/,''),ctx);
 const check=(mode,method,s,v,pattern)=>{get('out-method').value=method;ctx.changeMode(mode,false);get('start').value=s;get('amount').value=v;ctx.calculate();assert.equal(get('calc-error').hidden,true,get('calc-error').textContent);assert.match(get('result').innerHTML,pattern);assert.match(get('curve-chart').innerHTML,/<path/)};
 check('in','capacity',11459.08,1250,/12,551/);
 check('between','capacity',5000,6000,/TT required to bridge levels/);
 check('out','capacity',7000.92,568.01,/3,644/);
 check('out','points',10000,100,/100 <small>points/);
 check('out','target',10000,50,/Requested filled TT/);
 check('out','remaining',10000,9900,/100 <small>points/);
 get('tab-research').onclick();assert.equal(get('stat-chip').textContent,'63/66');assert.equal(get('stat-esi').textContent,'65/90');
 listeners.message({origin:'http://localhost:3000',source:parent,data:{type:'esm-skill',points:12345.67}});assert.equal(get('start').value,'12345.67');
 listeners.message({origin:'https://invalid.example',source:parent,data:{type:'esm-skill',points:999}});assert.equal(get('start').value,'12345.67');
});
