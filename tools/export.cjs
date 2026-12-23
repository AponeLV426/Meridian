'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),M=require('./load.cjs');
async function save(r,dir,engine=M.engine(),revision){
  const out=path.resolve(dir);
  await fs.mkdir(path.dirname(out),{recursive:true});
  await fs.mkdir(out); // existing worlds must never be replaced
  const maps=engine.generate(r,2048,step=>console.log(r.name,'·',step));
  const files=await M.visualFiles(r,maps,revision);
  for(const [key,data] of Object.entries(files)){
    const dest=path.join(out,key);
    await fs.mkdir(path.dirname(dest),{recursive:true});
    await fs.writeFile(dest,data,{flag:'wx'});
  }
  console.log('Saved',out);
}
async function main(){
  const [file,dest]=process.argv.slice(2);
  if(!file||!dest)throw Error('Usage: node tools/export.cjs recipe.json|default|star NEW_FOLDER');
  const data=file==='default'?M.defaults:file==='star'?M.starDefaults:JSON.parse(await fs.readFile(file,'utf8'));
  const timeline=data?.format==='meridian.terraform';
  if(Array.isArray(data)||timeline){
    const recipes=timeline?M.stages(data):data.map(M.validateVisual);
    if(!recipes.length||recipes.length>100||recipes.some(r=>M.isStar(r)!==M.isStar(recipes[0])))
      throw Error('Provide 1 to 100 planets or 1 to 100 stars per batch.');
    await fs.mkdir(dest);
    const engine=M.engine();
    await fs.writeFile(path.join(dest,'recipes.json'),M.json(recipes));
    if(timeline)await fs.writeFile(path.join(dest,'timeline.json'),M.json(M.validatePlan(data)));
    for(const [i,r] of recipes.entries()){
      const name=timeline?String(i+1).padStart(2,'0')+'-'+r.evolution.stage+'-'+r.evolution.age:(i+1)+'-'+M.slug(r);
      await save(r,path.join(dest,name),engine,timeline?{visualRevision:i+1,parentRevision:i||null}:undefined);
    }
  }else await save(M.validateVisual(data),dest);
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports=save;
