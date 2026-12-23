'use strict';
(() => {
  const M=Meridian,rad=Math.PI/180;
  const vertex=`#version 300 es
  void main() {
    vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(p*2.-1.,0.,1.);
  }`;
  function renderer(canvas){
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:false,preserveDrawingBuffer:true});
    if(!gl)throw Error('WebGL 2 is unavailable. Enable hardware acceleration or try a current Chrome or Edge browser.');
    const program=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
    }
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,document.querySelector('#shader').textContent.trim());
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const locations={},textures=[];
    const loc=k=>locations[k]??=gl.getUniformLocation(program,k);
    const f=(k,v)=>gl.uniform1f(loc(k),v),flag=(k,v)=>gl.uniform1i(loc(k),+v);
    const ext=gl.getExtension('EXT_texture_filter_anisotropic');
    const slots=['dayMap','dataMap','specialMap','ringMap','flowMap','emissiveMap','glossMap'];
    const objects=M.objects(gl);
    function upload(i,w,h,b,type) {
      // SRGB8 alone is not mipmap-renderable on every WebGL 2 driver.
      if(type===gl.SRGB8){
        const opaque=new Uint8Array(w*h*4);
        for(let j=0;j<w*h;j++){
          opaque[j*4]=b[j*3];opaque[j*4+1]=b[j*3+1];opaque[j*4+2]=b[j*3+2];opaque[j*4+3]=255;
        }
        b=opaque;type=gl.SRGB8_ALPHA8;
      }
      gl.activeTexture(gl.TEXTURE0+i);
      const tex=textures[i]??=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
      gl.texImage2D(gl.TEXTURE_2D,0,type,w,h,0,type===gl.R8?gl.RED:type===gl.SRGB8?gl.RGB:gl.RGBA,gl.UNSIGNED_BYTE,b);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,i===3?gl.CLAMP_TO_EDGE:gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,2);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(loc(slots[i]),i);
    }
    let ringKey='',maps=null,stellar;
    function setMaps(m){
      const w=m.width,h=w/2;
      maps=m;
      if(m.stellar){
        stellar??=M.starRenderer(gl,vertex);
        stellar.setMaps(m);ringKey='';
        return;
      }
      gl.useProgram(program);
      upload(0,w,h,m.day,gl.SRGB8);
      upload(1,w,h,M.packed(m),gl.RGBA8);
      upload(2,w,h,m.vortices||m.heat,gl.R8);
      if(m.flowBase)upload(4,w,h,m.flowBase,gl.SRGB8);
      else upload(4,1,1,new Uint8Array(3),gl.SRGB8);
      for(const [index,bytes] of [[5,m.emission],[6,m.reflect]]){
        if(bytes)upload(index,w,h,bytes,gl.R8);
        else upload(index,1,1,new Uint8Array(1),gl.R8);
      }
    }
    function draw(r,time=0,zoom=1,diameter=0){
      if(!maps)return;
      if(maps.stellar){
        if(M.isStar(r))stellar.draw(r,time,zoom,diameter);
        return;
      }
      if(M.isStar(r))return;
      const key=[r.material,r.style,r.opacity,r.ringSeed].join();
      if(ringKey!==key){ringKey=key;upload(3,2048,1,M.ringStrip(r),gl.SRGB8_ALPHA8);}
      const w=canvas.width,h=canvas.height;
      gl.viewport(0,0,w,h);gl.uniform2f(loc('size'),w,h);
      const tilt=(r.latitude+(r.rings?r.tilt*(1-Math.abs(r.latitude)/90):0))*rad,roll=r.rings?r.roll*rad:0;
      const c=Math.cos(tilt),s=Math.sin(tilt),a=Math.cos(roll),b=Math.sin(roll);
      const lon=(r.longitude-r.spin*time)*rad,u=Math.cos(lon),v=Math.sin(lon);
      // Camera +Z sees local +Z at u=0. Top is +Y, right is local +X.
      const rotate=(x,y,z)=>[x*u+(-y*s+z*c)*v,y*c+z*s,(-y*s+z*c)*u-x*v];
      const basis=[...rotate(a,-b,0),...rotate(b,a,0),...rotate(0,0,1)];
      gl.uniformMatrix3fv(loc('toLocal'),false,basis);
      gl.uniform3f(loc('axis'),-b*c,a*c,s);
      const width=r.rings?Math.max(1.09,r.outer*Math.hypot(a,b*s)):1;
      const height=r.rings?Math.max(1.09,r.outer*Math.hypot(b,a*s)):1;
      const debris=r.preset==='shattered'&&r.debris>0;
      const R=diameter?diameter/2:Math.min(w/Math.max(width,debris?1.39:1),h/Math.max(height,debris?1.13:1))*.415*zoom;
      f('radius',R);
      const elevation=r.elevation*rad,light=r.light*rad;
      const sun=[Math.sin(light)*Math.cos(elevation),Math.sin(elevation),Math.cos(light)*Math.cos(elevation)];
      gl.uniform3fv(loc('sun'),sun);
      const source=r.previewTint?.map(n=>n/255),luminance=source?Math.max(.22,source[0]*.3+source[1]*.55+source[2]*.15):1;
      const irradiance=source?source.map(n=>.22+.78*Math.min(2.35,n*n/luminance)):[1,1,1];
      gl.uniform3fv(loc('irradiance'),irradiance);
      const rgb=r.tint.slice(1).match(/../g).map(x=>(parseInt(x,16)/255)**2.2);
      gl.uniform3fv(loc('tint'),rgb);
      const accent=(r.accent||'#ffffff').slice(1).match(/../g).map(x=>(parseInt(x,16)/255)**2.2);
      gl.uniform3fv(loc('accent'),accent);
      gl.uniform1i(loc('archetype'),Object.keys(M.traits).indexOf(r.preset)+1);
      f('energy',(r.power||0)/100);
      f('exposure',1-M.influence(r)*(1-(r.starlight??100)/100));
      flag('isGas',M.gas(r));flag('isHot',!M.gas(r)&&(r.volcanism>0||r.liquid==='lava'));
      flag('hasRings',r.rings);f('seconds',time);f('lights',r.cities);
      f('drift',time*r.cloudSpeed/360);f('air',r.haze/100);
      f('cloudTint',M.clamp((r.haze-60)/40)*.91);
      f('relief',M.kind(r)==='rock'?.92:M.kind(r)==='ice'?.46:.12);
      gl.uniform4f(loc('ring'),r.inner,r.outer,0,0);
      gl.uniform3f(loc('jets'),r.wind,r.shear,r.bands);
      gl.uniform4fv(loc('storms[0]'),(maps.stormList||M.stormList(r)).flat());
      if(debris||r.preset==='crystal'){
        gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(debris||r.preset==='crystal'){
        objects.draw(r,maps,w,h,R,time,basis,sun,accent,irradiance);
        gl.bindVertexArray(null);gl.useProgram(program);gl.disable(gl.DEPTH_TEST);
      }
    }
    return {setMaps,draw,canvas,get error(){return gl.getError();}};
  }
  Object.assign(M,{renderer});
})();
