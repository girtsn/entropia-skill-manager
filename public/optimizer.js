import {solveProfessionPlan,solveCombinedProfessionPlan,projectProfessionScenario,buildHealthTarget} from '/profession-optimizer.mjs';
import {MAX_SKILL} from '/skill-curve.mjs';
function bootOptimizer(){
  const $=id=>document.getElementById(id);
  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const fmt=(n,d=2)=>n==null?'—':Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
  const number=node=>node.value.trim()===''?null:Number(node.value);
  const table=(headers,rows)=>{const wrap=el('div',undefined,'tablewrap'),t=el('table'),h=el('thead'),b=el('tbody'),tr=el('tr');for(const x of headers)tr.append(el('th',x));h.append(tr);t.append(h,b);for(const r of rows){const row=el('tr');for(const v of r){const td=el('td');if(v instanceof Node)td.append(v);else td.textContent=v;row.append(td);}b.append(row);}wrap.append(t);return wrap;};
  const numeric=(value,min,max,placeholder)=>{const e=el('input');e.type='number';e.step='any';e.min=String(min);e.max=String(max);if(value!=null)e.value=String(value);if(placeholder)e.placeholder=placeholder;return e;};
  const slots=[{suffix:''},{suffix:'2'}];
  let state=null,selected=[],inputs=[],loading=false,running=false,scenario=Object.create(null),scenarioOptions=new Map(),request=0;
  const clear=()=>{request++;$('optResult').replaceChildren();};
  const warn=(root,message)=>root.append(el('p',message,'warning'));
  function showError(message){clear();warn($('optResult'),message);}
  const attributes=()=>state.rows.filter(r=>r.category==='Attributes').map(r=>r.name);
  const project=p=>projectProfessionScenario(p,scenario,attributes());
  const optimizationTargets=()=>[...state.professions,buildHealthTarget(state.health)].filter(Boolean);
  const observedFor=p=>p?.kind==='health'?p.observed:state.observedProfessions?.[p?.name]??null;
  const weightText=(w,p)=>p?.kind==='health'?fmt(w/100,5)+'% HP':fmt(w,2)+'%';
  const getSlot=(id,d)=>$(id+slots[d].suffix);
  function baseline(d){
    const p=selected[d];if(!p)return null;
    const mode=getSlot('optBaselineMode',d).value;
    const base=mode==='manual'?number(getSlot('optManual',d)):mode==='scanned'?observedFor(p):p.complete?p.level:null;
    return base==null?null:base+project(p).delta;
  }
  function baselineChanged(){
    for(let d=0;d<2;d++){
      const p=selected[d];getSlot('optManualLabel',d).hidden=getSlot('optBaselineMode',d).value!=='manual';
      const b=baseline(d),delta=p?project(p).delta:0;
      getSlot('optBaselineInfo',d).textContent=b==null?'Complete calculated, scanned or manual baseline required.':'Scenario starting standing: '+fmt(b,4)+(delta?' (change '+(delta>0?'+':'')+fmt(delta,4)+')':'')+' · target is absolute.';
    }
    clear();
  }
  function syncScenario(){
    const root=$('optScenarioRows');root.replaceChildren();
    const changes=Object.entries(scenario);
    $('optScenarioCount').textContent=changes.length?changes.length+' hypothetical skill changes — not saved.':'No hypothetical changes; using saved inventory.';
    if(!changes.length)return;
    const rows=changes.map(([name,value])=>{
      const r=scenarioOptions.get(name),remove=el('button','Reset');remove.type='button';remove.onclick=()=>{delete scenario[name];updateScenario();};
      return [name,fmt(r.points),fmt(value),fmt(value-r.points),remove];
    });
    root.append(table(['Skill','Saved points','What-if points','Change',''],rows));
    const affected=optimizationTargets().map(p=>({p,q:project(p)})).filter(({q})=>q.affected.length).sort((a,b)=>Math.abs(b.q.delta)-Math.abs(a.q.delta));
    root.append(el('h4','Affected professions and Health (HP)'));
    root.append(table(['Profession','Saved calculated','What-if calculated','Level change','Coverage'],affected.map(({p,q})=>[p.name,fmt(p.level,4),fmt(q.level,4),(q.delta>0?'+':'')+fmt(q.delta,4),q.complete?'Complete':'Partial / known weights only'])));
    if(!affected.length)root.append(el('p','No known profession or HP contributions are affected.','muted'));
  }
  function setScenario(name,value){
    const r=scenarioOptions.get(name);
    if(!r||!Number.isFinite(value)||value<0||value>MAX_SKILL)throw Error('Choose a saved skill and enter a valid hypothetical value (0–'+MAX_SKILL+').');
    if(value===r.points)delete scenario[name];else scenario[name]=value;
    updateScenario();
  }
  function updateScenario(){syncScenario();renderProfession(false);}
  function renderProfession(reset=true){
    if(!state)return;
    const previous=new Map(inputs.map(x=>[x.name,{use:x.use.checked,mu:x.markup.value,cap:x.cap.value}]));
    const prior=selected.map(p=>p?.name);
    clear();inputs=[];$('optInputs').replaceChildren();
    selected=slots.map((_,d)=>optimizationTargets().find(p=>p.name===getSlot('optProfession',d).value)??null);
    const dual=!!selected[1];$('optSecondFields').hidden=!dual;$('optInfo2').hidden=!dual;$('optBaselineInfo2').hidden=!dual;
    getSlot('optTarget',1).required=dual;getSlot('optTarget',1).disabled=!dual;
    for(let d=0;d<2;d++){
      const p=selected[d],observed=observedFor(p);
      getSlot('optInfo',d).textContent=p?'Calculated: '+fmt(project(p).level,4)+(p.complete?' (complete)':' (partial)')+' · scanned: '+fmt(observed,6)+(p.kind==='health'?' · HP contributors: '+p.capturedCount+'/'+p.knownCount:' · known weights: '+fmt(p.knownWeight,2)+'% · captured weights: '+fmt(p.scannedWeight,2)+'%'+(p.unknownWeights?.length?' · unknown weights: '+p.unknownWeights.join(', '):'')):'Choose a profession.';
      getSlot('optBaselineMode',d).querySelector('[value=scanned]').disabled=observed==null;
      if(reset&&prior[d]!==p?.name){getSlot('optBaselineMode',d).value=p?.kind==='health'&&!p.complete&&observed!=null?'scanned':'calculated';getSlot('optManual',d).value='';const b=p?.complete?project(p).level:observed;getSlot('optTarget',d).value=b==null?'':String(Math.floor(b)+1);}
    }
    $('optRun').disabled=!selected[0]||running||loading;
    if(!selected[0]){baselineChanged();return;}
    if(dual&&selected[0].name===selected[1].name){$('optRun').disabled=true;warn($('optInputs'),'Choose two different targets.');baselineChanged();return;}
    const union=new Map(),known=new Map(state.rows.map(r=>[r.name,r]));
    selected.forEach((p,d)=>{for(const s of p?.breakdown??[]){let entry=union.get(s.name);if(!entry){entry={name:s.name,weights:[0,0],points:s.points};union.set(s.name,entry);}entry.weights[d]=s.weight;}});
    const rows=[];
    for(const s of union.values()){
      const r=known.get(s.name),start=Object.hasOwn(scenario,s.name)?scenario[s.name]:s.points,priced=r?.price?.markup??r?.markup??null;
      const eligible=start!=null&&Number.isFinite(start)&&start>=0&&start<MAX_SKILL&&r&&r.category!=='Attributes'&&r.category!=='Social'&&r.name!=='Health'&&['assumed','confirmed'].includes(r.eligibility);
      const old=previous.get(s.name);
      const use=el('input');use.type='checkbox';use.checked=!!eligible&&(old?.use??true);use.disabled=!eligible;use.setAttribute('aria-label','Use '+s.name);
      const markup=numeric(priced,.000001,1e8,'No price');markup.disabled=!eligible;if(old)markup.value=old.mu;markup.setAttribute('aria-label',s.name+' markup percent');
      const cap=numeric(null,0,MAX_SKILL,'Global cap');cap.disabled=!eligible;if(old)cap.value=old.cap;cap.setAttribute('aria-label',s.name+' maximum skill points');
      const points=numeric(start,0,MAX_SKILL,'Not scanned');points.disabled=!scenarioOptions.has(s.name);points.setAttribute('aria-label',s.name+' hypothetical starting points');
      points.onchange=()=>{try{setScenario(s.name,number(points));}catch(e){points.value=start??'';showError(e.message);}};
      const price=r?.price,source=price?[price.source,price.period,price.date].filter(Boolean).join(' · '):'Missing';
      const reason=eligible?'Check unlocked':start==null?'Starting skill not scanned':r?.category==='Attributes'?'Attribute — not chippable':'Excluded / eligibility unknown';
      inputs.push({name:s.name,weights:s.weights,start,eligible,use,markup,cap,priced,source});
      rows.push([use,s.name,weightText(s.weights[0],selected[0]),...(dual?[weightText(s.weights[1],selected[1])]:[]),fmt(s.points),points,markup,cap,eligible?source+' · '+reason:reason]);
    }
    $('optInputs').append(table(['Use','Skill',selected[0]?.kind==='health'?'HP per 100 pts':dual?'Weight 1':'Weight',...(dual?[selected[1]?.kind==='health'?'HP per 100 pts':'Weight 2']:[]),'Saved points','What-if points','Markup %','Max points','Price source / status'],rows));
    baselineChanged();
  }
  async function load(){
    if(loading||running)return;loading=true;$('optReload').disabled=true;$('optRun').disabled=true;clear();
    try{
      const response=await fetch('/api/state',{cache:'no-store'});if(!response.ok)throw Error('Unable to load saved skills and prices');state=await response.json();
      scenario=Object.create(null);inputs=[];scenarioOptions=new Map(state.rows.filter(r=>r.name!=='Health'&&Number.isFinite(r.points)&&r.points>=0&&r.points<=MAX_SKILL).map(r=>[r.name,r]));
      const scenarioSelect=$('optScenarioSkill');scenarioSelect.replaceChildren(new Option('Choose a saved skill',''),...[...scenarioOptions.keys()].sort().map(n=>new Option(n,n)));$('optScenarioValue').value='';
      for(let d=0;d<2;d++){
        const select=getSlot('optProfession',d),prior=select.value;
        select.replaceChildren(new Option(d?'No second target':'Choose a target',''),...optimizationTargets().sort((a,b)=>a.name.localeCompare(b.name)).map(p=>new Option(p.name,p.name)));select.value=prior;
      }
      $('optMarket').textContent='Market period: '+state.market.period+' · '+(state.market.fallback?'fallback enabled':'no fallback')+' · loaded '+new Date().toLocaleTimeString()+(state.active?' · scan active: finish and reload before planning':'')+' · what-if changes reset on reload';
      syncScenario();renderProfession();
    }catch(e){showError(e.message);}finally{loading=false;$('optReload').disabled=false;$('optRun').disabled=!selected[0]||selected[0]?.name===selected[1]?.name;}
  }
  function renderResult(p, omitted,warnings,sources,names,dual){
    const root=$('optResult');root.replaceChildren();
    for(const w of warnings)warn(root,w);
    if(omitted.length)warn(root,'Not considered: '+omitted.join('; ')+'. The minimum applies only to included candidates.');
    const levels=dual?p.finalLevels:[p.finalLevel],max=dual?p.maxLevels:[p.maxLevel],bases=dual?p.baselines:[p.baseline],targets=dual?p.targets:[p.target];
    if(p.status==='unreachable'){warn(root,'Target cannot be reached with included skills and caps.');root.append(table(['Profession','Target','Maximum modeled'],names.map((n,d)=>[n,fmt(targets[d],4),fmt(max[d],4)])));return;}
    root.append(table(['Profession','Scenario start','Target','Modeled final','Gain','Overshoot'],names.map((n,d)=>[n,fmt(bases[d],6),fmt(targets[d],6),fmt(levels[d],6),fmt(levels[d]-bases[d],6),fmt(Math.max(0,levels[d]-targets[d]),6)])));
    if(p.status==='achieved'){root.append(el('p','Targets already reached on selected baselines. Estimated purchase cost: 0 PED.','good'));return;}
    const stats=el('div',undefined,'stats');for(const [name,value] of [['Estimated total purchase cost',fmt(p.cost)+' PED'],['Filled implant TT required',fmt(p.totalTT,4)+' PED'],['Numerical lower bound',fmt(p.lowerBound)+' PED'],['Maximum modeled cost gap',fmt(p.gap,4)+' PED']]){const card=el('div');card.append(el('small',name),el('strong',value));stats.append(card);}root.append(stats);
    root.append(el('p','Plan is at most '+fmt(p.gap,4)+' PED above the computed lower bound ('+fmt(p.cost?100*p.gap/p.cost:0,3)+'% of plan cost), within numerical integration precision. This is a continuous-price model bound, not a guarantee of actual auction availability. Grid: '+p.resolution+' steps per active target (0 = single-target fallback).','muted'));
    if(dual&&p.independent){
      root.append(el('p','Separate target plans: '+fmt(p.independent.separateCost)+' PED before removing overlapping purchases; merged independent plans: '+fmt(p.independent.cost)+' PED. Joint optimization saves '+fmt(Math.max(0,p.independent.cost-p.cost))+' PED compared with the merged plans.','muted'));
    }else if(!dual&&p.singleSkill)root.append(el('p','Cheapest single-skill alternative: '+p.singleSkill.name+' · '+fmt(p.singleSkill.cost)+' PED. Savings: '+fmt(Math.max(0,p.singleSkill.cost-p.cost))+' PED.','muted'));
    else if(!dual)root.append(el('p','No single included skill can reach the target within the selected caps.','muted'));
    root.append(table(['Skill to buy','Scenario points','Target points','Points gained',...(dual?['Gain: '+names[0],'Gain: '+names[1]]:['Gain: '+names[0]]),'Filled TT (PED)','MU %','Estimated cost (PED)','Price source'],p.rows.map(r=>[r.name,fmt(r.start,2),fmt(r.end,4),fmt(r.pointsAdded,4),...(dual?r.gains.map(v=>fmt(v,6)):[fmt(r.gain,6)]),fmt(r.tt,4),fmt(r.markup,2)+'%',fmt(r.cost,4),sources.get(r.name)])));
    if(Object.keys(scenario).length)warn(root,'Costs cover only purchases from your hypothetical scenario values, not the cost of reaching those scenario values from your actual inventory.');
    root.append(el('p','Buy and insert filled implants for the listed skills (order does not change the modeled outcome). TT is continuous; round purchase amounts up as needed, split into actual available implants, and verify in the game. Shared skills are bought once. No extra ESI cost or extraction loss is charged to the buyer. Auction lot sizes, price changes, unlocking and fees are not modeled. Recalculate after each purchase.','muted'));
  }
  document.addEventListener('profession-observations-cleared',()=>{if(!state)return;state.observedProfessions={};state.professionObservedDate=null;for(let d=0;d<2;d++){const mode=getSlot('optBaselineMode',d);if(mode.value==='scanned'&&selected[d]?.kind!=='health')mode.value='calculated';}renderProfession(false);});
  document.addEventListener('working-skills-cleared',()=>{state=null;selected=[];inputs=[];scenario=Object.create(null);scenarioOptions.clear();clear();$('optInputs').replaceChildren();$('optScenarioRows').replaceChildren();$('optScenarioCount').textContent='Working inventory cleared. Reload saved skills & prices.';$('optScenarioSkill').replaceChildren(new Option('Choose a saved skill',''));$('optScenarioValue').value='';for(let d=0;d<2;d++){getSlot('optProfession',d).value='';getSlot('optTarget',d).value='';getSlot('optManual',d).value='';getSlot('optInfo',d).textContent='';getSlot('optBaselineInfo',d).textContent='';} $('optRun').disabled=true;});
  $('optReload').onclick=load;
  for(let d=0;d<2;d++){
    getSlot('optProfession',d).onchange=()=>renderProfession();
    getSlot('optBaselineMode',d).onchange=baselineChanged;getSlot('optManual',d).oninput=baselineChanged;
  }
  $('optScenarioSkill').onchange=()=>{const name=$('optScenarioSkill').value;$('optScenarioValue').value=Object.hasOwn(scenario,name)?scenario[name]:scenarioOptions.get(name)?.points??'';};
  $('optScenarioApply').onclick=()=>{try{setScenario($('optScenarioSkill').value,number($('optScenarioValue')));}catch(e){showError(e.message);}};
  $('optScenarioReset').onclick=()=>{scenario=Object.create(null);$('optScenarioSkill').onchange();updateScenario();};
  $('optForm').addEventListener('input',clear);
  $('optForm').addEventListener('submit',async e=>{
    e.preventDefault();clear();if(!selected[0]||running||loading)return;
    const professions=selected.filter(Boolean),dual=professions.length===2,baselines=professions.map((p,d)=>baseline(d)),targets=professions.map((p,d)=>number(getSlot('optTarget',d))),globalCap=number($('optCap'));
    if(baselines.some(b=>b==null||!Number.isFinite(b)||b<0||b>10000)){showError('Complete the skill scan or explicitly select a scanned/manual baseline for each target.');return;}
    if(targets.some(t=>t==null||!Number.isFinite(t)||t<0||t>10000)||globalCap==null||!Number.isFinite(globalCap)||globalCap<0||globalCap>MAX_SKILL){showError('Enter valid targets and skill cap.');return;}
    const candidates=[],omitted=[],warnings=[],sources=new Map(),names=professions.map(p=>p.name);
    if(dual&&names[0]===names[1]){showError('Choose two different targets.');return;}
    professions.forEach((p,d)=>{
      if(getSlot('optBaselineMode',d).value!=='calculated')warnings.push(p.name+': baseline may not match the saved skill snapshot; verify its value.'+(p.kind==='health'?' Scanned HP is an integer; fractional HP is unknown.':' Scanned on: '+(state.professionObservedDate??'not recorded')+'.'));
      if(!p.complete)warnings.push(p.name+': incomplete contribution data; unknown weights or starting skills may alter the true cheapest plan.');
    });
    if(professions.some(p=>p.kind==='health'))warnings.push('HP uses the corrected empirical model (Stamina 0.0925 HP per point). Attributes are held fixed in purchases; use what-if for natural gains. The predicted HP is continuous; verify in-game.');
    if(state.active)warnings.push('A scan was active when data was loaded. Reload after finishing.');
    for(const x of inputs){
      if(!x.eligible){if(x.start==null)omitted.push(x.name+' (unknown points)');continue;}
      if(!x.use.checked){omitted.push(x.name+' (excluded)');continue;}
      const mu=number(x.markup),cap=Math.min(globalCap,number(x.cap)??globalCap);
      if(mu==null||!Number.isFinite(mu)||mu<=0||mu>1e8){omitted.push(x.name+' (no valid price)');continue;}
      if(!Number.isFinite(cap)||cap<=x.start){omitted.push(x.name+' (skill cap)');continue;}
      sources.set(x.name,mu===x.priced?x.source:'Scenario override (not saved)');
      candidates.push({name:x.name,start:x.start,weight:x.weights[0],weights:x.weights,markup:mu,cap});
    }
    if(candidates.some(c=>c.cap>35000))warnings.push('Search allows levels above 35,000; M4 accuracy there remains exploratory.');
    if(candidates.some(c=>c.start<500))warnings.push('Some candidates are in the empirical low-skill region; check that each skill is unlocked and can receive implants.');
    running=true;$('optRun').disabled=true;$('optReload').disabled=true;const id=request;
    $('optResult').append(el('p','Searching across '+(dual?'both targets':'skill allocations')+'…','muted'));
    await new Promise(resolve=>setTimeout(resolve,30));
    try{
      const p=dual?solveCombinedProfessionPlan({baselines,targets,candidates}):solveProfessionPlan({baseline:baselines[0],target:targets[0],candidates});
      if(id===request)renderResult(p,omitted,warnings,sources,names,dual);
    }catch(err){if(id===request)showError(err.message);}
    finally{running=false;$('optReload').disabled=false;$('optRun').disabled=!selected[0]||selected[0]?.name===selected[1]?.name;}
  });
  document.querySelector('[data-tab=optimizer]').addEventListener('click',()=>{if(!state)load();});
}
bootOptimizer();
