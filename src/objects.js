'use strict';
(() => {
  const M=Meridian;
  const vertex=`#version 300 es
    precision highp float;
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 centre;
    layout(location=2) in vec4 orbit;
    layout(location=3) in vec2 material;
    uniform mat3 toLocal;
    uniform vec2 screen;
    uniform float time;
    uniform bool rock;
    out vec3 world;
    out float tone;
    mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    void main(){
      if(rock){
        float phase=centre.x+orbit.x*time;
        vec3 start=vec3(cos(phase)*centre.y,0,sin(phase)*centre.y);
        start.yz=turn(orbit.y)*start.yz;
        start.xy=turn(orbit.z)*start.xy;
        vec3 p=position;
        p.xy=turn(time*orbit.w)*p.xy;
        p.xz=turn(time*orbit.w*.64)*p.xz;
        world=start+p;
      }else world=transpose(toLocal)*(centre+position);
      tone=material.x;
      gl_Position=vec4(world.xy*screen,-world.z*.25,1.);
    }`;
  const fragment=`#version 300 es
    precision highp float;
    in vec3 world;
    in float tone;
    uniform vec3 light,accent,irradiance;
    uniform bool rock;
    uniform float power;
    out vec4 colour;
    void main(){
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      float dotL=dot(n,light);
      vec3 H=normalize(light+vec3(0,0,1.00001));
      float visibility=smoothstep(.935,1.03,length(world-light*min(0.,dot(world,light))));
      float shine=pow(max(0.,dot(n,H)),16.);
      vec3 rgb;
      if(rock){
        rgb=mix(vec3(.115,.087,.082),vec3(.39,.29,.21),tone)*(.19+max(0.,dotL)*visibility)*irradiance;
        rgb+=accent*power*.37*pow(max(0.,dot(n,-normalize(world))),2.);
      }else{
        float k=max(0.,dotL)*visibility;
        vec3 hue=mix(vec3(.21,.055,.49),accent,tone*.85);
        float edge=pow(1.-abs(n.z),2.);
        rgb=(hue*(.035+.08*power+.77*k+.27*edge)+power*vec3(.88,.96,1.)*(2.41*shine+.20*edge)*visibility)*irradiance;
        rgb+=hue*.12*max(0.,dot(-n,light))*visibility;
      }
      colour=vec4(pow(max(vec3(0),rgb),vec3(.4545)),1.);
    }`;
  const mul=(a,s)=>a.map(v=>v*s);
  const add=(a,b)=>a.map((v,i)=>v+b[i]);
  const unit=a=>mul(a,1/Math.hypot(...a));
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  function mesh(record){
    const buf=[];
    for(const obj of record.items){
      const rock=record.type==='orbital-fragments',rand=M.random(obj.seed),size=obj.size;
      const orbit=rock?[obj.rate,obj.incline,obj.roll,obj.tumble]:[0,0,0,0];
      const origin=rock?[obj.angle,obj.radius,0]:mul(obj.normal,.988);
      function tri(a,b,c,tone){
        for(const v of [a,b,c])buf.push(...v,...origin,...orbit,tone,0);
      }
      if(rock){
        const top=[0,size*.95,0],bottom=[0,-size*.71,0],mid=[];
        for(let i=0;i<7;i++){
          const a=i/7*M.tau,j=size*(.52+.67*rand());
          mid.push([j*Math.cos(a),size*(rand()-.5)*.65,j*Math.sin(a)*.74]);
        }
        for(let i=0;i<7;i++){
          tri(mid[i],mid[(i+1)%7],top,rand());tri(mid[i],mid[(i+1)%7],bottom,rand());
        }
      }else{
        const n=obj.normal,axis=Math.abs(n[1])<.9?[0,1,0]:[1,0,0];
        const e=unit(cross(n,axis)),u=cross(n,e);
        for(let k=0;k<4;k++){
          const a=k*M.tau/3+rand(),tilt=k?.37+rand()*.52:rand()*.25;
          const tangent=add(mul(e,Math.cos(a)),mul(u,Math.sin(a)));
          const d=unit(add(n,mul(tangent,tilt))),v=unit(cross(d,e)),h=cross(v,d);
          const length=size*(k===0?1:.41+.44*rand()),w=length*(.19+.13*rand());
          const offset=mul(tangent,k?size*.063:0),tip=add(offset,mul(d,length)),base=[],neck=[];
          for(let j=0;j<6;j++){
            const angle=j*M.tau/6+a;
            const radial=add(mul(v,w*Math.cos(angle)),mul(h,w*Math.sin(angle)));
            base.push(add(offset,radial));neck.push(add(add(offset,mul(d,length*.66)),mul(radial,.81)));
          }
          for(let j=0;j<6;j++){
            const q=(j+1)%6,tone=.18+.82*rand();
            tri(base[j],base[q],neck[q],tone);tri(base[j],neck[q],neck[j],tone);tri(neck[j],neck[q],tip,rand());
          }
        }
      }
    }
    return new Float32Array(buf);
  }
  function objects(gl){
    const prog=gl.createProgram(),vao=gl.createVertexArray(),buffer=gl.createBuffer();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog,s);
    }
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    let at=0,stamp='',count=0,last;
    [3,3,4,2].forEach((n,j)=>{gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,n,gl.FLOAT,false,48,at);at+=4*n;});
    gl.bindVertexArray(null);
    const loc=k=>gl.getUniformLocation(prog,k);
    function draw(r,maps,w,h,radius,time,basis,sun,accent,irradiance){
      const key=[r.preset,r.seed,r.extent,r.debris,M.influence(r)].join();
      if(last!==maps||key!==stamp){
        const data=mesh(M.geometry(r,maps));count=data.length/12;stamp=key;last=maps;
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      }
      gl.useProgram(prog);gl.bindVertexArray(vao);
      gl.uniform2f(loc('screen'),2*radius/w,2*radius/h);gl.uniformMatrix3fv(loc('toLocal'),false,basis);
      gl.uniform1i(loc('rock'),+(r.preset==='shattered'));gl.uniform1f(loc('time'),time);
      gl.uniform3fv(loc('light'),sun);gl.uniform3fv(loc('accent'),accent);
      gl.uniform3fv(loc('irradiance'),irradiance);
      gl.uniform1f(loc('power'),r.power/100);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
    return {draw};
  }
  Object.assign(M,{objects});
})();
