'use strict';
(() => {
  const M=Meridian;
  function variants(source,{count=8,seed=1,spread=25,locks=[]}={}) {
    const base=M.validate(source);
    if(!Number.isInteger(count)||count<1||count>100 || !Number.isInteger(seed) || seed<0 || seed>2147483647 ||
       !Number.isFinite(spread)||spread<0||spread>100)throw Error('Check the batch size, seed and variation.');
    const rand=M.random(seed), locked=k=>locks.includes(k);
    const roll=()=>Math.floor(rand()*2147483648);
    return Array.from({length:count},(_,i)=>{
      const r={...base}, suffix=String(i+1).padStart(2,'0');
      delete r.binding;
      r.name=base.name.slice(0,55)+' '+suffix;
      const family=[...base.textureId+'-'+base.preset].reduce((h,ch)=>Math.imul(h^ch.charCodeAt(0),16777619)>>>0,2166136261);
      r.textureId='meridian-'+family.toString(36)+'-'+seed.toString(36)+'-'+roll().toString(36)+'-'+suffix;
      const vary=(key,amount,allowZero=false)=>{
        const delta=(rand()+rand()-1)*amount*spread*.01;
        if(!r[key]&&!allowZero)return;
        const [lo,hi]=M.limits[key]||[0,100];
        r[key]=Math.max(lo,Math.min(hi,Math.round(r[key]+delta)));
      };
      // Each group consumes a fixed number of draws, also when locked.
      // Locking weather must never reshuffle the continents in the gallery.
      function group(name,fn){
        const copy={...r};fn();if(locked(name))Object.assign(r,copy);
      }
      group('terrain',()=>{
        r.seed=roll();vary('scale',42);vary('water',M.kind(r)==='ocean'?9:32);
        vary('relief',40);vary('craters',36);vary('crust',25);vary('volcanism',25);
        vary('bands',11);vary('storms',50);
      });
      group('climate',()=>{vary('warmth',49);vary('moisture',44);vary('ice',22);});
      group('weather',()=>{r.weatherSeed=roll();vary('clouds',47);vary('haze',27);vary('shear',43);});
      group('cities',()=>{r.citySeed=roll();vary('settlement',52);});
      group('rings',()=>{r.ringSeed=roll();vary('tilt',64,true);vary('roll',74,true);vary('opacity',39);});
      if(M.exotic(r))group('features',()=>{
        for(const k of ['extent','power','debris','starlight'])if(k in r)vary(k,k==='starlight'?10:46);
      });
      return M.validate(r);
    });
  }
  Object.assign(M,{variants});
})();
