'use strict';
// A local visual library for a trusted local application. JSON requests
// never name a filesystem location. Only the operator supplies the root.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const M=require('./load.cjs');
const read=async p=>JSON.parse(await fs.readFile(p,'utf8'));
const write=(p,data)=>fs.writeFile(p,data,{flag:'wx'});
const signature='meridian.visual-library';
const commands={
  generate_system_visuals:['systemId','bodies'],
  change_planet_appearance:['bodyId','expectedVisualRevision','preset','settings','preserveGeography','terrainSeed','recipe','timelinePolicy'],
  terraform_planet:['bodyId','expectedVisualRevision','age','years','target'],
  restore_planet_appearance:['bodyId','expectedVisualRevision','restoreRevision']
};
function validateRequest(job){
  if(!job||!Object.hasOwn(commands,job.command))throw Error('Unsupported visual command.');
  M.attributes(job,['command','requestId','reason','turn','campaignId','baseManifestSHA256',...commands[job.command]]);
  if(job.campaignId!==undefined)M.validId(job.campaignId);
  if(job.baseManifestSHA256!==undefined&&(!/^[a-f0-9]{64}$/.test(job.baseManifestSHA256)||job.command==='generate_system_visuals'))
    throw Error('Supply the exact base manifest SHA-256 for a saved visual revision.');
  M.validId(job.requestId);
  if(job.turn!==undefined&&(!Number.isSafeInteger(job.turn)||job.turn<0))throw Error('Invalid turn.');
  if(job.reason!==undefined&&(typeof job.reason!=='string'||job.reason.length>512))throw Error('Invalid reason.');
  if(job.command==='generate_system_visuals')M.validId(job.systemId);
  else{
    M.validId(job.bodyId);
    if(!Number.isSafeInteger(job.expectedVisualRevision)||job.expectedVisualRevision<1)throw Error('Missing or invalid expected visual revision.');
  }
}
function relative(root,p){
  if(typeof p!=='string'||!p||!p.split('/').every(k=>/^[a-zA-Z0-9._-]+$/.test(k)&&k!=='.'&&k!=='..'))throw Error('Invalid asset path.');
  return path.join(root,...p.split('/'));
}
async function loadIndex(root,allowNew){
  let index;
  try{index=await read(path.join(root,'index.json'));}
  catch(e){
    if(e.code!=='ENOENT'||!allowNew)throw e;
    const entries=await fs.readdir(root);
    if(entries.some(k=>k!=='.write-lock'))throw Error('Start with an empty folder or an existing Meridian visual library.');
    index={format:signature,version:1,campaignId:null,bodies:{},history:[]};
  }
  if(index.format!==signature||index.version!==1||!Array.isArray(index.history)||!index.bodies)throw Error('Invalid visual library.');
  return index;
}
async function fetchRevision(root,ref,verifyAll=true){
  const dir=relative(root,ref.folder);
  const bytes=await fs.readFile(path.join(dir,'manifest.json'));
  if(await M.sha256(bytes)!==ref.manifestSHA256)throw Error('Manifest checksum mismatch.');
  const manifest=JSON.parse(bytes);
  if(manifest.bodyId!==ref.bodyId||manifest.visualRevision!==ref.visualRevision||manifest.textureId!==ref.textureId||
     manifest.systemId!==ref.systemId||manifest.campaignId!==ref.campaignId||manifest.parentRevision!==ref.parentRevision||
     manifest.gameSeed!==ref.gameSeed)throw Error('Visual identity mismatch.');
  const files={};
  for(const [rel,checksum] of Object.entries(manifest.checksumsSHA256)){
    if(!verifyAll&&rel!=='recipe.json')continue;
    const data=await fs.readFile(relative(dir,rel));
    if(await M.sha256(data)!==checksum)throw Error('Asset checksum mismatch: '+rel);
    files[rel]=data;
  }
  const recipe=M.validate(JSON.parse(files['recipe.json']));
  if(recipe.textureId!==ref.textureId)throw Error('Recipe belongs to another world.');
  return {recipe,files,manifest};
}
async function prepare(root,index,job){
  if(job.command==='generate_system_visuals'){
    const list=await M.systemRecipes({...job,campaignId:index.campaignId});
    const used=new Set(Object.values(index.bodies).map(ref=>ref.textureId));
    for(const entry of list){
      if(Object.hasOwn(index.bodies,entry.bodyId))throw Error('Body already exists: '+entry.bodyId);
      if(used.has(entry.recipe.textureId))throw Error('Texture family already exists: '+entry.recipe.textureId);
      entry.systemId=job.systemId;
    }
    return list;
  }
  // The head is the last prepared asset, not the last one selected by the host.
  // An exact save pin may deliberately branch off an earlier appearance.
  const prior=job.baseManifestSHA256?
    index.history.flatMap(e=>e.visuals).find(v=>v.bodyId===job.bodyId&&v.visualRevision===job.expectedVisualRevision&&v.manifestSHA256===job.baseManifestSHA256):
    index.bodies[job.bodyId];
  if(!prior||prior.visualRevision!==job.expectedVisualRevision)throw Error('Unknown body or stale visual revision.');
  const entry={bodyId:prior.bodyId,gameSeed:prior.gameSeed,systemId:prior.systemId,prior};
  if(job.command==='restore_planet_appearance'){
    const previous=index.history.flatMap(event=>event.visuals).find(v=>v.bodyId===job.bodyId&&v.visualRevision===job.restoreRevision);
    if(!previous||previous.visualRevision>=prior.visualRevision)throw Error('Choose an earlier revision of this body.');
    const saved=await fetchRevision(root,previous);
    return [{...entry,recipe:saved.recipe,restore:saved,plan:previous.plan,restoredFrom:previous.visualRevision}];
  }
  const {recipe}=await fetchRevision(root,prior,false);
  if(job.command==='terraform_planet'){
    if(M.gas(recipe))throw Error('A terraforming command needs a solid world.');
    const plan=prior.plan?M.validatePlan(prior.plan):{...M.newPlan(recipe),start:'current'};
    if(job.years!==undefined)plan.years=job.years;
    M.attributes(job.target??{},M.targetKeys);Object.assign(plan.target,job.target);
    if(!Number.isSafeInteger(job.age)||job.age<0||job.age>plan.years)throw Error('Invalid requested age.');
    plan.at=job.age/plan.years;
    entry.plan=M.validatePlan(plan);entry.recipe=M.epoch(entry.plan);
  }else{
    entry.recipe=M.changeVisual(recipe,job);
    if(job.timelinePolicy!==undefined&&!['preserve','rebase','end'].includes(job.timelinePolicy))throw Error('Unknown timeline policy.');
    if(prior.plan){
      if(!job.timelinePolicy)throw Error('Choose a timeline policy for this active terraforming project.');
      if(job.timelinePolicy==='preserve'){
        if(job.preserveGeography===false)throw Error('Rebase or end the timeline when replacing geography.');
        entry.plan=prior.plan;
      }else if(job.timelinePolicy==='rebase'){
        if(M.gas(entry.recipe))throw Error('End the timeline before switching to a gas giant.');
        entry.plan={...prior.plan,start:'current',base:entry.recipe,at:0};
      }
    }
  }
  return [entry];
}
async function submit(root,job){
  validateRequest(job);
  await fs.mkdir(root,{recursive:true});
  const lock=path.join(root,'.write-lock');
  try{await fs.mkdir(lock);}catch(e){if(e.code==='EEXIST')throw Error('The visual library is busy.');throw e;}
  try{
    const index=await loadIndex(root,true);
    index.campaignId??=job.campaignId||crypto.randomUUID();
    if(job.campaignId!==undefined&&job.campaignId!==index.campaignId)throw Error('This visual library belongs to another campaign.');
    const requestSHA256=await M.sha256(M.json(job));
    const replay=index.history.find(e=>e.requestId===job.requestId);
    if(replay){
      if(replay.requestSHA256!==requestSHA256)throw Error('Request ID already used for a different request.');
      for(const ref of replay.visuals)await fetchRevision(root,ref);
      return replay;
    }
    const items=await prepare(root,index,job);
    const transaction='revisions/'+crypto.randomUUID();
    const event={state:'prepared',command:job.command,requestId:job.requestId,turn:job.turn??null,reason:job.reason??null,requestSHA256,visuals:[]};
    const engine=M.engine();
    for(const [i,item] of items.entries()){
      const {bodyId,systemId,gameSeed,recipe,prior}=item;
      const parentRevision=prior?.visualRevision??null,visualRevision=(index.bodies[bodyId]?.visualRevision??0)+1;
      const meta={campaignId:index.campaignId,systemId,bodyId,gameSeed,visualRevision,parentRevision,restoredFrom:item.restoredFrom??null};
      const folder=transaction+'/'+String(i+1).padStart(3,'0');
      let files;
      if(item.restore){
        // Rollback creates a new revision and preserves the exact archived pixels.
        files=item.restore.files;files['manifest.json']=M.json({...item.restore.manifest,...meta});
      }else files=await M.files(recipe,engine.generate(recipe,2048),meta);
      for(const [rel,bytes] of Object.entries(files)){
        const dest=relative(root,folder+'/'+rel);
        await fs.mkdir(path.dirname(dest),{recursive:true});await write(dest,bytes);
      }
      const ref={systemId,...meta,textureId:recipe.textureId,folder,manifestSHA256:await M.sha256(files['manifest.json'])};
      if(item.plan)ref.plan=item.plan;
      await fetchRevision(root,ref);
      index.bodies[bodyId]=ref;event.visuals.push(ref);
    }
    index.history.push(event);
    // Only the final index rename publishes the entire request to readers.
    const temp=path.join(root,'.index-'+crypto.randomUUID()+'.tmp');
    await write(temp,M.json(index));await fs.rename(temp,path.join(root,'index.json'));
    return event;
  }finally{await fs.rmdir(lock);}
}
async function verify(root){
  const index=await loadIndex(root,false),heads={},requests=new Set();
  for(const event of index.history){
    if(requests.has(event.requestId))throw Error('Duplicate request ID in history.');
    requests.add(event.requestId);
    for(const ref of event.visuals){
      const previous=heads[M.validId(ref.bodyId)];
      const invalidParent=previous?(!Number.isInteger(ref.parentRevision)||ref.parentRevision<1||ref.parentRevision>previous.visualRevision):ref.parentRevision!==null;
      if(invalidParent||ref.visualRevision!==(previous?.visualRevision??0)+1||ref.campaignId!==index.campaignId||
        (previous&&(ref.textureId!==previous.textureId||ref.gameSeed!==previous.gameSeed||ref.systemId!==previous.systemId)))throw Error('Broken visual history.');
      await fetchRevision(root,ref);heads[ref.bodyId]=ref;
    }
  }
  if(JSON.stringify(heads)!==JSON.stringify(index.bodies))throw Error('Library index disagrees with history.');
  return {verified:true,bodies:Object.keys(heads).length,requests:requests.size,revisions:index.history.reduce((n,e)=>n+e.visuals.length,0)};
}
async function main(){
  const [action,file,root]=process.argv.slice(2);
  if(action==='catalogue')return M.catalogue();
  if(action==='verify'&&file)return verify(path.resolve(file));
  if(action==='submit'&&file&&root)return submit(path.resolve(root),await read(file));
  throw Error('Usage: node tools/visuals.cjs catalogue | submit REQUEST.json LIBRARY | verify LIBRARY');
}
if(require.main===module)main().then(result=>console.log(JSON.stringify(result,null,2))).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={submit,verify,fetchRevision,validateRequest};
