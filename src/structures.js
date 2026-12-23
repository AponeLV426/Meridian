'use strict';
(() => {
  const M=Meridian;
  // Positions and sizes are in planet radii. Motion uses seconds and radians.
  function geometry(r,maps){
    const rand=M.random(r.seed^138097),fade=M.influence(r),items=[];
    if(r.preset==='shattered'){
      for(let i=0;i<Math.round(r.debris*3.2*fade);i++){
        const radius=1.09+.49*rand(),angle=rand()*M.tau;
        const size=(.006+rand()**5*.032+(i<10?.039:0))*Math.sqrt(fade);
        items.push({radius,angle,rate:.116/Math.pow(radius,1.5),incline:.18+rand()*.36,
          roll:-.41+(rand()-.5)*.51,size,tumble:(rand()-.5)*1.8,seed:Math.floor(rand()*1e8)});
      }
      return {type:'orbital-fragments',items};
    }
    if(r.preset==='crystal'){
      const w=maps.width;
      const limit=Math.round(r.extent*1.72*fade);
      for(let i=0;i<1800&&items.length<limit;i++){
        const u=rand(),v=Math.acos(2*rand()-1)/Math.PI;
        const idx=Math.floor(v*w/2)*w+Math.floor(u*w);
        if(maps.land[idx]!==255||maps.reflect[idx]<75)continue;
        const a=u*M.tau,b=v*Math.PI;
        items.push({normal:[Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b)],
          size:(.05+.144*rand()**2)*Math.sqrt(fade),seed:Math.floor(rand()*1e8)});
      }
      return {type:'crystal-clusters',items};
    }
    return null;
  }
  Object.assign(M,{geometry});
})();
