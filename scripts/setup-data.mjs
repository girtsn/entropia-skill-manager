// Install reference data locally; these snapshots are not redistributed with the app.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const dir=fileURLToPath(new URL('../data/',import.meta.url));
const blobs={skills:'976be08e0e2c1b804764c9ebf4c405c5bee788c0',professions:'3182b39726e8965fd846a26748e185f3e0bbb377'};
const github='https://api.github.com/repos/entropiaorme/entropiaorme/git/blobs/';
function professionCategory(n){
 // App's provisional category rules, not an official profession taxonomy.
 if(['Jammer','Biotropic','Sweat Gatherer','Telepath','Translocator'].includes(n))return 'Mindforce';
 if(['Captain','Gunner (Dmg)','Gunner (Hit)','Material Designer','Animal Tamer','Pet Handler','Mentor','Body Sculptor','Colorer','Face Sculptor','Hair Stylist'].includes(n)||n.endsWith('Investigator'))return 'Miscellaneous';
 if(/\((Hit|Dmg)\)$/.test(n)||['Paramedic','Evader','Dodger','Decoy Dispenser'].includes(n))return 'Combat';
 if(/Engineer|Constructor|Engineering/.test(n)||['Tailor','Carpenter','Gardener','Tier Upgrader','Chemist','Gastronomer','Nutritionist','Provisioner','Baiter'].includes(n))return 'Construction';
 if(/Looter|Fisher|Baitfisher/.test(n)||['Surveyor','Prospector','Treasure Hunter','Driller','Miner','Archaeologist','Resource Gatherer'].includes(n))return 'Resource Collecting';
 return 'Miscellaneous';
}
export function transformReference(skills,professions){
 if(!Array.isArray(skills)||!Array.isArray(professions))throw Error('Expected upstream skill and profession arrays');
 const sk=[],hp={},pr=[]; const names=new Set();
 for(const row of skills){if(typeof row.name!=='string'||typeof row.category?.name!=='string'||names.has(row.name))throw Error('Invalid/duplicate skill');names.add(row.name);sk.push({name:row.name,category:row.category.name});if(Number.isFinite(row.hp_increase)&&row.hp_increase>0)hp[row.name]=row.hp_increase;}
 if(!names.has('Food Technology'))sk.push({name:'Food Technology',category:'Unknown'});
 const pn=new Set();for(const row of professions){const name=row.name==='Archaelogist'?'Archaeologist':row.name;if(typeof name!=='string'||!Array.isArray(row.skills)||pn.has(name))throw Error('Invalid/duplicate profession');pn.add(name);// Null weights are unknown, not zero. Preserve them in the local reference.
 const weights=row.skills.map(w=>{if(typeof w.skill?.name!=='string'||(w.weight!==null&&(!Number.isFinite(w.weight)||w.weight<0||w.weight>100)))throw Error('Invalid weight');return {name:w.skill.name,weight:w.weight};});pr.push({name,skills:weights,category:professionCategory(name),categoryProvisional:true});}
 if(!pn.has('Mindforce Chip Engineer'))pr.push({name:'Mindforce Chip Engineer',category:'Construction',categoryProvisional:true,skills:[]});
 return {skills:sk.sort((a,b)=>a.name.localeCompare(b.name)),professions:pr,'health-rates':hp};
}
async function download(name){const r=await fetch(github+blobs[name],{headers:{Accept:'application/vnd.github+json','User-Agent':'EntropiaSkillManager-reference-setup'},signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error(`GitHub returned ${r.status}; use the manual --from option instead.`);const body=await r.json();if(body.encoding!=='base64')throw Error('Unexpected GitHub blob encoding');const b=Buffer.from(body.content,'base64');const hash=createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');if(hash!==blobs[name])throw Error('Reference source checksum mismatch');return JSON.parse(b.toString('utf8'));}
async function main(){const args=process.argv.slice(2);let input;if(args.length===2&&args[0]==='--from')input=resolve(args[1]);else if(args.length===1&&args[0]==='--download'){}else{throw Error('Use npm run setup-data to download the pinned public references, or node scripts/setup-data.mjs --from <folder> with the original skills.json and professions.json files. Reference data is local-only; review upstream terms before use.');}
 const [skills,professions]=await Promise.all(Object.keys(blobs).map(async n=>input?JSON.parse(await readFile(join(input,n+'.json'),'utf8')):download(n)));const out=transformReference(skills,professions);if(out.skills.length<100||out.professions.length<50)throw Error('Incomplete source catalogue');await mkdir(dir,{recursive:true});for(const [name,value] of Object.entries(out))await writeFile(join(dir,name+'.json'),JSON.stringify(value,null,2)+'\n');console.log(`Local reference data installed: ${out.skills.length} skills, ${out.professions.length} professions. Do not commit generated reference files.`);}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
