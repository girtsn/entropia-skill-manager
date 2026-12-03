import {createSkillCurve,MAX_SKILL} from './skill-curve.mjs';
const curve=createSkillCurve();
export function solveProfessionPlan({baseline,target,candidates,resolution=800}, integral=curve.integral){
  if(!Number.isFinite(baseline)||baseline<0||!Number.isFinite(target)||target<0||target>10000)throw Error('Invalid profession level');
  if(!Array.isArray(candidates)||candidates.length>60)throw Error('Invalid candidate list (maximum 60 skills)');
  if(!Number.isInteger(resolution)||resolution<20||resolution>2000)throw Error('Invalid search resolution');
  const need=Math.max(0,target-baseline), seen=new Set();
  const inputs=candidates.map(c=>{
    if(typeof c.name!=='string'||!c.name||seen.has(c.name)||!Number.isFinite(c.start)||c.start<0||c.start>MAX_SKILL||!Number.isFinite(c.cap)||c.cap<c.start||c.cap>MAX_SKILL||!Number.isFinite(c.weight)||c.weight<=0||c.weight>100||!Number.isFinite(c.markup)||c.markup<=0||c.markup>1e8)throw Error('Invalid candidate: '+c.name);
    seen.add(c.name);const factor=c.weight/10000, maxGain=(c.cap-c.start)*factor;
    const endpoint=g=>Math.min(c.cap,c.start+g/factor);
    const cost=g=>integral(c.start,endpoint(g))*c.markup/100;
    return {...c,factor,maxGain,endpoint,cost};
  });
  const maxLevel=baseline+inputs.reduce((s,c)=>s+c.maxGain,0);
  if(!need)return {status:'achieved',baseline,target,finalLevel:baseline,maxLevel,cost:0,totalTT:0,lowerBound:0,gap:0,rows:[],singleSkill:null,resolution:0};
  if(maxLevel+1e-10<target||!inputs.some(c=>c.maxGain>0))return {status:'unreachable',baseline,target,maxLevel,rows:[]};
  const items=inputs.filter(c=>c.maxGain>0);
  const eps=1e-10*Math.max(1,need);
  // Dynamic programming over a grid of profession-level gains, not skill points.
  // Upper grid uses exact feasible allocations. Lower grid credits each cell's
  // upper gain at its lower-end cost; it relaxes every continuous allocation.
  function search(n){
    const h=need/n, tables=items.map(c=>{
      const limit=Math.min(n,Math.ceil(c.maxGain/h)), g=[0], costs=[0];
      for(let j=1;j<=limit;j++){
        const next=Math.min(c.maxGain,j*h);
        g.push(next);costs.push(costs[j-1]+integral(c.endpoint(g[j-1]),c.endpoint(next))*c.markup/100);
      }
      const floorLimit=Math.min(limit,Math.floor(c.maxGain/h));
      return {costs,limit,floorLimit};
    });
    function dp(lower){
      let prev=new Float64Array(n+1);prev.fill(Infinity);prev[0]=0;
      const trace=[];
      for(const t of tables){
        const next=new Float64Array(n+1);next.fill(Infinity);
        const choice=new Int32Array(n+1);choice.fill(-1);
        const limit=lower?t.limit:t.floorLimit;
        for(let k=0;k<=n;k++){
          if(!Number.isFinite(prev[k]))continue;
          for(let j=0;j<=Math.min(limit,n-k);j++){
            const v=prev[k]+t.costs[lower?Math.max(0,j-1):j];
            if(v<next[k+j]){next[k+j]=v;choice[k+j]=j;}
          }
        }
        prev=next;if(!lower)trace.push(choice);
      }
      if(lower)return prev[n];
      let k=n;while(k>0&&!Number.isFinite(prev[k]))k--;
      const gains=new Array(items.length);
      for(let i=items.length-1;i>=0;i--){const j=trace[i][k];if(j<0)throw Error('Allocation reconstruction failed');gains[i]=Math.min(items[i].maxGain,j*h);k-=j;}
      return gains;
    }
    const lower=dp(true), gains=dp(false);
    // Capacity boundaries need not fall exactly on the grid. Finish the
    // sub-grid remainder using feasible capacity, comparing actual costs.
    for(let i=0;i<items.length+1;i++){
      const left=need-gains.reduce((s,x)=>s+x,0);
      if(left<=eps)break;
      let best=-1, bestAmount=0, bestRate=Infinity;
      for(let j=0;j<items.length;j++){
        const c=items[j], add=Math.min(left,Math.max(0,c.maxGain-gains[j]));
        if(add<=0)continue;
        const rate=(c.cost(gains[j]+add)-c.cost(gains[j]))/add;
        if(rate<bestRate){best=j;bestAmount=add;bestRate=rate;}
      }
      if(best<0)break;gains[best]+=bestAmount;
    }
    if(gains.reduce((s,x)=>s+x,0)<need-eps)throw Error('Could not construct a feasible plan');
    const rows=items.flatMap((c,i)=>{
      if(gains[i]<=0)return [];
      const end=c.endpoint(gains[i]),pointsAdded=end-c.start,gain=pointsAdded*c.factor,tt=integral(c.start,end);
      return [{name:c.name,start:c.start,end,pointsAdded,gain,tt,markup:c.markup,cost:tt*c.markup/100,weight:c.weight}];
    });
    const cost=rows.reduce((s,r)=>s+r.cost,0), finalLevel=baseline+rows.reduce((s,r)=>s+r.gain,0);
    if(!Number.isFinite(lower)||lower>cost+1e-6||finalLevel<target-eps)throw Error('Search bounds inconsistent');
    return {rows,cost,finalLevel,lowerBound:Math.max(0,lower-Math.max(1e-8,Math.abs(lower)*1e-10)),resolution:n};
  }
  let best=search(resolution);
  if(best.cost>0&&(best.cost-best.lowerBound)/best.cost>.01&&resolution<1600&&items.length<=30){
    const refined=search(Math.min(1600,resolution*2));
    const lowerBound=Math.max(best.lowerBound,refined.lowerBound);
    if(refined.cost<best.cost)best=refined;
    best.lowerBound=Math.min(best.cost,lowerBound);best.resolution=refined.resolution;
  }
  const singles=items.filter(c=>c.maxGain>=need).map(c=>({name:c.name,end:c.endpoint(need),tt:integral(c.start,c.endpoint(need)),cost:c.cost(need)})).sort((a,b)=>a.cost-b.cost);
  const singleSkill=singles[0]??null;
  if(singleSkill&&singleSkill.cost<best.cost){
    const c=items.find(x=>x.name===singleSkill.name), end=singleSkill.end;
    best={...best,cost:singleSkill.cost,finalLevel:baseline+(end-c.start)*c.factor,rows:[{name:c.name,start:c.start,end,pointsAdded:end-c.start,gain:(end-c.start)*c.factor,tt:singleSkill.tt,markup:c.markup,cost:singleSkill.cost,weight:c.weight}]};
  }
  best.rows.sort((a,b)=>b.gain-a.gain);
  return {...best,status:'planned',baseline,target,maxLevel,totalTT:best.rows.reduce((s,r)=>s+r.tt,0),lowerBound:Math.min(best.cost,best.lowerBound),gap:Math.max(0,best.cost-best.lowerBound),singleSkill};
}
