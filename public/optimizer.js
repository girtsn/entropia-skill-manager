import {solveProfessionPlan} from '/profession-optimizer.mjs';
import {MAX_SKILL} from '/skill-curve.mjs';
function bootOptimizer(){
  const $=id=>document.getElementById(id);
  const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const fmt=(n,d=2)=>n==null?'—':Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
  const number=(node)=>node.value.trim()===''?null:Number(node.value);
  const addRow=(body,values)=>{const tr=el('tr');for(const v of values){const td=el('td');if(v instanceof Node)td.append(v);else td.textContent=v;tr.append(td);}body.append(tr);};
  const table=(headers,rows)=>{const wrap=el('div',undefined,'tablewrap'),t=el('table'),h=el('thead'),b=el('tbody'),tr=el('tr');for(const x of headers)tr.append(el('th',x));h.append(tr);t.append(h,b);for(const r of rows)addRow(b,r);wrap.append(t);return wrap;};
  const numeric=(value,min,max,placeholder)=>{const e=el('input');e.type='number';e.step='any';e.min=String(min);e.max=String(max);if(value!=null)e.value=String(value);if(placeholder)e.placeholder=placeholder;return e;};
  let state=null, selected=null, inputs=[], loading=false;
  const clear=()=>{$('optResult').replaceChildren();};
  function showError(message){clear();$('optResult').append(el('p',message,'warning'));}
  function baseline(){
    const mode=$('optBaselineMode').value;
    if(mode==='manual')return number($('optManual'));
    if(mode==='scanned')return state?.observedProfessions?.[selected?.name]??null;
    return selected?.complete?selected.level:null;
  }
  function baselineChanged(){
    $('optManualLabel').hidden=$('optBaselineMode').value!=='manual';
    const b=baseline();$('optBaselineInfo').textContent=b==null?'A complete calculated standing, scanned standing or manual baseline is required.':'Baseline: '+fmt(b,4)+' · target is an absolute profession level.';
    clear();
  }
  function renderProfession(){
    clear();inputs=[];$('optInputs').replaceChildren();
    selected=state?.professions?.find(p=>p.name===$('optProfession').value)??null;
    if(!selected){$('optInfo').textContent='Choose a profession.';$('optRun').disabled=true;baselineChanged();return;}
    const p=selected, observed=state.observedProfessions?.[p.name];
    $('optInfo').textContent='Calculated: '+fmt(p.level,4)+(p.complete?' (complete)':' (partial)')+' · scanned: '+fmt(observed,6)+' · known weights: '+fmt(p.knownWeight,2)+'% · captured weights: '+fmt(p.scannedWeight,2)+'%'+(p.unknownWeights?.length?' · unknown weights: '+p.unknownWeights.join(', '):'');
    $('optBaselineMode').querySelector('[value=scanned]').disabled=observed==null;
    $('optBaselineMode').value='calculated';$('optManual').value='';
    const rows=[], known=new Map(state.rows.map(r=>[r.name,r]));
    for(const s of p.breakdown){
      const r=known.get(s.name), start=s.points, priced=r?.price?.markup??r?.markup??null;
      const eligible=start!=null&&Number.isFinite(start)&&start>=0&&start<MAX_SKILL&&r&&['assumed','confirmed'].includes(r.eligibility);
      const use=el('input');use.type='checkbox';use.checked=!!eligible;use.disabled=!eligible;use.setAttribute('aria-label','Use '+s.name);
      const markup=numeric(priced,.000001,1e8,'No price');markup.disabled=!eligible;markup.setAttribute('aria-label',s.name+' markup percent');
      const cap=numeric(null,0,MAX_SKILL,'Global cap');cap.disabled=!eligible;cap.setAttribute('aria-label',s.name+' maximum skill points');
      const price=r?.price,source=price?[price.source,price.period,price.date].filter(Boolean).join(' · '):'Missing';
      const reason=eligible?'Check unlocked':start==null?'Starting skill not scanned':r?.category==='Attributes'?'Attribute — not chippable':'Excluded / eligibility unknown';
      inputs.push({s,start,eligible,use,markup,cap,priced,source});
      rows.push([use,s.name,fmt(s.weight,2)+'%',fmt(start),markup,cap,eligible?source+' · '+reason:reason]);
    }
    $('optInputs').append(table(['Use','Skill','Weight','Current points','Markup %','Max points','Price source / status'],rows));
    $('optRun').disabled=false;
    const b=selected.complete?selected.level:observed;
    if(b!=null)$('optTarget').value=String(Math.floor(b)+1);else $('optTarget').value='';
    baselineChanged();
  }
  async function load(){
    if(loading)return;loading=true;$('optReload').disabled=true;$('optRun').disabled=true;clear();
    try{
      const response=await fetch('/api/state',{cache:'no-store'});if(!response.ok)throw Error('Unable to load saved skills and prices');state=await response.json();
      const previous=$('optProfession').value;
      $('optProfession').replaceChildren(new Option('Choose a profession',''),...[...state.professions].sort((a,b)=>a.name.localeCompare(b.name)).map(p=>new Option(p.name,p.name)));
      $('optProfession').value=previous;
      $('optMarket').textContent='Market period: '+state.market.period+' · '+(state.market.fallback?'fallback enabled':'no fallback')+' · loaded '+new Date().toLocaleTimeString()+(state.active?' · scan active: finish and reload before planning':'');
      renderProfession();
    }catch(e){showError(e.message);}finally{loading=false;$('optReload').disabled=false;}
  }
  function renderResult(p, omitted, warnings, sources){
    const root=$('optResult');root.replaceChildren();
    for(const w of warnings)root.append(el('p',w,'warning'));
    if(omitted.length)root.append(el('p','Not considered: '+omitted.join('; ')+'. The minimum applies only to included candidates.','warning'));
    if(p.status==='unreachable'){root.append(el('p','Target cannot be reached with the included skills and caps. Maximum modeled standing: '+fmt(p.maxLevel,4)+'.','warning'));return;}
    if(p.status==='achieved'){root.append(el('p','Target already reached on the selected baseline. Estimated purchase cost: 0 PED.','good'));return;}
    const stats=el('div',undefined,'stats');for(const [name,value] of [['Estimated total purchase cost',fmt(p.cost)+' PED'],['Filled implant TT required',fmt(p.totalTT,4)+' PED'],['Modeled final standing',fmt(p.finalLevel,6)],['Numerical lower bound',fmt(p.lowerBound)+' PED']]){const card=el('div');card.append(el('small',name),el('strong',value));stats.append(card);}root.append(stats);
    root.append(el('p','Cost is at most '+fmt(p.gap,4)+' PED above the computed lower bound ('+fmt(p.cost?100*p.gap/p.cost:0,3)+'% of plan cost), within numerical integration precision. This is a continuous-price model bound, not a guarantee of actual auction availability. Grid: '+p.resolution+' steps.','muted'));
    if(p.singleSkill)root.append(el('p','Cheapest single-skill alternative: '+p.singleSkill.name+' · '+fmt(p.singleSkill.cost)+' PED. Estimated savings with the suggested plan: '+fmt(Math.max(0,p.singleSkill.cost-p.cost))+' PED.','muted'));
    else root.append(el('p','No single included skill can reach the target within the selected caps.','muted'));
    root.append(table(['Skill to buy','Current points','Target points','Points gained','Prof. levels gained','Filled TT (PED)','MU %','Estimated cost (PED)','Price source'],p.rows.map(r=>[r.name,fmt(r.start,2),fmt(r.end,4),fmt(r.pointsAdded,4),fmt(r.gain,6),fmt(r.tt,4),fmt(r.markup,2)+'%',fmt(r.cost,4),sources.get(r.name)])));
    root.append(el('p','Buy and insert filled implants for the listed skills (order does not change the modeled outcome). TT is continuous; round purchase amounts up as needed, split into actual available implants, and verify in the game. No extra ESI cost or extraction loss is charged to the buyer. Auction lot sizes, price changes, unlocking and fees are not modeled. Recalculate after each purchase.','muted'));
  }
  $('optReload').onclick=load;
  $('optProfession').onchange=renderProfession;
  $('optBaselineMode').onchange=baselineChanged;
  $('optManual').oninput=baselineChanged;
  $('optForm').addEventListener('input',clear);
  $('optForm').addEventListener('submit',async e=>{
    e.preventDefault();clear();if(!selected)return;
    const b=baseline(),target=number($('optTarget')), globalCap=number($('optCap'));
    if(b==null||!Number.isFinite(b)||b<0){showError('Complete the skill scan or explicitly select a scanned/manual baseline.');return;}
    if(target==null||!Number.isFinite(target)||target<0||target>10000||globalCap==null||!Number.isFinite(globalCap)||globalCap<0||globalCap>MAX_SKILL){showError('Enter a valid target and skill cap.');return;}
    const candidates=[],omitted=[],warnings=[],sources=new Map();
    if($('optBaselineMode').value!=='calculated')warnings.push('Selected baseline may not match the saved skill snapshot; verify its date and value. Scanned on: '+(state.professionObservedDate??'not recorded')+'.');
    if(!selected.complete)warnings.push('Incomplete profession data: unknown weights or starting skills may alter the true cheapest plan.');
    if(state.active)warnings.push('A scan was active when data was loaded. Reload after finishing.');
    for(const x of inputs){
      if(!x.eligible){if(x.start==null)omitted.push(x.s.name+' (unknown points)');continue;}
      if(!x.use.checked){omitted.push(x.s.name+' (excluded)');continue;}
      const mu=number(x.markup), cap=Math.min(globalCap,number(x.cap)??globalCap);
      if(mu==null||!Number.isFinite(mu)||mu<=0||mu>1e8){omitted.push(x.s.name+' (no valid price)');continue;}
      if(!Number.isFinite(cap)||cap<=x.start){omitted.push(x.s.name+' (skill cap)');continue;}
      sources.set(x.s.name,mu===x.priced?x.source:'Scenario override (not saved)');
      candidates.push({name:x.s.name,start:x.start,weight:x.s.weight,markup:mu,cap});
    }
    if(candidates.some(c=>c.cap>35000))warnings.push('Search allows levels above 35,000; M4 accuracy there remains exploratory.');
    if(candidates.some(c=>c.start<500))warnings.push('Some candidates are in the empirical low-skill region; check that each skill is unlocked and can receive implants.');
    $('optRun').disabled=true;$('optResult').append(el('p','Searching across skill allocations…','muted'));
    await new Promise(resolve=>setTimeout(resolve,30));
    try{const p=solveProfessionPlan({baseline:b,target,candidates});renderResult(p,omitted,warnings,sources);}catch(err){showError(err.message);}finally{$('optRun').disabled=false;}
  });
  document.querySelector('[data-tab=optimizer]').addEventListener('click',()=>{if(!state)load();});
}
bootOptimizer();
