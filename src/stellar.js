'use strict';
// Stellar recipes are independent of the planet and terraforming schemas.
(() => {
  const M=Meridian;
  const starPresets={
    solar:['Sun-like','G',{temperature:5800}],
    orange:['Orange dwarf','K',{temperature:4600,granules:45,spots:53,activity:61,corona:55,arcs:58,spin:2.1}],
    red:['Red dwarf','M',{temperature:3100,granules:58,contrast:78,spots:74,activity:81,arcs:87,loopHeight:71,spin:3.1,pulse:9}],
    yellowWhite:['Yellow-white','F',{temperature:6700,granules:29,contrast:43,spots:28,activity:50,corona:53,arcs:37,spin:3.2}],
    white:['White star','A',{temperature:8800,granules:20,contrast:32,spots:14,activity:37,corona:61,arcs:21,spin:4.7}],
    blueWhite:['Blue-white','B',{temperature:15300,granules:16,contrast:37,spots:8,activity:51,corona:68,reach:66,arcs:27,spin:5.5}],
    blue:['Blue star','O',{temperature:35000,granules:28,contrast:50,spots:5,activity:64,corona:82,reach:77,arcs:30,spin:4.5}],
    giant:['Red giant','',{temperature:3950,granules:84,contrast:76,spots:25,activity:55,corona:72,reach:62,arcs:45,loopHeight:57,spin:.8,flow:28,pulse:12,period:9}],
    supergiant:['Red supergiant','',{temperature:3450,granules:98,contrast:93,spots:17,activity:70,corona:85,reach:86,arcs:75,loopHeight:80,spin:.4,flow:20,pulse:21,period:13}],
    wolfRayet:['Wolf–Rayet','',{temperature:49000,granules:38,contrast:69,spots:0,activity:92,corona:100,reach:100,arcs:58,loopHeight:69,spin:5,flow:82,pulse:19,period:6}],
    dwarf:['White dwarf','',{temperature:12200,granules:9,contrast:18,spots:4,activity:26,corona:62,reach:48,arcs:9,loopHeight:23,spin:6.5}],
    pulsar:['Pulsar','',{customColour:true,tint:'#54d5ff',granules:18,contrast:49,spots:0,activity:73,corona:72,reach:85,arcs:18,spin:18,latitude:14,roll:-27,pulse:31,period:3.5,beams:96,obliquity:36}],
    magnetar:['Magnetar','',{customColour:true,tint:'#aa72ff',granules:52,contrast:84,spots:13,activity:100,corona:82,reach:70,arcs:100,loopHeight:95,spin:8,roll:23,pulse:26,period:5.5,beams:40,obliquity:19}],
    young:['Protostar','',{temperature:4200,granules:76,contrast:68,spots:39,activity:91,arcs:78,loopHeight:68,spin:4.1,latitude:17,roll:21,pulse:12,period:8,beams:59,obliquity:0,disc:87}],
    brown:['Brown dwarf','',{temperature:1700,granules:48,contrast:83,spots:0,activity:22,corona:21,reach:32,arcs:5,loopHeight:28,spin:7,shear:65,roll:-14}]
  };
  const starBase={
    format:'meridian.star',version:1,name:'Helion',textureId:'meridian-star-7d09fe21',preset:'solar',seed:64237,activitySeed:21681,
    temperature:5800,customColour:false,tint:'#ff962f',granules:39,contrast:62,spots:46,activity:67,
    corona:66,reach:57,arcs:70,loopHeight:60,flow:53,spin:1.9,shear:30,pulse:3,period:7,
    beams:0,obliquity:24,disc:0,longitude:14,latitude:8,roll:-9,exposure:100,
    companion:'none',companionSeed:75913,radiusRatio:.62,spacing:3.3,inclination:24,position:-14,phase:15,orbitSpeed:5
  };
  const starLimits={
    seed:[0,2147483647],activitySeed:[0,2147483647],companionSeed:[0,2147483647],
    temperature:[1200,50000],spin:[-30,30],period:[2,30],obliquity:[0,90],
    longitude:[0,360],latitude:[-90,90],roll:[-180,180],exposure:[25,180],
    radiusRatio:[.16,1.3],spacing:[2.5,6],inclination:[0,90],position:[-180,180],phase:[0,360],orbitSpeed:[-18,18]
  };
  const starMapNames=['photosphere','convection','starspots','activity','streamers'];
  const pairKeys=['companion','companionSeed','radiusRatio','spacing','inclination','position','phase','orbitSpeed'];
  const isStar=r=>r?.format==='meridian.star';
  const starLabel=p=>starPresets[p][0]+(starPresets[p][1]?' · '+starPresets[p][1]:'');
  const labelOf=r=>isStar(r)?starLabel(r.preset):M.presets[r.preset][0];
  const presets=Object.keys(starPresets);
  const knownPreset=p=>typeof p==='string'&&presets.includes(p);
  function starPreset(id,current){
    if(!knownPreset(id))throw Error('Choose a stellar preset.');
    const r={...starBase,...starPresets[id][2],preset:id};
    if(current){
      for(const k of ['name','textureId','seed','activitySeed','longitude',...pairKeys])r[k]=current[k];
      if(current.binding)r.binding={...current.binding};
    }
    if(!r.customColour)r.tint=starHex(r);
    return r;
  }
  // An art-directed temperature ramp for a readable disc even at chart sizes.
  // It deliberately exaggerates colour and does not model a spectrum.
  const ramp=[[1200,161,39,26],[2100,230,54,24],[3150,254,71,32],[4200,255,98,31],[5000,255,120,31],
    [5800,255,153,42],[6700,255,201,112],[7900,255,230,196],[9400,213,228,255],
    [12500,159,202,255],[20000,104,171,255],[34000,61,134,255],[50000,91,107,255]];
  function starRGB(r){
    if(r.customColour)return r.tint.slice(1).match(/../g).map(v=>parseInt(v,16));
    const i=Math.max(1,ramp.findIndex(stop=>stop[0]>=r.temperature)),a=ramp[i-1],b=ramp[i];
    return [1,2,3].map(k=>M.byte(M.mix(a[k],b[k],M.clamp((r.temperature-a[0])/(b[0]-a[0])))));
  }
  function starHex(r){return '#'+starRGB(r).map(n=>n.toString(16).padStart(2,'0')).join('');}
  function validateStar(input){
    if(!isStar(input)||input.version!==1||!knownPreset(input.preset))throw Error('Choose a Meridian version 1 star recipe.');
    M.attributes(input,[...Object.keys(starBase),'binding']);
    const r=starPreset(input.preset);
    for(const k of Object.keys(r)){
      const v=input[k],[lo,hi]=starLimits[k]||[0,100];
      if(!Object.hasOwn(input,k)||typeof v!==typeof r[k]||
         (typeof v==='number'&&(!Number.isFinite(v)||v<lo||v>hi)))throw Error('Invalid stellar setting: '+k);
      r[k]=v;
    }
    if(!r.name.trim()||r.name.length>60||!/^[a-zA-Z0-9_-]{1,64}$/.test(r.textureId)||!/^#[a-fA-F0-9]{6}$/.test(r.tint)||
       ![r.seed,r.activitySeed,r.companionSeed,r.temperature].every(Number.isInteger)||
       (r.companion!=='none'&&!knownPreset(r.companion)))throw Error('Invalid star name, ID, colour, seed, temperature or companion.');
    if(input.binding!==undefined)r.binding=M.validateBinding(input.binding);
    if(!r.customColour)r.tint=starHex(r);
    return r;
  }
  const validateVisual=r=>isStar(r)?validateStar(r):M.validate(r);
  const starDefaults=starPreset('solar');
  function starSamples(){
    const examples=[
      ['solar','Helion'],['orange','Vesper'],['red','Cinder'],['brown','Umber'],
      ['yellowWhite','Aurel'],['white','Alcyra'],['blueWhite','Ilyon'],['blue','Rhovan'],
      ['giant','Garnet'],['supergiant','Pyra'],['wolfRayet','Nereid'],['young','Nascence'],
      ['dwarf','Lumen'],['pulsar','Beacon'],['magnetar','Violet'],['orange','Caldera']
    ];
    const rand=M.random(739225),roll=()=>Math.floor(rand()*2147483648);
    return examples.map(([preset,name],i)=>{
      if(i===0)return {...starDefaults};
      const pair=i===examples.length-1?{companion:'blueWhite',radiusRatio:.70,spacing:2.86,position:23,
        inclination:83,phase:22,orbitSpeed:9,companionSeed:79032}:{};
      return validateStar({...starPreset(preset),name,seed:roll(),activitySeed:roll(),
        textureId:'meridian-star-example-'+name.toLowerCase(),...pair});
    });
  }
  function companionOf(r){
    if(r.companion==='none')return null;
    const sub=starPreset(r.companion);
    const rand=M.random(r.companionSeed^0x691123a1);
    return {...sub,name:r.name.slice(0,58)+' B',textureId:r.textureId.slice(0,62)+'-b',seed:r.companionSeed,
      activitySeed:Math.floor(rand()*2147483648),exposure:r.exposure};
  }
  // View, motion and orbital adjustments use the existing GPU textures.
  const starKey=r=>['star',r.preset,r.seed,r.activitySeed,r.granules,r.contrast,r.spots,r.activity,starHex(r),
    r.companion,r.companion==='none'?0:r.companionSeed].join();
  function starVariants(source,{count=8,seed=1,spread=25,locks=[]}={}){
    const base=validateStar(source);
    if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(seed)||seed<0||seed>2147483647||
       !Number.isFinite(spread)||spread<0||spread>100)throw Error('Check the batch size, seed and variation.');
    const rand=M.random(seed),roll=()=>Math.floor(rand()*2147483648),family=[...base.textureId+'-'+base.preset]
      .reduce((a,c)=>Math.imul(a^c.charCodeAt(0),16777619)>>>0,2166136261).toString(36);
    return Array.from({length:count},(_,i)=>{
      const suffix=String(i+1).padStart(2,'0');
      const r={...base,name:base.name.slice(0,55)+' '+suffix,textureId:'meridian-star-'+family+'-'+seed.toString(36)+'-'+roll().toString(36)+'-'+suffix};
      delete r.binding;
      function vary(group,key,by,precision=0){
        const delta=(rand()+rand()-1)*by*spread/100,[lo,hi]=starLimits[key]||[0,100];
        if(!locks.includes(group)&&r[key]!==0)r[key]=+Math.max(lo,Math.min(hi,r[key]+delta)).toFixed(precision);
      }
      function reroll(group,key){const value=roll();if(!locks.includes(group))r[key]=value;}
      reroll('plasma','seed');vary('plasma','granules',41);vary('plasma','contrast',42);
      if(!r.customColour)vary('colour','temperature',r.temperature*.22);
      else{
        const tint=starRGB(r).map(c=>M.byte(c+(rand()+rand()-1)*spread*.72).toString(16).padStart(2,'0')).join('');
        if(!locks.includes('colour'))r.tint='#'+tint;
      }
      reroll('magnetic','activitySeed');vary('magnetic','spots',57);vary('magnetic','activity',42);
      for(const k of ['arcs','loopHeight','reach','corona','beams','disc'])vary('outer',k,50);
      vary('timing','spin',4,1);vary('timing','flow',44);vary('timing','shear',48);vary('timing','pulse',26);
      if(r.companion!=='none'){
        reroll('pair','companionSeed');vary('pair','radiusRatio',.47,2);vary('pair','inclination',61);vary('pair','spacing',1.8,1);
        vary('pair','phase',180);vary('pair','orbitSpeed',8,1);
      }
      return validateStar(r);
    });
  }
  const chartTypes={gold:'solar',orange:'orange',red:'red',white:'white',blue:'blue'};
  // Charts may omit individual companion colours. Match
  // recognisable catalogue names before falling back to an editable choice.
  // See STARS.md for how the colour suggestions work.
  const companionTypes=new Map([
    ['toliman','orange'],['alpha centauri b','orange'],['proxima centauri','red'],['alpha centauri c','red'],
    ['sirius b','dwarf'],['procyon b','dwarf'],['61 cygni b','orange'],['epsilon indi b','brown']
  ]);
  const knownCompanion=name=>companionTypes.get(String(name).toLowerCase().replace(/\s*\([^()]*\)\s*$/,'').trim());
  async function chartStars(s,campaignId){
    if(s.kind==='rogue')return [];
    M.validId(campaignId);M.validId(s.id);
    const gameSeed=s.seed,seed=M.visualSeed(gameSeed);
    if(s.companions!=null&&(!Array.isArray(s.companions)||s.companions.length>99))throw Error('Invalid companion list.');
    const names=[s.primary||s.name||s.id,...(s.companions||[])];
    return Promise.all(names.map(async(name,i)=>{
      const bodyId=i?'companion-'+i:'primary';
      const digest=await M.sha256(M.json([campaignId,s.id,'star',bodyId]));
      const rand=M.random(parseInt(digest.slice(0,8),16)^seed);
      const preset=i?knownCompanion(name)||['red','orange','solar','red'][Math.floor(rand()*4)]:
        Object.hasOwn(chartTypes,s.kind)?chartTypes[s.kind]:'solar';
      return validateStar({...starPreset(preset),name:String(name||s.name+' '+(i+1)).slice(0,60),
        textureId:'meridian-star-'+digest.slice(0,24),seed:i?Math.floor(rand()*2147483648):seed,
        activitySeed:Math.floor(rand()*2147483648),binding:{systemId:s.id,bodyId,campaignId,gameSeed}});
    }));
  }
  Object.assign(M,{starPresets,starDefaults,starLimits,starPreset,starLabel,starRGB,starHex,starMapNames,starKey,isStar,
    validateStar,validateVisual,labelOf,companionOf,starVariants,chartStars,chartTypes,knownCompanion,starSamples});
})();
