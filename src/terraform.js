'use strict';
(() => {
  const M=Meridian,{smooth,mix,clamp}=M;
  const milestones=[
    [0,'Origin','origin'],[.2,'Atmosphere','atmosphere'],[.4,'Oceans','oceans'],
    [.6,'Biosphere','biosphere'],[.8,'Colonies','colonies'],[1,'Established','established']
  ];
  const targetKeys=['water','warmth','moisture','haze','clouds','settlement'];
  const natural={water:64,warmth:51,moisture:59,haze:58,clouds:44,settlement:80};
  const fixedKeys=['seed','weatherSeed','citySeed','scale','relief','craters'];
  function transplant(base,type){
    const r=M.preset(type,base);
    for(const k of fixedKeys)r[k]=base[k];
    r.latitude=base.latitude;
    return r;
  }
  function newPlan(recipe) {
    const base=M.validate(recipe);
    const start=M.gas(base)||base.preset==='temperate'?'rock':'current';
    const target={...natural};
    if(base.preset==='temperate')for(const k of targetKeys)target[k]=base[k];
    return {format:'meridian.terraform',version:1,base,start,years:500,at:.6,target};
  }
  function validatePlan(p){
    if(!p||p.version!==1||p.format!=='meridian.terraform'||!['current','rock','ice','arid','toxic'].includes(p.start)
      ||!Number.isInteger(p.years)||p.years<100||p.years>5000||!Number.isFinite(p.at)||p.at<0||p.at>1)
      throw Error('Invalid terraforming project or time range.');
    const plan=newPlan(p.base);
    if(M.gas(plan.base)&&p.start==='current')throw Error('Choose a solid starting surface for a gas giant seed.');
    for(const k of targetKeys){
      const v=p.target?.[k];
      if(!Number.isFinite(v)||v<0||v>100)throw Error('Invalid terraforming target: '+k);
      plan.target[k]=v;
    }
    return Object.assign(plan,{start:p.start,years:p.years,at:p.at});
  }
  function validateEpoch(e){
    if(!e||!M.options.preset.includes(e.origin)||!Number.isInteger(e.age)||!Number.isInteger(e.years)||
       e.years<100||e.years>5000||e.age<0||e.age>e.years||!milestones.some(m=>m[2]===e.stage)||
       ![e.habitat,e.growth].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||
       !Number.isFinite(e.capacity)||e.capacity<0||e.capacity>100)throw Error('Invalid terraforming stage.');
    return {origin:e.origin,age:e.age,years:e.years,stage:e.stage,habitat:e.habitat,growth:e.growth,capacity:e.capacity};
  }
  function epoch(plan,at=plan.at){
    const p=validatePlan(plan);
    if(!Number.isFinite(at)||at<0||at>1)throw Error('Progress must be between zero and one.');
    const age=Math.round(p.years*at),t=age/p.years;
    const source=p.start==='current'?{...p.base}:transplant(p.base,p.start);
    delete source.evolution;
    const target=p.target;
    const habitat=smooth(.255,.665,t),established=habitat>=1;
    const r=established?transplant(source,'temperate'):{...source};
    function ease(k,lo,hi,to=target[k]){
      return Math.round(mix(source[k],to,smooth(lo,hi,t))*100)/100;
    }
    r.water=ease('water',.155,.55);
    r.clouds=ease('clouds',.065,.51);
    r.haze=ease('haze',0,.345);
    r.warmth=ease('warmth',.032,.53);
    r.moisture=ease('moisture',.128,.655);
    r.volcanism=ease('volcanism',.02,.52,0);
    r.ice=ease('ice',.20,.69,Math.round(clamp((86-target.warmth)/100)*40));
    r.crust=ease('crust',.12,.56,0);
    r.liquid=established?'water':source.liquid;
    r.cities=ease('cities',.55,1,.95);
    r.tint='#'+[1,3,5].map(i=>Math.round(mix(parseInt(source.tint.slice(i,i+2),16),parseInt('4295ed'.slice(i-1,i+1),16),
      smooth(.03,.46,t))).toString(16).padStart(2,'0')).join('');
    const growth=smooth(.62,1,t);
    r.settlement=ease('settlement',.62,1);
    const stage=milestones.filter(m=>Math.round(m[0]*p.years)<=age).at(-1)[2];
    r.evolution={age,years:p.years,stage,origin:source.preset,habitat,growth,capacity:source.settlement?0:target.settlement};
    return M.validate(r);
  }
  const stages=p=>milestones.map(([t])=>epoch(p,t));
  function colonise(r,w,t,g){
    const e=r.evolution;
    if(!e?.capacity||!e.growth||!r.settlement||e.growth===1)return M.settlements(r,w,t,g);
    // Reveal a permanent set of sites by priority, keeping early settlements
    // in place as smaller towns and roads come online.
    const plan=M.settlements({...r,settlement:e.capacity},w,t,g);
    const ratio=clamp(r.settlement/e.capacity);
    for(let i=0;i<plan.length;i++){
      const v=plan[i]/255;
      const threshold=.97*(1-Math.sqrt(ratio));
      plan[i]=M.byte(255*v*smooth(threshold,threshold+.22*(1-ratio)+.0001,v)*Math.min(1,ratio*8));
    }
    return plan;
  }
  function evolveSurface(r,w,t,g,impact){
    const original=M.surface(r,w,t,g,impact),a=r.evolution?.habitat??0;
    if(a<=0||a>=1)return original;
    const life=M.surface({...r,preset:'temperate',liquid:'water',crust:0},w,t,g,impact);
    // Moist lowlands recover before high desert. This is evaluated in map
    // space so the new biomes and glint masks rotate together.
    for(let i=0;i<g.land.length;i++){
      const k=clamp(a+a*(1-a)*(.78*t.rain[i]-.8*g.elevation[i]+.23*t.detail[i]));
      for(let j=i*3;j<i*3+3;j++)original.day[j]=M.byte(mix(original.day[j],life.day[j],k));
      original.heat[i]=M.byte(mix(original.heat[i],life.heat[i],a));
    }
    return original;
  }
  Object.assign(M,{milestones,targetKeys,fixedKeys,newPlan,transplant,validatePlan,validateEpoch,epoch,stages,colonise,evolveSurface});
})();
