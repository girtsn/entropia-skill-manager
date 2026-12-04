import test from 'node:test';
import {solveCombinedProfessionPlan,projectProfessionScenario,buildHealthTarget,solveProfessionPlan} from '../src/profession-optimizer.mjs';
import {createSkillCurve} from '../src/skill-curve.mjs';
const curve=createSkillCurve();
const c=(name,start,cap,weights,markup=100)=>({name,start,cap,weights,markup});
const assert=(x,msg)=>{if(!x)throw Error(msg)};
const near=(a,b,t=1e-7)=>assert(Math.abs(a-b)<=t,`${a} != ${b}`);
const linear=(a,b)=>b-a;
test("shared skill purchased only once",()=>{const p=solveCombinedProfessionPlan({baselines:[0,0],targets:[1,1],candidates:[c('A',0,200,[100,100])]},linear);near(p.cost,100);near(p.finalLevels[0],1);near(p.finalLevels[1],1);near(p.independent.separateCost,200);assert(p.rows.length===1,'one row');});
test("joint optimization beats independent plans",()=>{const p=solveCombinedProfessionPlan({baselines:[0,0],targets:[1,1],candidates:[c('A',0,200,[100,0]),c('B',0,200,[0,100]),c('Shared',0,200,[100,100],150)]},linear);near(p.cost,150);near(p.independent.cost,200);assert(p.rows.length===1&&p.rows[0].name==='Shared','shared optimum');});
test("different targets and disjoint skills",()=>{const p=solveCombinedProfessionPlan({baselines:[10,20],targets:[11,22],candidates:[c('A',0,100,[100,0]),c('B',0,400,[0,50],200)]},linear);near(p.cost,900);near(p.finalLevels[0],11);near(p.finalLevels[1],22);});
test("one achieved target and both achieved",()=>{const p=solveCombinedProfessionPlan({baselines:[2,0],targets:[1,1],candidates:[c('A',0,200,[100,100])]},linear);near(p.cost,100);assert(p.finalLevels[0]>=2,'already met');assert(solveCombinedProfessionPlan({baselines:[2,2],targets:[1,2],candidates:[]},linear).status==='achieved','achieved');});
test("unreachable and duplicate skills",()=>{assert(solveCombinedProfessionPlan({baselines:[0,0],targets:[1,1],candidates:[c('A',0,100,[100,0])]},linear).status==='unreachable','unreachable');let ok=false;try{solveCombinedProfessionPlan({baselines:[0,0],targets:[1,1],candidates:[c('A',0,100,[100,0]),c('A',0,100,[0,100])]},linear)}catch{ok=true}assert(ok,'duplicate rejected');});
test("non-grid caps and overshoot",()=>{const p=solveCombinedProfessionPlan({baselines:[0,0],targets:[1,1],candidates:[c('A',0,49.94,[100,100]),c('B',0,50.06,[100,100],200)]},linear);near(p.cost,150.06);near(p.finalLevels[0],1);near(p.finalLevels[1],1);assert(p.lowerBound<=p.cost,'bound');});
test("M4 numerical comparison and feasible cost certificate",()=>{const p=solveCombinedProfessionPlan({baselines:[50,60],targets:[51,61.3],candidates:[c('A',5000,35000,[30,0],900),c('B',1000,35000,[20,30],1800),c('C',7000,35000,[0,25],400)]});assert(p.finalLevels[0]>=51-1e-9&&p.finalLevels[1]>=61.3-1e-9,'target');assert(p.cost<=p.independent.cost+1e-8&&p.lowerBound<=p.cost,'bounds');for(const r of p.rows)near(r.tt,curve.integral(r.start,r.end));});
test("nonconvex combined against independent exhaustive grid",()=>{const f=s=>s+4*Math.sin(s/10);const items=[c('A',0,100,[100,0],110),c('B',0,100,[0,100]),c('C',0,100,[50,50],120)];const p=solveCombinedProfessionPlan({baselines:[0,0],targets:[.8,.7],candidates:items,resolution:80},(a,b)=>f(b)-f(a));let best=Infinity;for(let i=0;i<=10000;i++){const z=i/100,x=Math.max(0,80-z/2),y=Math.max(0,70-z/2);best=Math.min(best,1.1*f(x)+f(y)+1.2*f(z));}assert(p.lowerBound<=best+1e-6&&p.cost>=best-1e-4&&p.cost-best<3,'brute force bound');});
test("scenario deltas including attributes and unchanged inventory",()=>{const p={level:10,complete:true,breakdown:[{name:'Rifle',points:1000,weight:40},{name:'Agility',points:50,weight:5}]};const q=projectProfessionScenario(p,{Rifle:1250,Agility:60},['Agility']);near(q.delta,1.1);near(q.level,11.1);near(p.level,10);near(p.breakdown[0].points,1000);});
test("scenario missing data not inferred",()=>{let ok=false;try{projectProfessionScenario({level:2,breakdown:[{name:'A',points:null,weight:10}]},{A:10},[])}catch{ok=true}assert(ok,'unknown baseline');});

test('HP target uses absolute gain per point, not profession percentage or attribute multiplier',()=>{
 const h=buildHealthTarget({estimated:100,observed:100,complete:true,knownCount:2,capturedCount:2,breakdown:[{name:'Commando',points:1000,percent:.5},{name:'Stamina',points:100,percent:9.25}]});
 near(h.breakdown[0].weight,50);near(h.breakdown[1].weight,925);
 const q=projectProfessionScenario(h,{Commando:1200,Stamina:110},['Stamina']);near(q.delta,1.925);near(q.level,101.925);
 const p=solveProfessionPlan({baseline:h.level,target:101,candidates:[{name:'Commando',start:1000,cap:2000,weight:h.breakdown[0].weight,markup:100}]},linear);near(p.rows[0].pointsAdded,200);near(p.finalLevel,101);near(p.cost,200);
});
test('joint HP and profession target purchases shared skill once',()=>{
 const h=buildHealthTarget({estimated:100,complete:true,breakdown:[{name:'Commando',points:1000,percent:.5}]});
 const p=solveCombinedProfessionPlan({baselines:[100,50],targets:[101,50.4],candidates:[c('Commando',1000,2000,[h.breakdown[0].weight,20])]},linear);near(p.cost,200);near(p.finalLevels[0],101);near(p.finalLevels[1],50.4);near(p.rows[0].gains[0],1);assert(p.rows.length===1,'shared skill');
});
