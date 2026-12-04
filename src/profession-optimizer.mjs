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

export function solveCombinedProfessionPlan({baselines,targets,candidates,resolution=80,refine=true},integral=curve.integral){
  const validLevels=a=>Array.isArray(a)&&a.length===2&&a.every(x=>Number.isFinite(x)&&x>=0&&x<=10000);
  if(!validLevels(baselines)||!validLevels(targets))throw Error('Two valid profession baselines and targets are required');
  if(!Number.isInteger(resolution)||resolution<10||resolution>160)throw Error('Combined resolution must be 10–160');
  if(!Array.isArray(candidates)||candidates.length>120)throw Error('Invalid combined candidate list');
  const need=targets.map((t,d)=>Math.max(0,t-baselines[d])),seen=new Set(),eps=1e-9;
  const items=candidates.map(c=>{
    if(typeof c.name!=='string'||!c.name||seen.has(c.name)||!Number.isFinite(c.start)||c.start<0||!Number.isFinite(c.cap)||c.cap<c.start||c.cap>MAX_SKILL||!Number.isFinite(c.markup)||c.markup<=0||c.markup>1e8||!Array.isArray(c.weights)||c.weights.length!==2||!c.weights.every(w=>Number.isFinite(w)&&w>=0&&w<=100)||!c.weights.some(w=>w>0))throw Error('Invalid candidate: '+c.name);
    seen.add(c.name);const f=c.weights.map(w=>w/10000);
    const useful=Math.max(0,...f.map((v,d)=>v>0?need[d]/v:0));
    return {...c,f,max:c.cap-c.start,limit:Math.min(c.cap-c.start,useful)};
  });
  const maxLevels=baselines.map((b,d)=>b+items.reduce((sum,c)=>sum+c.max*c.f[d],0));
  const result=xs=>{
    const rows=items.flatMap((c,i)=>{
      const x=Math.min(c.limit,Math.max(0,xs[i]||0));if(!x)return [];
      const end=Math.min(c.cap,c.start+x),pointsAdded=end-c.start,tt=integral(c.start,end);
      return [{name:c.name,start:c.start,end,pointsAdded,gains:c.f.map(v=>v*pointsAdded),weights:c.weights,tt,markup:c.markup,cost:tt*c.markup/100}];
    });
    const finalLevels=baselines.map((b,d)=>b+rows.reduce((s,r)=>s+r.gains[d],0));
    return {rows,finalLevels,cost:rows.reduce((s,r)=>s+r.cost,0),totalTT:rows.reduce((s,r)=>s+r.tt,0)};
  };
  if(need.every(x=>x===0))return {...result([]),status:'achieved',baselines,targets,maxLevels,lowerBound:0,gap:0,resolution:0,independent:null};
  if(maxLevels.some((v,d)=>v+eps<targets[d]))return {status:'unreachable',baselines,targets,maxLevels,rows:[]};
  const meets=p=>p.finalLevels.every((v,d)=>v+eps>=targets[d]);
  const costAt=(c,x)=>integral(c.start,c.start+x)*c.markup/100;
  const independentPlans=need.map((v,d)=>{
    if(!v)return {rows:[],lowerBound:0,cost:0};
    const cs=items.filter(c=>c.f[d]>0&&c.limit>0).map(c=>({...c,cap:c.start+c.limit,weight:c.weights[d]}));
    return solveProfessionPlan({baseline:baselines[d],target:targets[d],candidates:cs,resolution:Math.min(400,Math.max(100,resolution*3))},integral);
  });
  const xs=items.map(c=>Math.max(0,...independentPlans.map(p=>p.rows.find(r=>r.name===c.name)?.pointsAdded??0)));
  const independent=result(xs);
  if(!meets(independent))throw Error('Independent allocation failed feasibility check');
  let best=independent;
  let lower=Math.max(...independentPlans.map(p=>p.lowerBound??0)),usedResolution=0;
  // Remove unnecessary purchases without violating either target. Try two
  // orders, since either constraint can become binding first.
  function trim(input){
    let bestTrim=result(input);
    const order=items.map((c,i)=>i).sort((a,b)=>costAt(items[b],input[b])-costAt(items[a],input[a]));
    for(const indices of [order,[...order].reverse()]){
      const x=[...input],g=[0,0];for(let i=0;i<x.length;i++)for(let d=0;d<2;d++)g[d]+=x[i]*items[i].f[d];
      for(const i of indices){
        let remove=x[i];for(let d=0;d<2;d++)if(items[i].f[d]>0)remove=Math.min(remove,Math.max(0,g[d]-need[d])/items[i].f[d]);
        x[i]-=remove;for(let d=0;d<2;d++)g[d]-=remove*items[i].f[d];
      }
      const p=result(x);if(meets(p)&&p.cost<bestTrim.cost)bestTrim=p;
    }return bestTrim;
  }
  best=trim(xs);
  if(need.every(v=>v>0)){
    function search(n){
      const h=need.map(v=>v/n),side=n+1,size=side*side,goal=size-1;
      const tables=items.map(c=>{
        const cuts=[0,c.limit];
        for(let d=0;d<2;d++)if(c.f[d]>0)for(let k=1;k<=n;k++){const x=k*h[d]/c.f[d];if(x>0&&x<c.limit)cuts.push(x);}
        cuts.sort((a,b)=>a-b);
        const upper=new Map(),lower=new Map();
        const put=(map,a,b,cost,x)=>{const key=a*side+b,old=map.get(key);if(!old||cost<old.cost)map.set(key,{a,b,cost,x});};
        put(upper,0,0,0,0);put(lower,0,0,0,0);
        let prior=0,total=0;
        for(const x of cuts){
          if(x<=prior)continue;
          const before=total;total+=integral(c.start+prior,c.start+x)*c.markup/100;
          const q=c.f.map((f,d)=>Math.min(n,x*f/h[d]));
          // Floor is a feasible conservative credit. Ceil with lower-end
          // cost relaxes every purchase in (prior,x], even at the caps.
          put(upper,Math.floor(q[0]),Math.floor(q[1]),total,x);
          put(lower,Math.ceil(q[0]+1e-12)>n?n:Math.ceil(q[0]+1e-12),Math.ceil(q[1]+1e-12)>n?n:Math.ceil(q[1]+1e-12),before,prior);
          prior=x;
        }
        // Zero-weight axes must never receive phantom lower-bound credit;
        // it would still be a relaxation but a much weaker certificate.
        for(const o of lower.values()){if(!c.f[0])o.a=0;if(!c.f[1])o.b=0;}
        return {upper:[...upper.values()],lower:[...lower.values()]};
      });
      function dp(relaxed){
        let prev=new Float64Array(size);prev.fill(Infinity);prev[0]=0;
        const trace=[];
        for(const t of tables){
          const opts=relaxed?t.lower:t.upper,next=new Float64Array(size);next.fill(Infinity);
          const parents=relaxed?null:new Int32Array(size),choices=relaxed?null:new Int32Array(size);
          if(!relaxed){parents.fill(-1);choices.fill(-1);}
          for(let k=0;k<size;k++){
            const old=prev[k];if(!Number.isFinite(old))continue;
            const a=Math.floor(k/side),b=k%side;
            for(let j=0;j<opts.length;j++){
              const o=opts[j],dest=Math.min(n,a+o.a)*side+Math.min(n,b+o.b),v=old+o.cost;
              if(v<next[dest]){next[dest]=v;if(!relaxed){parents[dest]=k;choices[dest]=j;}}
            }
          }
          prev=next;if(!relaxed)trace.push({parents,choices,opts});
        }
        if(relaxed)return prev[goal];
        if(!Number.isFinite(prev[goal]))return null;
        const x=new Array(items.length);let k=goal;
        for(let i=items.length-1;i>=0;i--){const t=trace[i],j=t.choices[k];if(j<0)throw Error('Combined allocation reconstruction failed');x[i]=t.opts[j].x;k=t.parents[k];}
        return x;
      }
      const lb=dp(true),x=dp(false);
      if(!Number.isFinite(lb))throw Error('Combined lower bound unavailable');
      lower=Math.max(lower,Math.max(0,lb-Math.max(1e-8,lb*1e-10)));
      if(x){const p=trim(x);if(meets(p)&&p.cost<best.cost)best=p;}
      usedResolution=n;
    }
    search(resolution);
    if(refine&&resolution<120&&items.length<=35&&best.cost>0&&(best.cost-lower)/best.cost>.015)search(Math.min(120,resolution*2));
  }
  if(!meets(best)||lower>best.cost+Math.max(1e-6,best.cost*1e-9))throw Error('Combined search bounds inconsistent');
  lower=Math.min(best.cost,lower);
  best.rows.sort((a,b)=>b.cost-a.cost);
  return {...best,status:'planned',baselines,targets,maxLevels,lowerBound:lower,gap:Math.max(0,best.cost-lower),resolution:usedResolution,independent:{cost:independent.cost,rows:independent.rows,finalLevels:independent.finalLevels,separateCost:independentPlans.reduce((s,p)=>s+p.cost,0)}};
}

