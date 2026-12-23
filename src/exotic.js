'use strict';
(() => {
  const M=Meridian,{sphere,random,byte,clamp,smooth,mix,tau}=M;
  const traits={
    ecumenopolis:['Urban fabric','District coverage','Transit lights'],
    shattered:['Crust breakup','Rift width','Magma glow'],
    toxic:['Chemistry','Corrosion','Chemical glow'],
    crystal:['Mineral growth','Crystal fields','Reflectivity'],
    luminous:['Living light','Bloom coverage','Bioluminescence'],
    artificial:['Machine shell','Panel complexity','Reactor power'],
    ruins:['Remnants','Decay','Residual power'],
    rogue:['Geothermal activity','Vent coverage','Internal heat']
  };
  const fract=x=>x-Math.floor(x);
  const line=(x,w)=>1-smooth(w*.32,w,Math.abs(x));
  const grid=(x,w)=>line(fract(x+.5)-.5,w);
  // A 3D Voronoi neighbourhood gives every pixel the same cells on both
  // sides of longitude zero. Closest point, boundary, cell ID and local
  // coordinates are reused for road junctions, plates and mineral faces.
  function cells(seed,freq,jitter){
    const rand=random(seed),n=Math.ceil(freq*1.6)+4,side=n*2,plane=side*side;
    const table=new Float32Array(plane*side*4);
    for(let i=0;i<table.length;i+=4){
      table[i]=.5+(rand()-.5)*jitter;table[i+1]=.5+(rand()-.5)*jitter;
      table[i+2]=.5+(rand()-.5)*jitter;table[i+3]=rand();
    }
    const result={};
    return function(x,y,z){
      const X=x*freq+n,Y=y*freq+n,Z=z*freq+n;
      const ix=Math.floor(X),iy=Math.floor(Y),iz=Math.floor(Z);
      let min=100,next=100;
      for(let k=iz-1;k<=iz+1;k++)for(let j=iy-1;j<=iy+1;j++){
        let id=((k*side+j)*side+ix-1)*4;
        for(let l=ix-1;l<=ix+1;l++,id+=4){
          const dx=X-l-table[id],dy=Y-j-table[id+1],dz=Z-k-table[id+2];
          const d=dx*dx+dy*dy+dz*dz;
          if(d<min){
            next=min;min=d;result.x=dx;result.y=dy;result.z=dz;result.id=table[id+3];
          }else if(d<next)next=d;
        }
      }
      result.radius=Math.sqrt(min);result.edge=Math.sqrt(next)-result.radius;
      return result;
    };
  }
  function specialSurface(r,w,t,g,base,cities){
    const name=r.preset, city=name==='ecumenopolis',ruin=name==='ruins', machine=name==='artificial',
      stone=name==='crystal',broken=name==='shattered',rogue=name==='rogue',toxic=name==='toxic';
    const day=base.day.slice(),height=g.height.slice(),light=cities.slice(),count=height.length;
    const emission=new Uint8Array(count),reflect=new Uint8Array(count);
    const span=r.extent/100,power=r.power/100,fade=M.influence(r);
    const freq=city?5.3:ruin?4.6:machine?3.7:stone?9.8:rogue?3.35:2.08;
    const sample=cells((city||ruin?r.citySeed:r.seed)^1711,freq,machine?.34:.88);
    const accent=r.accent.slice(1).match(/../g).map(x=>parseInt(x,16));
    const {base:rock,grain,detail,rain,stress,folds}=t;
    const seedPhase=random(r.seed^164)()*tau;
    sphere(w,(i,x,y,z)=>{
      const shore=g.shore[i],land=g.land[i]/255,n=grain[i],f=detail[i],m=rain[i],b=rock[i],h=g.elevation[i];
      let R=day[3*i],G=day[3*i+1],B=day[3*i+2],zRelief=h,shine=0,emit=0;
      const dye=(red,green,blue,a)=>{a=clamp(a);R=mix(R,red,a);G=mix(G,green,a);B=mix(B,blue,a);};
      if(city||ruin){
        const c=sample(x,y,z),d=c.radius,e=c.edge;
        const lon=c.x*z-c.z*x,lat=c.y-y*(x*c.x+y*c.y+z*c.z);
        const dir=c.id*tau,cs=Math.cos(dir),sn=Math.sin(dir);
        const a=lon*cs+lat*sn,q=lat*cs-lon*sn;
        const hub=Math.hypot(a,q),angle=Math.atan2(q,a);
        const sectors=grid(angle*12/tau,.055)*smooth(.065,.14,hub);
        const ringRoad=grid(hub*5.6,.049),artery=line(e,.033);
        const lanes=grid(a*14,.082)+grid(q*14,.084);
        const road=clamp(Math.max(ringRoad,sectors,artery));
        const core=line(hub,.098),centre=grid(hub*13,.16)*line(hub,.21);
        const coverage=city?smooth(.09,.27,span*1.33-.58*c.id-.26*b-.19*d):
          smooth(.04,.40,.65-.46*c.id-.35*m-.25*Math.abs(f)-.36*h);
        const intact=ruin?smooth(-.52,.41,1.05-span*1.46+.33*f+.31*m+.3*n):1;
        const district=fract(Math.sin(Math.floor(a*26)*33.41+Math.floor(q*26)*17.59+c.id*99)*4365);
        const blocks=(.32+.54*district+.22*n)*smooth(.008,.04,e);
        let built=clamp(coverage+.77*road+core);
        if(ruin)built*=clamp(.65+.28*f+.17*n+.2*intact);
        const rust=ruin?1:.27*c.id;
        const tone=53+56*blocks+19*c.id+9*f+20*n+14*lanes-46*road+65*core;
        dye(tone+28*rust,tone+6*rust,tone+9-22*rust,built*land);
        dye(198,166,109,(road*.73+centre*.9)*land*built);
        if(ruin){
          const remnant=clamp(.84+.29*m+.18*n-.24*span+.3*intact);
          const wall=clamp(line(e,.07)+grid(hub*3.1,.063)+sectors*.55);
          dye(133+40*f,112+17*n,76+18*f,(1-intact)*.43*built);
          dye(44+18*f,40+11*n,38+14*n,land*wall*remnant);
          dye(195+19*n,169+14*f,122+15*n,land*clamp(grid(hub*3.1-.08,.032)+line(e-.063,.016))*remnant);
        }
        const lamp=clamp(road*.82+core+centre*.86+(.22+.16*n)*lanes+.41*smooth(.56,.93,blocks));
        const cityMask=clamp(built*lamp*(.46+.64*c.id+.22*n)+cities[i]/460);
        const energy=ruin?intact*power*1.35:1;
        light[i]=land===1?byte(255*cityMask*energy*r.settlement/100):0;
        emit=built*land*(core*.86+road*.72+centre*.55+.15*lanes)*(ruin?intact*intact:(.53+.47*c.id))*r.settlement/100;
        zRelief=mix(h,.115+.38*blocks+.32*core-.1*road,built);
        shine=.35*built*(1-road);
      }else if(machine){
        // Spherical paneling with a recessed equatorial drive, docking ports,
        // concentric polar collars, inset tracks and local service hatches.
        const c=sample(x,y,z),v=Math.abs(y),d=c.edge;
        const theta=Math.atan2(x,z)/tau+.5,latitude=Math.asin(y)/Math.PI;
        const longitude=theta*32,parallel=latitude*22;
        const face=clamp(.56+.42*(c.id-.5)+.047*n);
        const groove=line(d,.043),bevel=line(d-.048,.014);
        const stripe=grid(parallel,.052),rib=grid(longitude,.049)*smooth(.98,.85,v);
        const recess=smooth(.163,.14,v),seam=line(v-.157,.016);
        const arc=line(v-.097,.008)+line(v-.032,.008);
        const gap=grid(longitude*2,.18),port=Math.hypot(c.x*z-c.z*x,c.y-y*(x*c.x+y*c.y+z*c.z));
        const iris=line(port,.145)*smooth(.05,.13,d),rim=line(port-.145,.024);
        const track=line(d-.092,.012)*span;
        const slot=clamp(stripe*.54+rib*.57+grid(parallel*4,.08)*span*.29);
        const q=frameHash(Math.floor(longitude*3),Math.floor(parallel*4),c.id);
        const plate=clamp(face+.15*(q-.5)*span-.37*slot-.48*groove+.17*bevel-.17*track);
        const value=(plate*(1-.82*recess)*(1-.89*iris)+.115*gap*recess)*191;
        dye(17+value*.93,23+value,34+value*1.06,land);
        dye(177,133,77,land*(rim*.96+seam+bevel*.57));
        emit=(.88*arc*(1-.89*gap)+.82*track+.32*groove*span+iris*(.33+.65*grid(port*17,.22))+
          .66*slot*smooth(.64,.85,q)*span+line(v,.009)*.68)*land;
        zRelief=clamp(.15+.65*plate-.28*recess-.41*iris);shine=.90*plate;
      }else if(broken||rogue){
        const c=sample(x+.051*m+.012*f,y+.058*b+.009*f,z+.05*stress[i]+.014*f);
        const rift=Math.abs(x*.51+y*.86-z*.17+.087*m+.030*f+.007*n+.05*Math.sin(seedPhase));
        const width=broken?.012+.098*span:.003+.027*span;
        const split=Math.min(c.edge*.67,rift*(broken?1.18:2.1));
        const edge=line(split,width*(.77+.28*m+.21*f)),thin=line(stress[i]+.015*f,.022)*.34;
        const heat=clamp((edge+thin)*(.84+.19*n+.16*f));
        const halo=Math.exp(-split/(width*1.21));
        if(broken){
          const ash=clamp(.24+.54*c.id+.23*b+.21*f+.16*n);
          dye(23+78*ash,22+60*ash,28+56*ash,.92*land);
          dye(154,55,20,halo*land);
          dye(237,91+62*heat,24,heat*land);
          emit=clamp(1.11*heat+.32*halo)*land;
          zRelief=.29+.26*c.id+.17*h+.09*f-.51*edge+.08*line(split-width,.018);
        }else{
          const stressIce=clamp(.53+.45*b+.27*m+.12*n);
          dye(49+121*stressIce,88+111*stressIce,119+105*stressIce,.67*land);
          const vent=smooth(-.26,.39,m+.34*f+.14*n+.17*b);
          const frost=clamp(halo*.39+edge*.69);
          dye(29,48,74,frost);
          emit=clamp((heat*vent+.12*halo+.14*thin)*land);
          zRelief=h-.13*frost;
        }
      }else if(stone){
        const c=sample(x,y,z),e=c.edge;
        const facet=clamp(.49+.52*(c.x*x+c.y*y+c.z*z)+.27*(c.id-.5));
        const growth=land*smooth(.11,.51,span*1.12-.33*b+.22*m-.33*c.id);
        const plane=clamp(.21+.53*facet+.16*c.id+.27*line(e,.035)-.25*c.radius);
        const tone=clamp(.19+.39*plane+.17*f+.07*n);
        dye(24+59*tone,14+46*tone,60+102*tone,land*.93);
        dye(27+accent[0]*plane,20+accent[1]*plane,53+accent[2]*plane,growth*.94);
        dye(168,185,253,growth*line(e,.029)*.84);
        zRelief=mix(h,.12+.68*e,growth);
        shine=growth*(.43+.56*plane);emit=growth*line(e,.027)*.16;
      }else if(toxic){
        const sulphur=smooth(-.44,.55,m+.23*f+.42*b);
        const stain=clamp(span*(.58+.49*sulphur+.13*f+.17*n));
        const salt=line(shore+.026*n,.073);
        dye(75+94*sulphur,62+74*sulphur,39+30*sulphur,land*.89);
        dye(137,160,29,land*stain);
        dye(247,237,136,salt*.77*span);
        const plume=smooth(-.18,.53,stress[i]+.26*f+.24*n);
        emit=span*clamp((1-land)*(.10+.46*plume)+salt*.39+land*line(f-.16*m,.109)*stain*.37);
      }else{
        const coast=line(shore+.016*f,.09),current=Math.abs(stress[i]+.15*f+.042*n);
        const plankton=smooth(.13,.74,span+.27*f+.18*m-.54*current-.18);
        const grove=smooth(.12,.79,span-.52*h+.30*m+.28*f+.11*n-.08);
        const bloom=(1-land)*clamp(plankton*(.14+.72*line(current,.147)+.14*n)+coast*.69*span);
        const forest=land*clamp(grove*(.15+.68*line(f+.38*m,.29)+.16*n)+coast*.32*span);
        dye(24+21*n,12+29*grove+16*f,63+66*grove+8*n,land*.94);
        dye(4,23+34*plankton,62+64*plankton,(1-land)*.79);
        dye(accent[0]*.39,accent[1]*.54,accent[2]*.74,bloom*.85+forest*.46);
        emit=clamp(bloom+forest);
      }
      day[i*3]=byte(mix(base.day[i*3],R,fade));day[i*3+1]=byte(mix(base.day[i*3+1],G,fade));
      day[i*3+2]=byte(mix(base.day[i*3+2],B,fade));
      height[i]=byte(mix(g.height[i],clamp(zRelief)*255*land,fade));
      emission[i]=byte(255*clamp(emit)*fade);reflect[i]=byte(255*clamp(shine)*fade);
      if(city||ruin)light[i]=byte(mix(cities[i],light[i],fade));
    });
    return {day,height,cities:light,emission,reflect};
  }
  function frameHash(x,y,s){return fract(Math.sin(37.19*x+77.37*y+255*s)*45893.57);}
  Object.assign(M,{specialSurface,traits});
})();
