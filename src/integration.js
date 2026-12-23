'use strict';
// Visual requests describe appearance. The host manages orbits and simulation state.
(() => {
  const M=Meridian;
  function visualSeed(seed){
    if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error('gameSeed must be a signed 32-bit integer.');
    if(seed>=0)return seed;
    let v=seed>>>0;
    v=Math.imul(v^(v>>>16),0x7feb352d);v=Math.imul(v^(v>>>15),0x846ca68b);
    return (v^(v>>>16))&2147483647;
  }
  function attributes(o,keys){
    if(!o||Array.isArray(o)||typeof o!=='object')throw Error('Expected a JSON record.');
    for(const k of Object.keys(o))if(!keys.includes(k))throw Error('Unsupported request field: '+k);
  }
  function validId(id){
    if(typeof id!=='string'||!/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(id)||Object.hasOwn(Object.prototype,id))
      throw Error('Use a stable alphanumeric ID, with optional hyphens, underscores or dots.');
    return id;
  }
  function validateBinding(input){
    attributes(input,['bodyId','systemId','gameSeed','campaignId']);
    visualSeed(input.gameSeed);
    return {bodyId:validId(input.bodyId),systemId:validId(input.systemId),gameSeed:input.gameSeed,campaignId:validId(input.campaignId)};
  }
  function editable(r){
    const hidden=['version','name','textureId','preset','seed','evolution','binding'];
    if(M.gas(r))hidden.push('scale','relief','water','liquid','warmth','moisture','ice','crust','craters',
      'volcanism','clouds','weatherSeed','cloudSpeed','settlement','cities','citySeed');
    else hidden.push('wind','bands','shear','storms','gasPalette');
    if(M.moon(r))hidden.push('settlement','cities','citySeed');
    return Object.keys(r).filter(k=>!hidden.includes(k));
  }
  function catalogue(){
    const presets=Object.entries(M.presets).map(([id,[label,fallbackKind]])=>{
      const r=M.preset(id),parameters={};
      for(const k of editable(r)){
        const v=r[k];parameters[k]={default:v,type:typeof v};
        if(typeof v==='number'){
          const [min,max]=M.limits[k]||[0,100];Object.assign(parameters[k],{min,max});
          if(['bands','citySeed','weatherSeed','ringSeed'].includes(k))parameters[k].type='integer';
        }else if(M.options[k])parameters[k].enum=M.options[k];
        else if(typeof v==='string')parameters[k].pattern='^#[0-9a-fA-F]{6}$';
      }
      return {id,label,fallbackKind,moon:M.moon(r),parameters,featureNames:M.traits[id]?.slice(1)??null};
    });
    return {format:'meridian.planet-presets',version:1,recipeVersion:1,generatorVersion:M.generatorVersion,
      gameSeed:{type:'integer',min:-2147483648,max:2147483647},terrainSeed:{type:'integer',min:0,max:2147483647},
      constraints:['outer >= inner + 0.05','Terrain seed and body ID stay independent.'],presets};
  }
  function applySettings(r,settings={},preserve=false){
    attributes(settings,editable(r));
    if(preserve)for(const k of M.fixedKeys.slice(3))if(k in settings&&settings[k]!==r[k])throw Error('Geography is locked: '+k);
    return M.validate({...r,...settings});
  }
  async function systemRecipes(job){
    if(!Array.isArray(job.bodies)||job.bodies.length<1||job.bodies.length>100)throw Error('Provide 1 to 100 spherical bodies.');
    const ids=new Set(),textures=new Set();
    return Promise.all(job.bodies.map(async body=>{
      attributes(body,['bodyId','name','preset','gameSeed','settings','recipe']);
      const id=validId(body.bodyId),seed=visualSeed(body.gameSeed);
      if(ids.has(id))throw Error('Duplicate body ID: '+id);
      ids.add(id);
      let r;
      if(body.recipe){
        r=M.validate(body.recipe);
        if(r.binding&&(r.binding.bodyId!==id||r.binding.gameSeed!==body.gameSeed||r.binding.systemId!==job.systemId||
           r.binding.campaignId!==job.campaignId))throw Error('The saved chart link belongs to a different body.');
        if(body.preset&&body.preset!==r.preset)throw Error('Preset and supplied recipe disagree.');
      }else{
        if(!M.options.preset.includes(body.preset))throw Error('Select a supported planet preset.');
        const digest=await M.sha256(M.encode([job.campaignId||'local',id].join('|')));
        const rand=M.random(parseInt(digest.slice(0,8),16)^seed);
        r=M.preset(body.preset);
        Object.assign(r,{textureId:'meridian-'+digest.slice(0,24),seed,weatherSeed:Math.floor(rand()*2147483648),
          citySeed:Math.floor(rand()*2147483648),ringSeed:Math.floor(rand()*2147483648),name:body.name||id.slice(0,60)});
      }
      if(body.name!==undefined)r.name=body.name;
      if(textures.has(r.textureId))throw Error('Each body needs an independent texture ID.');
      textures.add(r.textureId);
      const recipe=applySettings(r,body.settings);
      recipe.binding=validateBinding({bodyId:id,gameSeed:body.gameSeed,systemId:job.systemId,campaignId:job.campaignId||'local'});
      return {bodyId:id,gameSeed:body.gameSeed,recipe};
    }));
  }
  function changeVisual(old,job){
    if(job.preserveGeography!==undefined&&typeof job.preserveGeography!=='boolean')throw Error('Invalid geography lock.');
    const preserve=job.preserveGeography!==false;
    if(job.preset!==undefined&&!M.options.preset.includes(job.preset))throw Error('Unknown appearance preset.');
    let r=M.validate(old);
    if(job.recipe){
      r=M.validate(job.recipe);
      if(r.binding&&old.binding&&JSON.stringify(r.binding)!==JSON.stringify(old.binding))throw Error('The saved chart link belongs to a different body.');
      if(old.binding)r.binding={...old.binding};
      if(job.preset&&job.preset!==r.preset)throw Error('Preset and supplied recipe disagree.');
      if(preserve&&['seed','scale','relief','craters'].some(k=>r[k]!==old[k]))throw Error('The imported recipe changes locked terrain.');
      r.textureId=old.textureId;
    }else if(job.preset&&job.preset!==old.preset){
      r=preserve?M.transplant(old,job.preset):M.preset(job.preset,old);
    }
    if(!preserve&&job.terrainSeed!==undefined)r.seed=job.terrainSeed;
    if(preserve&&job.terrainSeed!==undefined&&job.terrainSeed!==old.seed)throw Error('Terrain seed is locked.');
    if(preserve&&(M.gas(old)!==M.gas(r)||M.moon(old)!==M.moon(r)))
      throw Error('Locked geography cannot cross a gas, moon or solid-planet boundary.');
    return applySettings(r,job.settings,preserve);
  }
  async function systemJob(recipes){
    const [first]=recipes;
    if(!first?.binding||!recipes.every(r=>r.binding?.systemId===first.binding.systemId&&r.binding.campaignId===first.binding.campaignId))return null;
    const {campaignId,systemId}=first.binding;
    const bodies=recipes.map(r=>({bodyId:r.binding.bodyId,gameSeed:r.binding.gameSeed,name:r.name,recipe:M.validate(r)}));
    const requestId='editor-'+(await M.sha256(M.json(bodies))).slice(0,20);
    return {command:'generate_system_visuals',requestId,systemId,campaignId,bodies};
  }
  Object.assign(M,{catalogue,systemRecipes,changeVisual,attributes,validId,visualSeed,validateBinding,systemJob});
})();
