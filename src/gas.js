'use strict';
(() => {
  const M=Meridian,{tau,clamp,smooth,mix,random,field,byte,sphere}=M;
  const palettes={
    amber:[[65,39,39],[172,102,61],[249,222,174],[174,58,27]],
    azure:[[17,40,101],[40,122,187],[155,233,238],[15,53,113]],
    jade:[[17,46,57],[57,132,128],[204,232,189],[217,157,86]],
    rose:[[58,28,77],[152,73,109],[253,192,159],[252,144,82]],
    pearl:[[47,61,83],[131,146,153],[254,242,219],[80,91,117]]
  };
  // Speed is in degrees per second, y is sine latitude. The renderer uses
  // the same jet function to transport each vortex as a coherent structure.
  function jet(r,y) {
    return r.wind*(.24+r.shear*.01*Math.sin(y*r.bands*Math.PI*.5+.8)*1.32);
  }
  function velocity(r,w) {
    const data=new Uint8Array(w*w/2);
    for(let j=0;j<w/2;j++){
      const v=jet(r,Math.cos((j+.5)*tau/w));
      data.fill(byte(128+v*12),j*w,(j+1)*w);
    }
    return data;
  }
  function stormList(r) {
    const rand=random(r.seed^828427);
    const list=[];
    for(let i=0;i<5;i++){
      const u=(.065+.207*i+.034*(rand()-.5))%1;
      const t=[.591,.372,.67,.242,.47][i]+(rand()-.5)*.045;
      const a=(i===0?.092:.027+.018*rand())*(.52+.0061*r.storms);
      list.push([u,t,a,(i%2?-1:1)*(.18+.21*rand())]);
    }
    return list;
  }
  function motion(r,maps){
    return {version:1,wind:r.wind,shear:r.shear,bands:r.bands,
      velocity:'(byte - 128) / 12 degrees per second eastward. y = sin(latitude).',
      jet:'wind * (0.24 + 0.0132 * shear * sin(y * bands * pi/2 + 0.8))',
      stormFormat:['u','northDownT','angularRadiusInHalfTurns','angularRateAtWind1.6'],
      storms:maps.stormList,stormStrength:r.storms,
      description:'Use flow-base.png for the winds. Transport each storm from day.png at its centre velocity. Core rotation rate is angularRateAtWind1.6 * wind / 1.6 radians per second. storms.png stores the blend mask. A static export alone has no motion.'};
  }
  function giant(r,w) {
    const {fbm,noise}=field(r.seed),palette=palettes[r.gasPalette],n=w*w/2;
    const flowBase=new Uint8Array(3*n),day=new Uint8Array(3*n);
    const bands=new Uint8Array(n),vortices=new Uint8Array(n),empty=new Uint8Array(n);
    const list=stormList(r),strength=r.storms/100;
    const phase=random(r.seed)()*tau;
    sphere(w,(i,x,y,z,col,row)=>{
      const u=(col+.5)/w,t=(row+.5)*2/w;
      const warp=fbm(x,y*2.7,z,1.8,4,.46,13), eddy=fbm(x,y*1.78,z,5.6,4,.52,3);
      const lat=y+.021*warp+.011*eddy;
      const streak=fbm(x,lat*7.9,z,7,5,.54,19);
      const f=lat+.008*streak;
      const fine=fbm(x,f*11,z,13,3,.54,8);
      const broad=Math.sin(f*r.bands*1.570796+.8);
      const veil=Math.sin(f*r.bands*5.1+phase+streak*.65);
      const haze=noise(13+f*7,3,phase);
      const tone=clamp(.53+.258*broad+.112*veil+.203*haze+.091*streak+.052*fine);
      const filament=9*Math.sin(f*246+streak*2.5)+8*fine+8*eddy;
      bands[i]=byte(tone*255);
      for(let j=0;j<3;j++){
        const a=mix(palette[0][j],palette[1][j],smooth(0,.54,tone));
        const c=mix(a,palette[2][j],smooth(.43,.9,tone));
        const cloud=mix(c,palette[2][j],.29*smooth(.28,.92,streak+.2*fine));
        day[i*3+j]=flowBase[i*3+j]=byte(cloud+filament);
      }
      if(!strength)return;
      for(let k=0;k<list.length;k++){
        const [cx,cy,a]=list[k], dy=(t-cy)/a;
        if(Math.abs(dy)>1.3)continue;
        const dx=(u-cx-Math.round(u-cx))*1.13*Math.sin(cy*Math.PI)/a;
        const rad=Math.hypot(dx,dy);
        if(rad>1.3)continue;
        const angle=Math.atan2(dy,dx),d=rad+.048*eddy+.024*streak;
        const swirl=angle+(k%2?1:-1)*d*10;
        const curl=fbm(Math.cos(swirl)*rad,Math.sin(swirl)*rad,phase,3,4,.53);
        const bands=.5+.5*Math.cos(d*34+angle*2.0+curl*3);
        const alpha=smooth(1.18,.79,d)*clamp(strength*(k===0?1.31:1));
        const mixin=clamp(.025+.31*bands+.19*curl+.48*smooth(.28,.87,d));
        for(let j=0;j<3;j++){
          const colour=mix(palette[k===0?3:1][j],palette[2][j],mixin);
          day[i*3+j]=byte(mix(day[i*3+j],colour,alpha));
        }
        vortices[i]=byte(255*alpha);
      }
    });
    return {day,land:new Uint8Array(n).fill(255),height:empty,cities:empty,clouds:empty,heat:empty,
      flowBase,bands,vortices,stormList:list};
  }
  Object.assign(M,{giant,velocity,motion,jet,stormList});
})();