export function projectProfessionScenario(profession, overrides, attributes){
  let delta=0;const affected=[];
  for(const s of profession.breakdown??[]){
    if(!Object.hasOwn(overrides,s.name))continue;
    const value=overrides[s.name];
    if(!Number.isFinite(value)||value<0||!Number.isFinite(s.points)||s.points<0||!Number.isFinite(s.weight)||s.weight<=0)throw Error('Invalid scenario skill: '+s.name);
    const change=(value-s.points)*s.weight*(profession.kind!=='health'&&attributes.includes(s.name)?20:1)/10000;
    delta+=change;if(change!==0)affected.push({name:s.name,change});
  }
  return {delta,level:profession.level==null?null:profession.level+delta,complete:!!profession.complete,affected};
}

// HP gains and profession gains use the same optimizer units: internal weight / 10000.
// HP percentages are absolute HP per 100 skill points, not profession shares.
// Attribute HP coefficients may exceed 100 in internal units, but attributes are
// fixed/non-purchasable in the optimizer; only their what-if deltas are applied.
export function buildHealthTarget(health){
 if(!health||!Array.isArray(health.breakdown))return null;
 return {name:'Health (HP)',kind:'health',level:health.estimated,observed:health.observed,complete:health.complete,knownCount:health.knownCount,capturedCount:health.capturedCount,breakdown:health.breakdown.filter(r=>Number.isFinite(r.percent)&&r.percent>0).map(r=>({name:r.name,points:r.points,weight:r.percent*100,percent:r.percent}))};
}
