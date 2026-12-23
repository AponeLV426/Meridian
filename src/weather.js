'use strict';
(() => {
  const {random,tau,field,sphere,clamp,smooth,byte,level}=Meridian;
  function weather(r,w) {
    const {fbm,noise}=field(r.weatherSeed),rand=random(r.weatherSeed^18576);
    const density=new Float32Array(w*w/2), cyclones=[];
    for(let n=0;n<8;n++){
      const a=tau*(n+rand())/8,y=(.18+rand()*.61)*(n%2===0?1:-1);
      const h=Math.sqrt(1-y*y), sz=.13+.22*rand();
      cyclones.push([Math.sin(a)*h,y,Math.cos(a)*h,sz,Math.sign(y)*(3+3*rand()),.31+.65*rand()]);
    }
    const oct=Math.round(Math.log2(w));
    sphere(w,(i,x,y,z)=>{
      const fine=fbm(x,y,z,82,3,.65,9),patch=fbm(x,y,z,2.4,4,.54,4);
      const latitude=y+.034*patch, belt=Math.cos(latitude*11);
      let u=x,v=y,q=z,swirl=0;
      for(let j=0;j<cyclones.length;j++) {
        const c=cyclones[j],d=x*c[0]+y*c[1]+z*c[2];
        if(d<1-c[3]*c[3]*1.4)continue;
        const rad=Math.sqrt(Math.max(0,2-2*d))/c[3];
        const angle=c[4]*Math.exp(-rad*2.35)*smooth(1.67,.88,rad);
        const s=Math.sin(angle),a=Math.cos(angle),f=(1-a)*d;
        u+=x*(a-1)+s*(c[1]*z-c[2]*y)+c[0]*f;
        v+=y*(a-1)+s*(c[2]*x-c[0]*z)+c[1]*f;
        q+=z*(a-1)+s*(c[0]*y-c[1]*x)+c[2]*f;
        const phi=Math.atan2(y-c[1],x*c[2]-z*c[0]);
        swirl+=c[5]*((.73+.40*Math.cos(2*phi+Math.sign(angle)*8*Math.log(rad+.12)+.59*patch))*
          smooth(1.24,.05,rad)-1.35*smooth(.107,.01,rad));
      }
      const wind=.16*Math.sin(v*10+patch*.47)+.087*fbm(u,v,q,3.8,5,.54,5);
      const X=u*Math.cos(wind)-q*Math.sin(wind),Z=q*Math.cos(wind)+u*Math.sin(wind);
      const Y=v+.048*fbm(u,v,q,4.7,5,.49,18);
      const wisp=fbm(X,Y*1.94,Z,4.8,oct-5,.61,6);
      const front=fbm(X+.016*wisp,Y*1.29,Z+.026*wisp,6.6,oct-5,.644,11);
      const edge=Math.exp(-Math.abs(wisp)*3.9);
      density[i]=.43*front+.22*wisp+.087*fine+.15*edge+.30*patch+.104*belt+swirl-.11;
    });
    return density;
  }
  function coverage(r,w,density) {
    const out=new Uint8Array(w*w/2);
    if(!r.clouds)return out;
    const edge=level(density,w,1-r.clouds/100);
    for(let i=0;i<out.length;i++){
      const a=density[i]-edge;
      const wisp=.19*smooth(-.23,.17,a);
      let p=wisp+.81*smooth(.009,.83,a);
      if(r.clouds>80)p=Math.max(p,(r.clouds-80)*.036);
      out[i]=byte(p*255);
    }
    return out;
  }
  Object.assign(Meridian,{weather,coverage});
})();
