'use strict';
(() => {
  const {tau, random, clamp, smooth, field, sphere, arrays, level}=Meridian;
  function terrain(r,w) {
    const {fbm,noise}=field(r.seed);
    const [base,folds,rain,detail,grain,stress]=arrays(w,6);
    const scale=1.13*2**((50-r.scale)/47), oct=Math.round(Math.log2(w));
    sphere(w,(i,x,y,z)=>{
      const a=fbm(x,y,z,1.52,4,.48,5), b=fbm(x,y,z,1.83,4,.49,9), c=fbm(x,y,z,1.69,4,.5,14);
      const u=x+.154*a,v=y+.154*b,q=z+.154*c;
      const main=fbm(u,v,q,scale,oct-2,.535);
      const f=fbm(x,y,z,9,oct-5,.649,3);
      const g=fbm(x,y,z,78,3,.63,7);
      const fault=fbm(u,v,q,2.1,4,.38,26);
      const active=clamp(1.05-2.7*Math.abs(fault));
      let m=0,amp=1,weight=1;
      for(let j=0,s=8;j<oct-5 && active>0;j++,s*=2.09) {
        const ridge=Math.max(0,1-Math.abs(noise((x+a*.062)*s+22,(y+b*.062)*s,(z+c*.062)*s))*1.65);
        const t=ridge*ridge*weight;
        m+=t*amp;weight=Math.min(1,t*2);amp*=.53;
      }
      base[i]=main+.205*fbm(x,y,z,3.8,oct-3,.6,21)+.073*f+.012*g+.04*m*active;
      folds[i]=active*m;
      rain[i]=fbm(u,v,q,2.55,5,.56,19);
      detail[i]=f; grain[i]=g; stress[i]=fault;
    });
    return {base,folds,rain,detail,grain,stress};
  }
  // Rasterize each impact in a bounded patch using chord distance, including near the poles.
  function impacts(r,w) {
    const [bowls,ejecta]=arrays(w,2), rand=random(r.seed^4134), h=w/2;
    const count=Math.floor(4200*r.craters/100);
    for(let n=0;n<count;n++){
      const cy=rand()*2-1, lat=Math.asin(cy), az=tau*rand(), rad=Math.cos(lat);
      const impactType=r.evolution?.origin||r.preset;
      const radius=(.002+.004*rand()+.186/(1+n*.18)**.72)*
        (impactType==='moon'?1.37:impactType==='frost'?.77:1), reach=radius*2.35;
      const cx=rad*Math.sin(az),cz=rad*Math.cos(az),phase=rand()*tau;
      const row=(.5-lat/Math.PI)*h-.5,col=az*w/tau-.5;
      const half=Math.min(w/2,Math.ceil(reach*w/tau/Math.max(.0001,rad-reach))+2);
      const size=Math.ceil(reach*w/tau);
      for(let j=Math.max(0,Math.floor(row)-size);j<=Math.min(h-1,Math.ceil(row)+size);j++){
        const theta=(j+.5)*tau/w,y=Math.cos(theta),sj=Math.sin(theta);
        for(let l=-half;l<half;l++){
          const k=(Math.round(col)+l+w)%w, i=j*w+k, a=(k+.5)*tau/w;
          const x=Math.sin(a)*sj,z=Math.cos(a)*sj;
          let d=Math.sqrt(Math.max(0,2-2*(x*cx+y*cy+z*cz)))/radius;
          if(d>2.25)continue;
          const ang=Math.atan2(y-cy,x*Math.cos(az)-z*Math.sin(az));
          d*=1+.023*Math.sin(ang*7+phase)+.013*Math.cos(ang*13);
          const dip=smooth(1,.62,d),rim=Math.exp(-((d-1)**2)*105);
          const rays=Math.max(0,Math.cos(ang*17+phase)+.5*Math.sin(ang*47+phase));
          const peak=radius>.026?.45*smooth(.28,.025,d):0;
          bowls[i]=bowls[i]*(1-.84*dip)+Math.min(1,.35+radius*8)*(.44*rim-.66*dip+peak);
          ejecta[i]=ejecta[i]*(1-dip)+rim*.72+smooth(2.2,1,d)*smooth(.97,1.12,d)*rays*.28-.41*dip+peak*.59;
        }
      }
    }
    return {bowls,ejecta};
  }
  // Priority flood with quantized spill levels. Every visited land cell drains
  // to a previously visited cell, even inside enclosed basins. Longitude wraps.
  function drainage(w,land,elevation) {
    const size=land.length, mask=w-1, bins=4096, head=new Int32Array(bins).fill(-1);
    const links=new Int32Array(size), next=new Int32Array(size).fill(-1);
    const order=new Int32Array(size), flow=new Float32Array(size);
    let at=bins,n=0;
    function enqueue(i,dest,t) {
      next[i]=dest;
      const bucket=Math.max(t,Math.min(bins-1,Math.floor(elevation[i]*3450)));
      links[i]=head[bucket];head[bucket]=i;
      at=Math.min(bucket,at);
    }
    for(let i=0;i<size;i++) if(land[i]>=128){
      const x=i&mask;
      if(land[i+(x===mask?-mask:1)]<128 || land[i+(x===0?mask:-1)]<128 ||
         (i>=w && land[i-w]<128) || (i<size-w && land[i+w]<128)) enqueue(i,-2,0);
    }
    while(at<bins){
      const i=head[at];
      if(i<0){at++;continue;}
      head[at]=links[i];order[n++]=i;
      const l=(i&mask)===0?mask:-1, rr=(i&mask)===mask?-mask:1;
      flow[i]=Math.sin((Math.floor(i/w)+.5)*tau/w);
      for(let k=i-w;k<=i+w;k+=w){
        if(k<0||k>=size)continue;
        for(let j=0;j<3;j++){
          const q=k+(j===0?0:j===1?l:rr);
          if(next[q]===-1 && land[q]>=128) {
            const cost=1+(Math.imul(q^(q>>>7),0x6da4329b)>>>30)+(k!==i && j!==0?1:0);
            enqueue(q,i,Math.min(bins-1,at+cost));
          }
        }
      }
    }
    while(n>0){const i=order[--n];if(next[i]>=0)flow[next[i]]+=flow[i];}
    return flow;
  }
  function geology(r,w,t,impact) {
    const [elevation,shore]=arrays(w,2), land=new Uint8Array(shore.length);
    const {base,grain,folds,detail}=t, cutoff=level(base,w,r.water/100);
    for(let i=0;i<base.length;i++){
      const d=base[i]-cutoff,coverage=smooth(-.012,.012,d);
      const s=r.water===0?base[i]+.85:r.water===100?base[i]-.95:d;
      shore[i]=s; land[i]=Math.round(coverage*255);
      const height=.18*Math.max(0,s)+.082+.052*detail[i]+.028*grain[i]+.42*folds[i];
      elevation[i]=clamp((height*(.18+1.52*r.relief/100)+(impact?.bowls[i]||0)*.62+
        (r.crust>0?-.098*r.crust/100*smooth(.043,.002,Math.abs(t.stress[i])):0))*
        (r.water===0?1:smooth(-.01,.14,s)));
    }
    const flow=(r.water>0&&r.water<100)?drainage(w,land,elevation):new Float32Array(land.length);
    const height=new Uint8Array(land.length);
    for(let i=0;i<height.length;i++)height[i]=Math.round(255*elevation[i]*land[i]/255);
    return {elevation,shore,land,flow,height};
  }
  Object.assign(Meridian,{terrain,impacts,geology});
})();
