#version 300 es
precision highp float;
precision highp sampler2D;
out vec4 frag;
uniform vec2 size;
uniform float radius;
uniform mat3 toLocal;
uniform vec3 sun, tint, irradiance;
uniform float air, drift, lights, seconds, relief, cloudTint;
uniform bool isGas, isHot, hasRings;
uniform vec4 ring;
uniform vec3 axis, jets;
uniform vec4 storms[5];
uniform sampler2D dayMap, dataMap, specialMap, ringMap, flowMap;
uniform sampler2D emissiveMap, glossMap;
uniform vec3 accent;
uniform int archetype;
uniform float energy, exposure;
const float PI=3.14159265359, TAU=6.28318530718;
const vec3 V=vec3(0,0,1);
float sat(float v){return clamp(v,0.,1.);}
vec3 srgb(vec3 x){
  x=max(x,0.);
  return mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(vec3(.0031308),x));
}
vec2 uvOf(vec3 n){
  return vec2(atan(n.x,n.z)/TAU,acos(clamp(n.y,-1.,1.))/PI);
}
vec2 grad(vec2 d){
  d.x-=round(d.x);
  return clamp(d,vec2(-.08),vec2(.08));
}
vec4 readMap(sampler2D tex,vec2 p){
  return textureGrad(tex,p,grad(dFdx(p)),grad(dFdy(p)));
}
float hash(vec3 p){
  p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float noise(vec3 p){
  vec3 c=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec3 x=vec3(1,0,0),y=vec3(0,1,0),z=vec3(0,0,1);
  return mix(mix(mix(hash(c),hash(c+x),f.x),mix(hash(c+y),hash(c+y+x),f.x),f.y),
    mix(mix(hash(c+z),hash(c+z+x),f.x),mix(hash(c+y+z),hash(c+x+y+z),f.x),f.y),f.z);
}
float jet(float y){
  return jets.x*(.24+.0132*jets.y*sin(y*jets.z*PI*.5+.8))/360.;
}
vec3 streamAt(vec2 uv,float velocity,float localSpeed){
  // The jet core is transported continuously around the globe. Only the
  // shearing residual cross-fades to bound the stretching of small eddies.
  float p=mod(seconds+6.,12.)-6.;
  float q=p-sign(p)*6.;
  float carrier=velocity*seconds;
  float shear=localSpeed-velocity;
  vec3 a=readMap(flowMap,uv-vec2(carrier+shear*p,0)).rgb;
  vec3 b=readMap(flowMap,uv-vec2(carrier+shear*q,0)).rgb;
  return mix(a,b,smoothstep(0.,6.,abs(p)));
}
vec3 gasColour(vec2 uv,vec3 n){
  float localSpeed=jet(n.y);
  float east=jets.x*(.24+.0132*jets.y)/360.;
  float west=jets.x*(.24-.0132*jets.y)/360.;
  float blend=.5+.5*sin(n.y*jets.z*PI*.5+.8);
  vec3 col=mix(streamAt(uv,west,localSpeed),streamAt(uv,east,localSpeed),blend);
  for(int i=0;i<5;i++){
    vec4 s=storms[i];
    vec2 delta=uv-s.xy;
    delta.x-=jet(cos(PI*s.y))*seconds;
    delta.x-=round(delta.x);
    float aspect=1.13*sin(PI*s.y);
    vec2 local=delta*vec2(aspect,1.);
    float d=length(local)/s.z;
    if(d>1.3) continue;
    float clock=seconds*s.w*jets.x*.625;
    float angle=clock-.67*sin(clock*.81)*smoothstep(.15,1.2,d);
    float sn=sin(angle),cs=cos(angle);
    vec2 xy=mat2(cs,sn,-sn,cs)*local;
    vec2 source=s.xy+xy/vec2(aspect,1.);
    float lod=clamp(log2( float(textureSize(dayMap,0).x)/(TAU*radius) ),0.,7.);
    float density=textureLod(specialMap,source,lod).r;
    // The exported day already includes the still storm. Recover its
    // premultiplied contribution without extracting or shifting the background.
    vec3 vortex=textureLod(dayMap,source,lod).rgb;
    vec3 under=textureLod(flowMap,source,lod).rgb;
    col=max(vec3(0),vortex+(col-under)*(1.-density));
  }
  return col;
}
vec4 ringAt(float r){
  float t=(r-ring.x)/(ring.y-ring.x);
  if(t<0. || t>1.)return vec4(0);
  return textureLod(ringMap,vec2(t,.5),max(0.,log2(2048./(radius*(ring.y-ring.x)))));
}
float ringShadow(vec3 n){
  float ln=dot(sun,axis);
  if(!hasRings||abs(ln)<.001)return 1.;
  float dist=-dot(n,axis)/ln;
  if(dist<0.)return 1.;
  float a=ringAt(length(n+dist*sun)).a;
  return 1.-.86*a;
}
vec3 planet(vec3 N){
  vec3 local=toLocal*N;
  vec2 uv=uvOf(local);
  vec4 data=readMap(dataMap,uv);
  vec3 albedo=isGas?gasColour(uv,local):readMap(dayMap,uv).rgb;
  // Screen-space height gradient in the tangent frame.
  vec3 dx=dFdx(N),dy=dFdy(N),r1=cross(dy,N),r2=cross(N,dx);
  float det=dot(dx,r1);
  vec3 g=(dFdx(data.r)*r1+dFdy(data.r)*r2)*sign(det)/max(abs(det),1.e-9);
  vec3 normal=normalize(N-clamp(g*.16,-6.,6.)*relief*.022);
  float ndl=dot(normal,sun),direct=sat(ndl);
  float day=smoothstep(-.10,.10,ndl);
  vec3 L=toLocal*sun;
  vec3 E=normalize(vec3(local.z+1.e-6,0,-local.x)),U=cross(local,E);
  vec2 shadow=vec2(dot(E,L)/max(.2,length(local.xz)),-dot(U,L)*2.)*(.0008/max(.19,ndl));
  float cloud=readMap(dataMap,uv-vec2(drift,0)+shadow).a;
  float incident=smoothstep(-.18,.18,ndl)*(.18+1.08*sqrt(direct));
  float shade=ringShadow(N);
  vec3 col=albedo*(.013+incident*(.69+.38*incident)*shade)*(1.-.46*cloud);
  vec3 halfway=normalize(sun+V+vec3(0,0,1.e-6));
  float rough=mix(.17,.72,data.g);
  float spec=.72*(1.-data.g);
  float gloss=pow(sat(dot(normal,halfway)),exp2(mix(9.,3.2,rough)));
  gloss*=spec*mix(.72,.16,rough)*day;
  float fresnel=pow(1.-sat(normal.z),4.)*spec*.12*day;
  col+=(gloss+fresnel)*vec3(.78,.86,.90)*shade;
  col*=mix(vec3(1.),irradiance,day);
  float night=1.-smoothstep(-.28,.035,ndl);
  if(lights>0. && !isGas){
    float threshold=mix(.89,.018,sqrt(lights));
    float source=sat((data.b-threshold)/max(.01,1.-threshold));
    float districts=textureLod(dataMap,uv,2.).b*.56+textureLod(dataMap,uv,3.8).b*.44;
    source*=mix(.085,1.,noise(local*393.+3.6)); source+=.05*data.b;
    col+=night*pow(lights,.58)*(vec3(1.,.345,.061)*pow(source,1.24)*2.28+vec3(.41,.107,.011)*districts*districts);
  }
  if(isHot)col+=vec3(1.,.133,.008)*readMap(specialMap,uv).r*(.58+1.5*night);
  if(archetype!=0){
    float glow=readMap(emissiveMap,uv).r;
    float blur=textureLod(emissiveMap,uv,2.7).r;
    float metallic=readMap(glossMap,uv).r;
    float gleam=pow(sat(dot(normal,halfway)),57.);
    col+=metallic*shade*day*(.078+gleam)*vec3(.87,.93,1.)*irradiance;
    if(archetype==1){
      col+=accent*energy*(glow*.56+blur*.13)*(.15+.85*night)*sqrt(lights);
    }else if(archetype==2){
      float magma=glow*glow;
      col+=energy*(accent*(2.45*magma+.49*blur)+vec3(1.,.43,.04)*magma*magma*.87);
    }else if(archetype==3){
      col+=accent*glow*energy*(.24+.19*night);
    }else if(archetype==4){
      float iridescence=sin(local.x*14.+local.z*26.+local.y*31.+normal.z*9.);
      col+=metallic*energy*day*(accent*.34+vec3(.45,.11,.73)*(.45+.44*iridescence))*(.51+gleam*3.);
      col+=accent*energy*glow*.32;
    }else if(archetype==5){
      float pulse=.80+.20*sin(seconds*1.1+local.y*19.+local.x*17.+4.*noise(local*14.));
      vec3 colour=mix(accent,accent.brg,.56*data.g);
      col+=colour*energy*(glow*glow*1.65+.24*blur+.16*glow)*(.09+night*.97)*pulse;
    }else if(archetype==6){
      float activeDrive=1.-smoothstep(.13,.165,abs(local.y));
      float cycle=.5+.5*cos(TAU*24.*uv.x-seconds*1.3);
      float core=activeDrive*smoothstep(.83,.94,cycle);
      col+=accent*energy*(glow*(.66+.8*core)+blur*.19);
      col+=accent*energy*core*.32*(1.-smoothstep(.004,.042,abs(local.y)));
    }else if(archetype==7){
      float fade=.52+.29*sin(seconds*1.3+local.y*23.)+.19*sin(seconds*4.+local.x*33.);
      col+=accent*energy*(glow+.11*blur)*fade*(.04+night)*2.1*sqrt(lights);
    }else if(archetype==8){
      // Weak external illumination and a cool, diffuse layer of ice over hot vents.
      col*=exposure;
      col+=albedo*vec3(.054,.092,.17)*(.56+.44*N.z);
      col+=energy*(accent*(1.9*glow*glow+.41*blur)+vec3(.61,.13,.025)*glow);
    }
  }
  float limb=1.-sat(N.z),rim=pow(limb,3.1),haze=limb*limb;
  float rimDay=smoothstep(-.38,.42,dot(N,sun)),dusk=exp(-abs(ndl+.023)*9.);
  col*=1.-rim*air*.18;
  col+=tint*air*(.065+.94*rimDay)*(.68*rim+.25*haze)*irradiance;
  col+=vec3(.37,.45,.58)*haze*haze*haze*air*rimDay*irradiance;
  col+=vec3(.045,.073,.12)*dusk*(.25+.75*haze)*air;
  if(air>.64)col=mix(col,tint*(.08+incident*.94)*shade*irradiance,pow((air-.64)/.36,1.7)*.91);
  return col;
}
void main(){
  vec2 p=(gl_FragCoord.xy-.5*size)/radius;
  float d=length(p),aa=.66/radius;
  float z=sqrt(max(0.,1.-d*d));
  float alpha=1.-smoothstep(1.-aa,1.+aa,d);
  vec3 normal=normalize(vec3(p,z));
  vec3 col=vec3(0);
  if(alpha>0.){
    if(archetype==2 && d>.929){
      float crack=textureLod(emissiveMap,uvOf(toLocal*normal),1.6).r;
      alpha*=1.-smoothstep(1.-crack*.052-aa,1.-crack*.052+aa,d);
    }
    col=planet(normal)*alpha;
  }
  float depth=alpha>.5?z:-3.9;
  if(d<1.005+aa && !isGas){
    vec3 nc=normalize(vec3(p,sqrt(max(0.,1.005*1.005-d*d))));
    vec2 cuv=uvOf(toLocal*nc)-vec2(drift,0.);
    float cloud=.82*pow(readMap(dataMap,cuv).a,1.48);
    float dotL=dot(nc,sun),day=smoothstep(-.16,.14,dotL);
    float lit=mix(.055,.48+.52*sat(dotL),day);
    vec3 cloudColour=mix(vec3(.72,.79,.82),tint,cloudTint);
    if(archetype==3)cloudColour=mix(vec3(.64,.55,.21),tint,.74);
    if(archetype==8)cloudColour*=max(.05,exposure);
    vec3 colour=mix(vec3(.0018,.004,.012),cloudColour*lit*ringShadow(nc)*irradiance,day);
    float opacity=sat(cloud*mix(.69,.88,1.-nc.z))*(1.-smoothstep(1.005-aa,1.005+aa,d));
    col=mix(col,colour,opacity);alpha+=opacity*(1.-alpha);
  }
  if(d>.98 && air>0. && d<1.14) {
    float h=max(0.,d-1.), lit=smoothstep(-.32,.53,dot(p,sun.xy)+.12*sun.z);
    vec3 halo=tint*(1.9*exp(-h*109.)+.29*exp(-h*51.)+.036*exp(-h*19.));
    halo+=mix(vec3(.28,.61,.74),tint,cloudTint)*exp(-h*192.);
    halo*=air*(.085+1.24*lit)*(1.-smoothstep(1.09,1.135,d))*smoothstep(.98,1.,d);
    halo*=mix(vec3(1.),irradiance,lit);
    if(archetype==8)halo*=max(.07,exposure);
    col+=halo;alpha=max(alpha,min(1.,pow(max(halo.r,max(halo.g,halo.b)),.42)));
  }
  if(hasRings && abs(axis.z)>.0001){
    float rz=-dot(p,axis.xy)/axis.z;
    vec3 hit=vec3(p,rz);
    vec4 ringPixel=ringAt(length(hit));
    if(ringPixel.a>0. && (d>1. || rz>z)) {
      float dist=max(0.,-dot(hit,sun));
      float shade=mix(.104,1.,smoothstep(.95,1.035,length(hit+sun*dist)));
      float illum=(.40+.84*pow(abs(dot(axis,sun)),.6))*shade;
      vec3 rgb=ringPixel.rgb*illum*irradiance;
      col=mix(col,rgb,ringPixel.a);
      alpha+=ringPixel.a*(1.-alpha);
      if(ringPixel.a>.56)depth=rz;
    }
  }
  gl_FragDepth=.5-depth*.125;
  frag=vec4(srgb(col/max(alpha,.00001)),alpha);
}
