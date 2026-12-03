import test from 'node:test';
import assert from 'node:assert/strict';
import {captureProtocol} from '../src/capture-protocol.mjs';
const png=Buffer.from([137,80,78,71,13,10,26,10]);
const frame='FRAME '+png.toString('base64');
function fixture(){const events=[],frames=[];const p=captureProtocol(e=>events.push(e),b=>frames.push(b));return {p,events,frames};}
test('capture acknowledgment precedes one OCR frame; duplicate messages cannot duplicate frame',()=>{const {p,events,frames}=fixture();p.line('READY');p.line(frame);p.line('CAPTURE_STARTED');assert.equal(p.pending,true);p.line('CAPTURED');p.line('CAPTURED');assert.deepEqual(events,['ready','copying','captured']);assert.equal(frames.length,0);p.line(frame);p.line(frame);assert.deepEqual(frames,[png]);assert.equal(p.pending,false);});
test('separate captures are accepted even while previous frame is being processed',()=>{const {p,frames}=fixture();for(let i=0;i<2;i++){p.line('CAPTURE_STARTED');p.line('CAPTURED');p.line(frame);}assert.equal(frames.length,2);});
test('missed, ignored, or failed captures and reset reject orphan frames',()=>{for(const failure of ['MISSED','IGNORED','CAPTURE_ERROR','HOOK_ERROR','reset']){const {p,frames}=fixture();p.line('CAPTURE_STARTED');p.line('CAPTURED');if(failure==='reset')p.reset();else p.line(failure);p.line(frame);assert.equal(p.pending,false);assert.equal(frames.length,0);}});
test('malformed frame clears pending without calling OCR',()=>{const {p,events,frames}=fixture();p.line('CAPTURE_STARTED');p.line('CAPTURED');p.line('FRAME abcd');assert.equal(p.pending,false);assert.deepEqual(events,['copying','captured','invalid']);assert.equal(frames.length,0);});
