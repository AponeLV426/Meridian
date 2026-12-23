'use strict';
(() => {
  const M=Meridian,rad=Math.PI/180;
  const blur=`#version 300 es
    precision highp float;
    uniform vec2 size,stepUV;
    uniform sampler2D source;
    out vec4 frag;
    void main(){
      vec2 uv=gl_FragCoord.xy/size;
      vec4 c=texture(source,uv)*.227027;
      c+=(texture(source,uv+1.3846*stepUV)+texture(source,uv-1.3846*stepUV))*.316216;
      c+=(texture(source,uv+3.2308*stepUV)+texture(source,uv-3.2308*stepUV))*.070270;
      frag=c;
    }`;
  const resolve=`#version 300 es
    precision highp float;
    uniform vec2 size;
    uniform bool framed;
    uniform sampler2D source,glow;
    out vec4 frag;
    void main(){
      vec2 uv=gl_FragCoord.xy/size;
      vec4 v=texture(source,uv),b=texture(glow,uv);
      vec3 halo=b.rgb*b.rgb*.085+b.rgb*.16*(1.-v.a);
      vec3 rgb=min(vec3(1.),v.rgb+halo);
      float a=max(v.a,max(rgb.r,max(rgb.g,rgb.b)));
      vec2 edge=min(gl_FragCoord.xy,size-gl_FragCoord.xy);
      float cover=framed?smoothstep(.5,max(1.5,min(size.x,size.y)*.038),min(edge.x,edge.y)):1.;
      frag=a*cover>.001?vec4(rgb/a,a*cover):vec4(0.);
    }`;
  function basis(r,time){
    const phi=(r.longitude-r.spin*time)*rad,theta=r.latitude*rad,roll=r.roll*rad;
    const c=Math.cos(theta),s=Math.sin(theta),a=Math.cos(roll),b=Math.sin(roll),u=Math.cos(phi),v=Math.sin(phi);
    const rotate=(x,y,z)=>[x*u+(-y*s+z*c)*v,y*c+z*s,(-y*s+z*c)*u-x*v];
    const matrix=[...rotate(a,-b,0),...rotate(b,a,0),...rotate(0,0,1)];
    const phase=time*M.tau/r.period;
    const ob=r.obliquity*rad;
    const pole=[Math.sin(ob)*Math.cos(phase),Math.cos(ob),Math.sin(ob)*Math.sin(phase)];
    const dot=i=>matrix[i]*pole[0]+matrix[i+1]*pole[1]+matrix[i+2]*pole[2];
    return {matrix,axis:[-b*c,a*c,s],pole:[dot(0),dot(3),dot(6)],phase};
  }
  const limits=r=>Math.max(1.47+.47*r.reach/100,r.disc>0?2.91:0,r.beams>0?3.56:0);
  function room(r){
    return Math.max(1.38+.29*r.reach/100,r.disc>0?2.85:0,r.beams>0?3.16:0,r.arcs>0?1.13+.47*r.loopHeight/100:0);
  }
  // Constant projection through an orbit. Order by line-of-sight position
  // so either disc can hide the other during an eclipse.
  function layout(r,time,zoom,diameter,w,h){
    const companion=M.companionOf(r);
    const item=(recipe,x,y,radius,slot)=>({recipe,x,y,radius,slot,...basis(recipe,time)});
    if(!companion){
      const size=diameter?diameter/2:Math.min(w,h)*.5*zoom/room(r);
      return [item(r,w/2,h/2,size,0)];
    }
    const a=r.position*rad,b=r.inclination*rad,phase=(r.phase+time*r.orbitSpeed)*rad;
    const x=Math.cos(phase),y=Math.sin(phase)*Math.cos(b),z=Math.sin(phase)*Math.sin(b);
    const co=Math.cos(a),si=Math.sin(a),ratio=r.radiusRatio;
    const u=x*co-y*si,v=x*si+y*co;
    const da=(r.spacing+ratio-1)*.5,db=r.spacing-da;
    const fit=k=>Math.max(room(r)+da*k,room(companion)*ratio+db*k);
    const R=zoom*.5*Math.min(w/fit(Math.hypot(co,si*Math.cos(b))),h/fit(Math.hypot(si,co*Math.cos(b))));
    const primary=item(r,w/2-da*u*R,h/2-da*v*R,R,0);
    companion.longitude+=r.longitude-M.starDefaults.longitude;
    const other=item(companion,w/2+db*u*R,h/2+db*v*R,R*ratio,1);
    return z<0?[other,primary]:[primary,other];
  }
  function starRenderer(gl,vertex){
    function program(vs,fs){
      const id=gl.createProgram();
      for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
        const s=gl.createShader(type);
        gl.shaderSource(s,code);gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(id,s);gl.deleteShader(s);
      }
      gl.linkProgram(id);
      if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id));
      const names=new Map();
      const loc=k=>{if(!names.has(k))names.set(k,gl.getUniformLocation(id,k));return names.get(k);};
      return {id,loc,f:(k,v)=>gl.uniform1f(loc(k),v),i:(k,v)=>gl.uniform1i(loc(k),v)};
    }
    const star=program(vertex,document.getElementById('starShader').textContent.trim());
    const haze=program(vertex,blur),finish=program(vertex,resolve),loops=M.prominences(gl,program);
    const sources=[];
    gl.activeTexture(gl.TEXTURE2);
    const cloud=gl.createTexture(),rand=M.random(713);
    gl.bindTexture(gl.TEXTURE_3D,cloud);
    const noise=Uint8Array.from({length:48**3*3},()=>rand()*256);
    gl.texImage3D(gl.TEXTURE_3D,0,gl.RGB8,48,48,48,0,gl.RGB,gl.UNSIGNED_BYTE,noise);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    function use(slot,tex){
      gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,tex);
    }
    function upload(tex,bytes,w,h,wrap){
      use(0,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,wrap?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(wrap)gl.generateMipmap(gl.TEXTURE_2D);
    }
    function setMaps(m){
      [m,m.companion].forEach((maps,i)=>{
        if(!maps)return;
        const obj=sources[i]??={surface:gl.createTexture(),data:gl.createTexture()};
        const w=maps.width,h=w/2,rgba=new Uint8Array(w*h*4),col=maps.photosphere;
        for(let i=0;i<w*h;i++){
          rgba[4*i]=col[3*i];rgba[4*i+1]=col[3*i+1];rgba[4*i+2]=col[3*i+2];rgba[4*i+3]=255;
        }
        upload(obj.surface,rgba,w,h,true);upload(obj.data,M.starPacked(maps),w,h,true);
        obj.curves=loops.attributes(maps.regions);
      });
    }
    const buffer=()=>({fb:gl.createFramebuffer(),tex:gl.createTexture(),width:0,height:0});
    const full=buffer(),bloomX=buffer(),bloomY=buffer();
    function target(out,w,h){
      gl.bindFramebuffer(gl.FRAMEBUFFER,out.fb);
      if(out.width!==w||out.height!==h){
        upload(out.tex,null,w,h,false);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out.tex,0);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Unable to allocate the star preview.');
        out.width=w;out.height=h;
      }
      gl.viewport(0,0,w,h);
    }
    function common(p,scene,d){
      const r=d.recipe;
      gl.uniform2f(p.loc('centre'),d.x,d.y);
      gl.uniformMatrix3fv(p.loc('toLocal'),false,d.matrix);
      gl.uniform3fv(p.loc('tint'),M.starRGB(r).map(x=>x/255));
      p.f('radius',d.radius);p.f('flowTime',scene.time*r.flow/50);
      p.f('shear',Math.sin(scene.time*r.spin*rad*.55)*r.shear*.0075);
      p.f('boost',r.exposure/100);
    }
    function render(scene,d){
      const r=d.recipe,m=sources[d.slot];
      if(!m)return;
      gl.useProgram(star.id);
      use(0,m.surface);use(1,m.data);
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_3D,cloud);
      star.i('surfaceMap',0);star.i('magneticMap',1);star.i('plasmaNoise',2);
      common(star,scene,d);
      gl.uniform3fv(star.loc('axis'),d.axis);gl.uniform3fv(star.loc('pole'),d.pole);
      star.f('convection',r.flow===0?0:.55+r.flow*.009);
      star.f('contrast',r.contrast/62);
      star.f('pulse',1+r.pulse*.007*Math.sin(d.phase));
      star.f('corona',r.corona/100);star.f('reach',r.reach/100);
      star.f('disc',r.disc/100);star.f('beam',r.beams/100);
      star.f('limit',limits(r));
      star.i('flavour',r.preset==='wolfRayet'?1:['pulsar','magnetar','dwarf'].includes(r.preset)?2:r.preset==='brown'?3:0);
      gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLES,0,3);
      if(r.arcs)loops.draw(scene,{...d,curves:m.curves},common);
    }
    function draw(r,time=0,zoom=1,diameter=0){
      const width=gl.canvas.width,height=gl.canvas.height;
      if(!width||!height)return;
      gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);gl.enable(gl.BLEND);
      target(full,width,height);
      gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      for(const d of layout(r,time,zoom,diameter,width,height))render({width,height,time},d);
      gl.disable(gl.BLEND);
      const w=Math.ceil(width/4),h=Math.ceil(height/4);
      gl.useProgram(haze.id);haze.i('source',0);gl.uniform2f(haze.loc('size'),w,h);
      target(bloomX,w,h);use(0,full.tex);gl.uniform2f(haze.loc('stepUV'),1/w,0);gl.drawArrays(gl.TRIANGLES,0,3);
      target(bloomY,w,h);use(0,bloomX.tex);gl.uniform2f(haze.loc('stepUV'),0,1/h);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);
      gl.useProgram(finish.id);
      gl.uniform2f(finish.loc('size'),width,height);finish.i('source',0);finish.i('glow',1);
      finish.i('framed',+(zoom<=1&&!diameter));
      use(0,full.tex);use(1,bloomY.tex);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    return {draw,setMaps};
  }
  Object.assign(M,{starRenderer,starLayout:layout});
})();
