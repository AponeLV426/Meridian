'use strict';
(() => {
  const M=Meridian;
  const starVersion='1.0.0';
  async function starFiles(recipe,maps){
    const r=M.validateStar(recipe);
    if(!maps?.stellar||maps.width!==2048)throw Error('Stellar export needs full-resolution star maps.');
    const w=maps.width,h=w/2,out={'recipe.json':M.json(r)};
    for(const key of M.starMapNames)out['Textures/'+key+'.png']=await M.png(w,h,maps[key],key==='photosphere'?3:1);
    out['Packed/StarData.png']=await M.png(w,h,M.starPacked(maps),4);
    const companion=M.companionOf(r);
    const orbit=companion?{companion:'Companion/manifest.json',radiusRatio:r.radiusRatio,separationInPrimaryRadii:r.spacing,
      inclinationDegrees:r.inclination,positionAngleDegrees:r.position,phaseDegrees:r.phase,degreesPerSecond:r.orbitSpeed}:null;
    out['Effects/star.json']=M.json({format:'meridian.stellar-effects',version:1,
      units:'Time in preview seconds. Angles in degrees except region phase in radians. Lengths in stellar radii.',
      spin:r.spin,shear:r.shear,flow:r.flow,corona:r.corona,reach:r.reach,arcs:r.arcs,loopHeight:r.loopHeight,
      pulse:r.pulse,period:r.period,beams:r.beams,obliquity:r.obliquity,disc:r.disc,colour:M.starHex(r),
      regions:maps.regions,orbit});
    if(companion){
      const other=await starFiles(companion,maps.companion);
      for(const [key,data] of Object.entries(other))out['Companion/'+key]=data;
    }
    const checksums=Object.fromEntries(await Promise.all(Object.entries(out).map(async([path,bytes])=>[path,await M.sha256(bytes)])));
    out['manifest.json']=M.json({format:'meridian.star-visual',version:1,generatorVersion:starVersion,
      recipeVersion:r.version,textureId:r.textureId,name:r.name,preset:r.preset,seed:r.seed,activitySeed:r.activitySeed,
      chartSlot:r.binding??null,recipe:'recipe.json',width:w,height:h,
      orientation:'north up, +Z at u=0, +X at u=0.25',mapping:'equirectangular, repeat U, clamp V',
      textures:{emissive:'Textures/photosphere.png',data:'Packed/StarData.png'},
      dataRGBA:M.starMapNames.slice(1),colour:'emissive sRGB, data linear, straight alpha',
      effects:'Effects/star.json',orbit,checksumsSHA256:checksums,
      note:'Use the photosphere in an emissive material. Effects and orbital motion are described separately.'});
    return out;
  }
  const visualFiles=(r,maps,revision)=>M.isStar(r)?starFiles(r,maps):M.files(r,maps,revision);
  Object.assign(M,{starFiles,starVersion,visualFiles});
})();
