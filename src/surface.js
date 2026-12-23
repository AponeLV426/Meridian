'use strict';
(() => {
  const {clamp,smooth,mix,byte,kind}=Meridian;
  const liquids={
    water:[[5,17,45],[8,60,106],[8,134,157],[109,213,193]],
    methane:[[10,13,22],[21,47,63],[50,99,111],[113,146,134]],
    brine:[[18,11,45],[69,43,127],[151,87,152],[250,179,164]],
    ammonia:[[5,32,31],[10,74,68],[64,153,124],[199,223,174]],
    acid:[[20,38,27],[82,122,26],[172,202,41],[244,243,120]],
    lava:[[227,43,7],[254,89,6],[255,168,18],[255,226,100]]
  };
  // Only surface reflectance belongs here. Relief, light, atmosphere and glow
  // are evaluated at render time and never painted into day.png.
  function surface(r,w,t,g,impact) {
    const {base,detail,grain,rain,stress,folds}=t;
    const {land,shore,elevation,flow}=g;
    const day=new Uint8Array(land.length*3),heat=new Uint8Array(land.length);
    const sea=liquids[r.liquid], arid=kind(r)==='arid', rock=kind(r)==='rock';
    const frozen=r.crust/100, lava=r.volcanism/100;
    let R,G,B;
    function dye(a,b,c,k){R=mix(R,a,k);G=mix(G,b,k);B=mix(B,c,k);}
    for(let i=0;i<land.length;i++){
      const lat=Math.abs((Math.floor(i/w)+.5)*360/w-90),s=shore[i],f=detail[i],n=grain[i],m=rain[i];
      const h=elevation[i],solid=land[i]/255;
      const latitude=lat+7*m+1.6*f+1.4*n;
      const cap=r.ice<=0?0:smooth(90-r.ice-4,90-r.ice+4,latitude);
      const frozenSea=r.liquid==='lava'?0:cap;
      const texture=16*n+12*f;
      let red=0,green=0,blue=0,hot=0;
      if(solid<1){
        const shelf=s+.027*f+.017*n;
        R=sea[0][0];G=sea[0][1];B=sea[0][2];
        dye(...sea[1],clamp(1+shelf*1.41));
        dye(...sea[2],smooth(-.232,-.036,shelf));
        dye(...sea[3],smooth(-.071,.019,shelf));
        if(r.liquid==='lava'){
          const slag=smooth(-.3,.55,f+.19*n+.3*m);
          dye(60,14,9,slag*.84); hot=(1-slag*.86)*.88;
        }
        dye(193+texture,215+texture,228+texture,frozenSea);
        red=R;green=G;blue=B;
      }
      if(solid>0){
        const dry=clamp(.15+.50*Math.exp(-(((lat-26)/11)**2))+.28*s-.49*m-.13*f-.054*n+
          (54-r.moisture)*.012+(r.warmth-51)*.005);
        const cold=lat-9*m+20*h+(51-r.warmth)*.88;
        const snow=smooth(63,84,cold+Math.max(0,h-.29)*48+6*n+3*f);
        R=17;G=60;B=47;
        dye(90,127,59,smooth(-.15,.49,dry));
        dye(181,157,92,smooth(.38,.75,dry));
        dye(224,175,114,smooth(.71,1,dry));
        dye(41,81,66,smooth(38,57,cold));
        dye(125,122,98,smooth(53,70,cold));
        dye(137,116,97,smooth(.27,.65,h));
        if(arid) {
          const dune=Math.sin((base[i]*11+f*.42+n*.045)*17)*smooth(.3,0,h);
          R=131;G=65;B=36;
          dye(235,174,103,clamp(.54+m*.42+f*.21+dune*.071));
          dye(243,211,167,smooth(-.31,-.68,base[i]+.13*f)*.85);
          dye(97,50,39,clamp(h+.23*folds[i]));
          dye(104,126,69,smooth(.22,.91,r.moisture*.01)*smooth(.33,.04,s));
        }
        if(rock){
          const dust=clamp(.42+.245*base[i]+.14*m+.09*f+.21*h);
          R=70;G=65;B=67;
          dye(198,187,172,dust);
          dye(73,77,83,smooth(-.23,-.5,m+.19*f)*.66);
        }
        if(!arid && !rock && frozen<.5 && r.water>0) {
          const river=clamp((Math.sqrt(flow[i])*(2048/w)-8)/32)*smooth(76,46,cold)*(1-.8*dry);
          dye(190,181,125,.52*smooth(.036,0,s));
          dye(21,83,79,river);
        }
        if(frozen>0) {
          const old=clamp(.31+.43*base[i]+.19*m+.14*f+.15*n);
          dye(114+119*old,162+77*old,181+67*old,frozen);
          const plates=Math.abs(latitude*.0165+base[i]*.125-.47+.006*f);
          const crack=Math.min(Math.abs(stress[i]+.012*n),plates*(r.preset==='frost'?1.04:3.26));
          dye(195,230,230,smooth(.095,.038,crack)*frozen*.74);
          const fissure=smooth(.037,.004,crack)+.27*smooth(.04,0,Math.abs(f+.34*m));
          dye(25,70,94,clamp(fissure*frozen)*.92);
          if(r.preset==='frost')dye(80,48,32,clamp(.82*smooth(.044,.002,plates)+.55*smooth(.012,.002,crack)));
          if(r.preset==='titan')dye(178+42*f,116+36*f,53+29*f,.43);
        }
        if(!rock && !arid && frozen===0)dye(224,235,241,snow);
        dye(208,226,236,cap);
        if(impact) {
          const e=impact.ejecta[i];
          dye(238,231,216,clamp(e));dye(44,40,47,clamp(-e));
        }
        if(lava>0){
          dye(48,39,43,Math.min(.97,lava*1.17));
          const fissure=smooth(.013+.025*lava,.001,Math.abs(stress[i]+.027*f))*
            smooth(-.78,.53,m+.28*f+.17*n)*lava;
          dye(255,73+109*fissure,12,fissure);
          hot=mix(hot,fissure,solid);
        }
        const rough=texture*(1-.46*frozen)*(rock?.62:1);
        red=mix(red,R+rough,solid);green=mix(green,G+rough,solid);blue=mix(blue,B+rough,solid);
      }
      day[i*3]=byte(red);day[i*3+1]=byte(green);day[i*3+2]=byte(blue);heat[i]=byte(255*hot);
    }
    return {day,heat};
  }
  Object.assign(Meridian,{surface});
})();
