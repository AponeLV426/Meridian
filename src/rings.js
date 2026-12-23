'use strict';
(() => {
  const {random,tau,clamp,smooth,byte}=Meridian;
  const colours={frost:[232,223,204],stone:[174,144,122],carbon:[110,110,123],copper:[229,148,88]};
  function ringStrip(r){
    const rgba=new Uint8Array(2048*4), rand=random(r.ringSeed^8754);
    const phases=Array.from({length:7},()=>rand()*tau);
    const [red,green,blue]=colours[r.material];
    for(let i=0;i<2048;i++){
      const t=(i+.5)/2048;
      const wave=(j,k)=>Math.sin(k*t*tau+phases[j]);
      const gap=(x,r)=>smooth(r*.52,r,Math.abs(t-x));
      const thread=.56+.12*wave(0,8)+.09*wave(1,21)+.08*wave(2,65)+.076*wave(3,132)+.125*rand();
      const cut=smooth(0,.026,t)*smooth(1,.985,t);
      let a=thread;
      if(r.style==='banded'){
        a*=gap(.687,.032)*gap(.913,.006)*gap(.945,.013)*gap(.325,.009);
        a*=(t<.29?.40:t<.67?1.54:t<.96?1:.5);
      }else if(r.style==='dust')a*=.59*Math.sin(t*Math.PI)**.62;
      else if(r.style==='filaments')a*=.084+1.6*smooth(.69,.97,wave(4,8)+.18*wave(5,15));
      else a*=gap(.26,.061)*gap(.61,.098)*gap(.84,.018)*gap(.09,.022)*1.3;
      const k=.74+.35*thread+.086*wave(6,3);
      rgba.set([byte(red*k),byte(green*k),byte(blue*k),byte(clamp(a*cut)*2.55*r.opacity)],i*4);
    }
    return rgba;
  }
  Object.assign(Meridian,{ringStrip});
})();
