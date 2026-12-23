'use strict';
(() => {
  const M=Meridian;
  // Each cache retains only the current world's fields. Independent seeds give
  // cheap re-rolls and keep unrelated maps byte-identical.
  function engine(){
    let cache={},stellar;
    function memo(name,key,compute){
      if(cache[name]?.key!==key)cache[name]={key,value:compute()};
      return cache[name].value;
    }
    function generate(recipe,w=2048,progress=()=>{}) {
      if(M.isStar(recipe)){
        cache={};stellar??=M.stellarEngine();
        return stellar.generate(recipe,w,progress);
      }
      stellar=null;
      const r=M.validate(recipe);
      if(![256,512,1024,2048].includes(w))throw Error('Unsupported map width');
      if(M.gas(r)){
        progress('Shaping jets');
        const layers=memo('giant',[w,r.seed,r.bands,r.gasPalette,r.storms].join(),()=>M.giant(r,w));
        return {width:w,...layers};
      }
      const key=[w,r.seed,r.scale].join(), impacts=[w,r.seed,r.craters,r.preset,r.evolution?.origin].join();
      const ground=[key,r.relief,r.crust,r.water,impacts].join();
      const climate=[ground,M.kind(r),r.preset,r.liquid,r.warmth,r.moisture,r.ice,r.volcanism,r.evolution?.habitat].join();
      const population=[ground,r.citySeed,r.settlement,M.moon(r),r.evolution?.capacity,r.evolution?.growth].join();
      const sky=[w,r.weatherSeed].join();
      progress('Raising terrain');
      const t=memo('terrain',key,()=>M.terrain(r,w));
      const impact=memo('impacts',impacts,()=>r.craters?M.impacts(r,w):null);
      progress('Tracing coastlines');
      const g=memo('geology',ground,()=>M.geology(r,w,t,impact));
      const colour=memo('surface',climate,()=>M.evolveSurface(r,w,t,g,impact));
      progress('Placing settlements');
      const cities=memo('cities',population,()=>M.colonise(r,w,t,g));
      const extra=M.exotic(r)?memo('extra',[climate,population,r.extent,r.power,r.accent].join(),
        ()=>M.specialSurface(r,w,t,g,colour,cities)):null;
      progress('Building weather');
      const clouds=memo('clouds',[sky,r.clouds].join(),()=>M.coverage(r,w,
        r.clouds?memo('weather',sky,()=>M.weather(r,w)):null));
      return {width:w,...colour,height:g.height,land:g.land,cities,clouds,...extra};
    }
    return {generate,clear:()=>{cache={};stellar=null;}};
  }
  function packed(maps) {
    const {height,land,cities,clouds}=maps, data=new Uint8Array(height.length*4);
    for(let i=0;i<height.length;i++){
      data[i*4]=height[i];data[i*4+1]=land[i];data[i*4+2]=cities[i];data[i*4+3]=clouds[i];
    }
    return data;
  }
  Object.assign(M,{engine,packed,mapNames:['day','height','land','cities','clouds']});
})();
