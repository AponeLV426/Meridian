'use strict';
(() => {
  const M=Meridian,{smooth,clamp,byte,mix,tau}=M;
  // Jittered cells in three dimensions. Sampling the shell in object space
  // avoids a pinch in the granulation at the poles and a split at longitude 0.
  function cells(seed){
    const rand=M.random(seed),n=512,p=new Uint16Array(n*2);
    for(let i=0;i<n;i++)p[i]=i;
    for(let i=n-1;i>0;i--){const j=rand()*(i+1)|0,a=p[j];p[j]=p[i];p[i]=a;}
    p.set(p.subarray(0,n),n);
    const offsets=Float32Array.from({length:4*n},()=>rand()*.83+.085);
    return function sample(x,y,z){
      let ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
      x-=ix;y-=iy;z-=iz;
      let a=8,b=8,c=0;
      for(let i=-1;i<=1;i++){
        const pi=p[(ix+i)&511];
        for(let j=-1;j<=1;j++){
          const pj=p[pi+((iy+j)&511)];
          for(let k=-1;k<=1;k++){
            const q=p[pj+((iz+k)&511)]*4;
            const dx=i+offsets[q]-x,dy=j+offsets[q+1]-y,dz=k+offsets[q+2]-z;
            const d=dx*dx+dy*dy+dz*dz;
            if(d<a){b=a;a=d;c=offsets[q+3];}else if(d<b)b=d;
          }
        }
      }
      const border=Math.sqrt(b)-Math.sqrt(a);
      return (.3+.7*smooth(0,.14,border))*(.79+.31*c)-.39*a;
    };
  }
  // An active longitude and latitude define the bases of spots, bright
  // magnetic regions and the two footpoints of each family of coronal loops.
  function starRegions(r){
    const rand=M.random(r.activitySeed),list=[];
    // JS engines can differ by one ulp in trigonometry. Keep the same
    // twelve-decimal geometry in the browser, CLI and saved effects file.
    const stable=v=>Number(v.toFixed(12));
    for(let i=0;i<56;i++){
      const angle=(i*.61803398875+rand()*.15)*tau;
      const lat=(i%2?-1:1)*(.08+.76*rand()**1.3);
      const y=Math.sin(lat),h=Math.cos(lat),x=Math.sin(angle)*h,z=Math.cos(angle)*h;
      const roll=(rand()-.5)*2.34,ca=Math.cos(roll),sa=Math.sin(roll);
      const tangent=[ca*Math.cos(angle)-sa*y*Math.sin(angle),sa*h,-ca*Math.sin(angle)-sa*y*Math.cos(angle)];
      const size=(.026+rand()**2*.061)*(i<14?1.18:.82);
      list.push({centre:[x,y,z].map(stable),tangent:tangent.map(stable),size:stable(size),polarity:rand()<.5?-1:1,
        strength:stable(rand()),phase:stable(rand()*tau),altitude:stable(.25+.75*rand()**1.8),lean:stable((rand()-.5)*1.3)});
    }
    return list;
  }
  function starSurface(r,w){
    const {noise,fbm}=M.field(r.seed),cell=cells(r.seed^0x69475b11);
    const total=w*w/2,convection=new Uint8Array(total),streamers=new Uint8Array(total),broad=new Float32Array(total);
    const lace=new Float32Array(total),grain=new Float32Array(total);
    const size=r.granules*.01,f=179*Math.pow(.024,size)+2.5;
    const coarse=2.1+(1-size)*4.6;
    const cool=r.preset==='brown',giant=['giant','supergiant','young'].includes(r.preset);
    M.sphere(w,(i,x,y,z)=>{
      const u=fbm(x,y,z,coarse,3,.54,3.2),v=fbm(z,x,y,coarse*1.13,3,.52,12.4);
      const a=x+.11*u+.019*noise(21*y,21*z,21*x);
      const b=y+.107*v+.019*noise(21*x,21*y,21*z);
      const c=z+.076*(v-u)+.019*noise(21*z,21*x,21*y);
      let swirls=fbm(a,b,c,coarse*.81,4,.55,6.1);
      const fine=fbm(a,b,c,coarse*3,3,.52,9.3);
      if(cool){
        const latitude=y+.06*v+.019*fine;
        swirls=.61*Math.sin(18*latitude)+.36*Math.sin(47*latitude+1.6)+.25*swirls+.22*fine;
      }
      const n=noise(x*104+u,y*104,z*104+v);
      const q=cell((x+.014*u+.006*fine)*f,(y+.014*v+.004*n)*f,(z+.009*(v-u)+.005*fine)*f);
      const strands=1-smooth(.015,.42,Math.abs(fine+.14*swirls+.11*n));
      const pea=clamp(.06+q*.69+.18*n+.09*fine+.06*strands);
      convection[i]=byte(255*pea);
      grain[i]=.53*(pea-.49)+.068*n+.068*fine;
      broad[i]=(giant||cool?.26:.133)*swirls+.058*u+.066*v+.067*(strands-.44);
      lace[i]=strands+.5*n+.15*fine;
      streamers[i]=byte(255*(.45+.32*u+.21*swirls+.19*fine+.18*strands+.11*n));
    });
    return {convection,streamers,broad,grain,lace};
  }
  function starMagnetism(r,w,regions,surface){
    const {noise,fbm}=M.field(r.activitySeed^0x271df9aa);
    const activity=new Uint8Array(w*w/2),starspots=new Uint8Array(w*w/2);
    const amount=r.spots*.01,power=r.activity*.01;
    const buckets=Array.from({length:64},(_,i)=>regions.filter(g=>Math.abs(g.centre[1]-(i+.5)/32+1)<.34));
    M.sphere(w,(i,x,y,z)=>{
      let dark=0,hot=0;
      const a=noise(42*x,42*y,42*z),b=noise(95*z,95*x,95*y);
      const variation=.14*a+.09*b;
      for(const g of buckets[Math.min(63,Math.floor((y+1)*32))]){
        const v=g.centre,t=g.tangent;
        const dist=2-2*(x*v[0]+y*v[1]+z*v[2]);
        if(dist>.108)continue;
        const size=g.size,along=(x*t[0]+y*t[1]+z*t[2])*g.polarity;
        const stretch=dist-.54*along*along;
        const strength=g.strength;
        const spotSize=size*(.35+.76*amount);
        // Paired umbrae interrupt a ragged, luminous active region.
        if(amount>0&&strength<amount+.19){
          const d0=dist-.5*along*along;
          const d1=d0-1.42*along*spotSize+1.02*spotSize*spotSize;
          const d=Math.sqrt(Math.max(0,Math.min(d0,d1*2.7)))/spotSize+variation;
          const penumbra=1-smooth(.54,1.18,d);
          const umbra=1-smooth(.23,.61,d);
          const shade=(.50*penumbra+.55*umbra+.08*a*penumbra)*smooth(-.1,.19,amount+.08-strength)*smooth(0,.13,amount);
          dark=Math.max(dark,shade);
        }
        const field=1-smooth(.04,1,stretch/(.002+9*size*size)+variation*.38);
        hot=Math.max(hot,field*(1-strength*.51));
      }
      const linen=fbm(x,y,z,9,3,.55,4);
      const vein=smooth(.03,.94,surface.lace[i]+.16*linen);
      starspots[i]=byte(255*dark);
      activity[i]=byte(255*power*(hot*(.7+1.27*vein+.39*linen)+.41*smooth(.28,.92,linen)*(.25+.96*vein)));
    });
    return {activity,starspots};
  }
  function pigment(r){
    const rgb=M.starRGB(r),table=new Uint8Array(1024*3);
    const low=rgb.map(v=>v*v/255*.40),mid=rgb.map(v=>v*.97);
    const high=rgb.map(v=>Math.min(255,v*1.28+60)),white=rgb.map(v=>217+v*.149);
    for(let i=0;i<1024;i++){
      const t=i/1023;
      for(let k=0;k<3;k++){
        const value=t<.18?mix(low[k]*.11,low[k],t/.18):
          t<.51?mix(low[k],mid[k],(t-.18)/.33):t<.84?mix(mid[k],high[k],(t-.51)/.33):mix(high[k],white[k],(t-.84)/.16);
        table[i*3+k]=byte(value);
      }
    }
    return table;
  }
  function starColour(r,surface,magnetism){
    const table=pigment(r),{grain,broad}=surface,{activity,starspots}=magnetism;
    const photosphere=new Uint8Array(grain.length*3);
    const contrast=r.contrast*.016,compact=['magnetar','pulsar'].includes(r.preset);
    const base=compact?.565:r.preset==='dwarf'?.54:r.preset==='brown'?.43:.527;
    for(let i=0;i<grain.length;i++){
      const spot=starspots[i]/255,heat=activity[i]/255;
      const v=base+contrast*(broad[i]+grain[i])*(1-spot*.68)+.395*heat*(1-spot)-.59*spot;
      const t=Math.round(1023*clamp(v))*3;
      photosphere[3*i]=table[t];photosphere[3*i+1]=table[t+1];photosphere[3*i+2]=table[t+2];
    }
    return photosphere;
  }
  function stellarEngine(){
    let cache={};
    function memo(name,key,fn){
      if(cache[name]?.key!==key)cache[name]={key,value:fn()};
      return cache[name].value;
    }
    function generate(recipe,w,progress=()=>{}){
      const r=M.validateStar(recipe);
      if(![256,512,1024,2048].includes(w))throw Error('Unsupported star map width.');
      const foundation=[w,r.preset,r.seed,r.granules].join();
      const flux=[foundation,r.activitySeed,r.spots,r.activity].join();
      const colour=[flux,r.contrast,M.starHex(r)].join();
      progress('Forming convection cells');
      const surface=memo('surface',foundation,()=>starSurface(r,w));
      const regions=starRegions(r);
      progress('Tracing magnetic regions');
      const magnetism=memo('flux',flux,()=>starMagnetism(r,w,regions,surface));
      const photosphere=memo('colour',colour,()=>starColour(r,surface,magnetism));
      const m={stellar:true,width:w,photosphere,convection:surface.convection,streamers:surface.streamers,...magnetism,regions};
      const pair=M.companionOf(r);
      if(pair){
        progress('Building companion');
        m.companion=memo('companion',[w,M.starKey(pair)].join(),()=>stellarEngine().generate(pair,w));
      }else delete cache.companion;
      return m;
    }
    return {generate,clear:()=>{cache={};}};
  }
  function starPacked(m){
    const data=new Uint8Array(m.convection.length*4);
    for(let i=0;i<m.convection.length;i++){
      data[4*i]=m.convection[i];data[4*i+1]=m.starspots[i];data[4*i+2]=m.activity[i];data[4*i+3]=m.streamers[i];
    }
    return data;
  }
  Object.assign(M,{starRegions,stellarEngine,starPacked});
})();
