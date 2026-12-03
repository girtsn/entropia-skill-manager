// Acknowledgement and frame are separate: only a complete, acknowledged frame
// is eligible for OCR, once. Reset on failure or session end.
export function captureProtocol(onEvent, onFrame) {
  let phase='idle';
  return {
    get pending(){return phase!=='idle'},
    line(line){
      if(line==='CAPTURE_STARTED'){phase='copying';onEvent('copying');return;}
      if(line==='CAPTURED'){if(phase==='copying'){phase='encoding';onEvent('captured');}return;}
      if(line.startsWith('FRAME ')){
        if(phase!=='encoding')return;
        phase='idle';
        const payload=line.slice(6);
        if(payload.length>53_333_336 || !/^[A-Za-z0-9+/]+={0,2}$/.test(payload) || payload.length%4!==0){onEvent('invalid');return;}
        const buffer=Buffer.from(payload,'base64');
        if(buffer.length<8 || !buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){onEvent('invalid');return;}
        onFrame(buffer);return;
      }
      const events={READY:'ready',IGNORED:'ignored',MISSED:'missed',CAPTURE_ERROR:'error',HOOK_ERROR:'hook-error'};
      if(Object.hasOwn(events,line)){phase='idle';onEvent(events[line]);}
    },
    reset(){phase='idle'}
  };
}
