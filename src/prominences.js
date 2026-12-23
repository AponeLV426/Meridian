'use strict';
(() => {
  const M=Meridian;
  const vertex=`#version 300 es
  precision highp float;
  layout(location=0) in vec3 anchor;
  layout(location=1) in vec3 tangent;
  layout(location=2) in vec4 shape;
  layout(location=3) in vec2 variation;
  layout(location=4) in vec2 filament;
  uniform vec2 size,centre;
  uniform mat3 toLocal;
  uniform float radius,flowTime,shear,arcs,height,segments;
  out float edge,uv,light,band,mist;
  out vec3 pos;
  const float PI=3.14159265359;
  vec3 curve(float s,float strand,float flicker){
    float angle=(s-.5)*PI;
    float arch=max(0.,cos(angle));
    float phase=shape.z+flowTime*.67;
    float off=variation.y+filament.x;
    vec3 side=cross(anchor,tangent);
    float w=(.6+shape.x*5.)*(.44+.56*height);
    float span=(.036+shape.x*1.68)*w*(1.+.21*strand);
    float tail=pow(arch,.72);
    float bend=sin(s*7.+phase)+.28*sin(s*15.-phase)+.124*sin(s*31.+phase);
    float ripple=sin(s*14.+phase*2.+off)+.37*sin(s*33.-phase+off)+.19*sin(s*63.+phase*2.-off);
    float rise=(.021+height*(.055+.414*shape.w))*tail*(1.+.28*strand)*(.75+.41*flicker);
    float a=sin(angle)*span+rise*(.074*bend+.29*variation.x+.036*ripple);
    float b=span*strand*.29+rise*(variation.x+.13*sin(phase+s*5.+off)+.039*ripple);
    vec3 d=normalize(anchor+tangent*a+side*b);
    float k=-shear*d.y*d.y,c=cos(k),v=sin(k);
    d=vec3(c*d.x+v*d.z,d.y,c*d.z-v*d.x);
    return transpose(toLocal)*d*(.994+rise*(1.+.053*bend+.025*ripple+.020*sin(phase*3.+s*23.+off)));
  }
  void main(){
    float t=float(gl_VertexID/2)/segments;
    float x=(gl_VertexID%2)==0?-1.:1.;
    float strand=variation.y;
    if(shape.y*.91>arcs+.05){gl_Position=vec4(3.,3.,1.,1.);return;}
    float cycle=shape.z*2.7+flowTime*(.44+.31*shape.w);
    float flicker=.5+.5*sin(cycle);
    vec3 v=curve(t,strand,flicker);
    vec3 a=curve(clamp(t-.026,0.,1.),strand,flicker);
    vec3 b=curve(clamp(t+.026,0.,1.),strand,flicker);
    vec2 delta=b.xy-a.xy;
    vec2 normal=vec2(-delta.y,delta.x)/max(.000001,length(delta));
    float thick=1.-.52*abs(strand);
    mist=step(1.5,filament.y);
    float width=max(1.08,radius*mix(.007,.015,shape.w)*thick*(.82+.37*sin(PI*t)))*filament.y;
    pos=v+vec3(normal*width*x/radius,0.);
    edge=x;uv=t;band=cycle+strand*2.7+filament.x;
    light=smoothstep(-.05,.17,arcs-shape.y*.91)*(.34+.68*flicker)*thick*min(1.,radius*.012);
    gl_Position=vec4((centre+pos.xy*radius)/size*2.-1.,0.,1.);
  }`;
  const fragment=`#version 300 es
  precision highp float;
  in float edge,uv,light,band,mist;
  in vec3 pos;
  uniform vec3 tint;
  uniform float boost,arcs;
  out vec4 frag;
  void main(){
    float d=dot(pos.xy,pos.xy);
    if(pos.z<0.&&d<1.||dot(pos,pos)<.997)discard;
    float strand=exp(-edge*edge*5.)*mix(.28,.11,mist)+.62*(1.-mist)*exp(-edge*edge*35.);
    float spark=pow(.5+.5*sin(19.*uv-band*4.),3.);
    float envelope=.43+.53*spark+.21*sin(uv*43.+band*1.3)+.11*sin(uv*87.-band*.9);
    float opacity=light*strand*max(0.,envelope)*arcs*(.11+1.06*smoothstep(.71,1.08,d));
    vec3 colour=mix(tint*tint,tint,.49)+vec3(.12,.088,.025)*spark;
    frag=vec4(colour*opacity*boost,smoothstep(0.,1.,opacity)*.95);
  }`;
  function prominences(gl,program){
    const p=program(vertex,fragment);
    const buffer=gl.createBuffer(),vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    const fields=[[0,3,0],[1,3,3],[2,4,6],[3,2,10],[4,2,12]];
    for(const [index,count,off] of fields){
      gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,count,gl.FLOAT,false,56,off*4);
      gl.vertexAttribDivisor(index,1);
    }
    gl.bindVertexArray(null);
    function attributes(regions){
      const data=[];
      for(const a of regions){
        const rand=M.random(Math.round(a.phase*1e8)),count=5+Math.round(a.altitude*8);
        for(let i=0;i<count;i++){
          const d=i===0?0:(rand()+rand()-1)*1.12;
          data.push(...a.centre,...a.tangent,a.size,a.strength,a.phase,a.altitude,a.lean,d,
            (rand()-.5)*3.3,i<2?3.1:.63+rand()*.78);
        }
      }
      return new Float32Array(data);
    }
    function draw(scene,d,common){
      if(!d.recipe.arcs||d.radius<7)return;
      gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,d.curves,gl.DYNAMIC_DRAW);
      gl.useProgram(p.id);common(p,scene,d);
      const n=d.radius<95?25:58;
      gl.uniform2f(p.loc('size'),scene.width,scene.height);
      p.f('segments',n);p.f('height',d.recipe.loopHeight/100);p.f('arcs',d.recipe.arcs/100);
      gl.blendFuncSeparate(gl.ONE,gl.ONE,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(n+1)*2,d.curves.length/14);
      gl.bindVertexArray(null);
    }
    return {draw,attributes};
  }
  M.prominences=prominences;
})();
