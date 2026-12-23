'use strict';
// The longitude seam faces positive Z. Rows run from north to south.
(() => {
  const tau=Math.PI*2;
  function random(seed) {
    return function () {
      seed=(seed+0x6d2b79f5)|0;
      let n=Math.imul(seed^(seed>>>15),1|seed);
      n^=n+Math.imul(n^(n>>>7),61|n);
      return ((n^(n>>>14))>>>0)/4294967296;
    };
  }
  function clamp(x) {return Math.max(0,Math.min(1,x));}
  function smooth(a,b,v) {const t=clamp((v-a)/(b-a));return t*t*(3-2*t);}
  function mix(a,b,t) {return a+(b-a)*t;}
  function byte(v) {return Math.max(0,Math.min(255,Math.round(v)));}
  function gradient(h,x,y,z) {
    h &= 15;
    const a=h<8?x:y, b=h<4?y:(h===12||h===14?x:z);
    return (h&1?-a:a)+(h&2?-b:b);
  }
  // Four gradients at the corners of a skewed tetrahedral lattice.
  function field(seed) {
    const rand=random(seed), p=new Uint16Array(1024);
    for (let i=0;i<512;i++) p[i]=i;
    for (let i=511;i>0;i--) {
      let j=(rand()*(i+1))|0, t=p[j]; p[j]=p[i];p[i]=t;
    }
    p.set(p.subarray(0,512),512);
    function corner(i,j,k,x,y,z) {
      let t=.60-x*x-y*y-z*z;
      if(t<=0) return 0;
      t*=t;
      return t*t*gradient(p[i+p[j+p[k]]],x,y,z);
    }
    function noise(x,y,z) {
      const s=(x+y+z)/3;
      let i=Math.floor(x+s), j=Math.floor(y+s),k=Math.floor(z+s);
      const t=(i+j+k)/6;
      x+=t-i; y+=t-j; z+=t-k;
      const a=+(x>=y), b=+(y>=z), c=+(z>x);
      const u=a*(1-c), v=b*(1-a), w=c*(1-b);
      const d=1-c*(1-a), e=1-a*(1-b), f=1-b*(1-c);
      i&=511;j&=511;k&=511;
      return 32*(corner(i,j,k,x,y,z)+corner(i+u,j+v,k+w,x-u+1/6,y-v+1/6,z-w+1/6)
        +corner(i+d,j+e,k+f,x-d+1/3,y-e+1/3,z-f+1/3)+corner(i+1,j+1,k+1,x-.5,y-.5,z-.5));
    }
    function fbm(x,y,z,f,n,g=.51,offset=0) {
      x=x*f+offset;y=y*f-offset*.7;z=z*f+offset*.3;
      let value=0, amp=1;
      for (let j=0;j<n;j++){
        value+=amp*noise(x,y,z);amp*=g;
        const tx=x, ty=y;
        x=1.649*y+1.236*z+17.1;y=2.061*tx-2.37;z=1.649*z-1.236*ty+8.23;
      }
      return value;
    }
    return {noise,fbm};
  }
  function sphere(w,visit) {
    const h=w/2, sx=new Float64Array(w),sz=new Float64Array(w);
    for(let i=0;i<w;i++){const a=tau*(i+.5)/w;sx[i]=Math.sin(a);sz[i]=Math.cos(a);}
    for(let j=0;j<h;j++){
      const t=Math.PI*(j+.5)/h,y=Math.cos(t),rad=Math.sin(t);
      for(let i=0;i<w;i++)visit(j*w+i,sx[i]*rad,y,sz[i]*rad,i,j);
    }
  }
  function arrays(w,n) {return Array.from({length:n},()=>new Float32Array(w*w/2));}
  // Spherical area quantile. The same field survives every coastline adjustment.
  function level(data,w,fraction) {
    if(fraction<=0) return -10;
    if(fraction>=1) return 10;
    const bins=new Float64Array(8192);
    let total=0;
    for(let y=0;y<w/2;y++){
      const weight=Math.sin(tau*(y+.5)/w);
      total+=w*weight;
      for(let i=y*w;i<(y+1)*w;i++) bins[Math.max(0,Math.min(8191,4096+Math.floor(data[i]*2048)))]+=weight;
    }
    let target=fraction*total;
    for(let i=0;i<8192;i++) if((target-=bins[i])<=0) return (i-4096)/2048;
    return 0;
  }
  Object.assign(Meridian,{tau,random,clamp,smooth,mix,byte,field,sphere,arrays,level});
})();
