'use strict';
(() => {
  const {random,clamp,smooth,byte,moon}=Meridian;
  // A weighted settlement field and a local road graph. No time, clouds or
  // lighting enter this pass. Population changes leave the other maps intact.
  function settlements(r,w,t,g) {
    const {land,shore,elevation,flow}=g, h=w/2, size=w*h, lights=new Uint8Array(size);
    if(!r.settlement || moon(r) || r.water===100)return lights;
    const mask=w-1, rand=random(r.citySeed), k=w/2048, density=r.settlement/100;
    const weights=new Float64Array(size), power=new Float32Array(size);
    let sum=0;
    for(let i=0;i<size;i++){
      if(land[i]===255) {
        const lat=Math.abs((Math.floor(i/w)+.5)/h-.5)*180;
        const hab=smooth(74,38,lat)*smooth(.55,.06,elevation[i]);
        const coast=.18+.82*Math.exp(-Math.abs(shore[i])*9);
        const area=.14+smooth(-.41,.63,t.rain[i]+t.base[i]*.32);
        sum+=hab*hab*area*area*(coast+clamp(flow[i]/240)*.59);
      }
      weights[i]=sum;
    }
    if(sum<=0)return lights;
    function select() {
      const q=rand()*sum;let a=0,b=size-1;
      while(a<b){const m=(a+b)>>>1;if(weights[m]>q)b=m;else a=m+1;}
      return a;
    }
    function stamp(x,y,amp,rad){
      const size=Math.ceil(rad*2);
      for(let j=-size;j<=size;j++)for(let l=-size;l<=size;l++){
        const d=(j*j+l*l)/(rad*rad);
        if(d>4)continue;
        const i=(y+j)*w+((x+l)&mask);
        if(land[i]===255)power[i]+=amp*Math.exp(-d*.83)*(.19+rand()*.95);
      }
      power[y*w+x]=Math.max(power[y*w+x],amp);
    }
    function route(x,y,dx,dy){
      const steps=Math.ceil(Math.hypot(dx,dy)*1.3);
      if(!steps)return;
      const bend=(rand()-.5)*.24;
      for(let j=1;j<steps;j++){
        const p=j/steps,q=Math.sin(p*Math.PI)*bend;
        const a=(Math.round(x+dx*p+dy*q)&mask),b=Math.round(y+dy*p-dx*q),i=b*w+a;
        if(land[i]!==255)break;
        power[i]+=.036+rand()*.125;
      }
    }
    const count=Math.ceil(840*density**1.48*Math.min(1,(100-r.water)/22));
    for(let j=0;j<count;j++){
      const index=select(), x=index&mask, y=Math.floor(index/w);
      const amp=1.36-.93*(j/count)**.52;
      stamp(x,y,amp,Math.max(.7,(1.6+rand()*3.7)*amp*k));
      const towns=Math.round((8+rand()*37)*amp*(.55+density));
      let lastX=0,lastY=0;
      for(let q=0;q<towns;q++){
        const a=rand()*6.283185307,dist=(3+rand()**1.67*46)*k;
        const dx=Math.round(dist*Math.cos(a)),dy=Math.round(dist*Math.sin(a));
        const u=(x+dx)&mask,v=y+dy,idx=v*w+u;
        if(land[idx]!==255||elevation[idx]>.4)continue;
        stamp(u,v,(.15+rand()*.52)*amp,Math.max(.5,(.63+rand()*1.41)*k));
        if(Math.hypot(dx-lastX,dy-lastY)<dist)route(u,v,lastX-dx,lastY-dy);
        else if(rand()<.69)route(x,y,dx,dy);
        lastX=dx;lastY=dy;
      }
    }
    for(let i=w;i<size-w;i++) if(land[i]===255){
      const l=(i&mask)===0?mask:-1,rt=(i&mask)===mask?-mask:1;
      const blur=power[i+l]+power[i+rt]+power[i-w]+power[i+w];
      lights[i]=byte(255*(.965*power[i]+.105*blur));
    }
    return lights;
  }
  Object.assign(Meridian,{settlements});
})();
