#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
// All passes accumulate premultiplied light into an off-screen target. A
// single resolve converts back to straight alpha for Meridian's PNG camera.
uniform sampler2D surfaceMap, magneticMap;
uniform sampler3D plasmaNoise;
uniform vec2 centre;
uniform mat3 toLocal;
uniform vec3 tint, axis, pole;
uniform float radius, flowTime, shear, corona, reach, convection, pulse;
uniform float beam, disc, contrast, limit, boost;
uniform int flavour;
out vec4 frag;
const float TAU=6.28318530718;
float sat(float v){return clamp(v,0.,1.);}
float peak(vec3 v){return max(max(v.x,v.y),v.z);}
vec3 field(vec3 p){
  vec3 f=fract(p);
  return textureLod(plasmaNoise,(floor(p)+f*f*(3.-2.*f)+.5)/48.,0.).xyz*2.-1.;
}
vec3 warp(vec3 n){
  float angle=shear*n.y*n.y;
  float c=cos(angle),s=sin(angle);
  return vec3(c*n.x+s*n.z,n.y,c*n.z-s*n.x);
}
vec2 uvOf(vec3 n){return vec2(atan(n.x,n.z)/TAU,acos(clamp(n.y,-1.,1.))/3.14159265359);}
vec2 grad(vec2 d){d.x-=round(d.x);return clamp(d,vec2(-.08),vec2(.08));}
vec3 brighter(vec3 c,float k){
  vec3 light=c*k;
  return light+max(vec3(0.),vec3(peak(light)-1.))*.33;
}
vec4 wind(vec2 p,float d){
  // Sample an expanding shell along the apparent limb. Structure is fixed
  // to rotating magnetic longitudes, with outflow across several scales.
  if(corona<.0001)return vec4(0.);
  vec3 n=warp(toLocal*vec3(p,0.));
  vec3 flow=field(n*6.+d*.9-flowTime*.037);
  float strongWind=flavour==1?1.:0.;
  float t=flowTime*(1.+strongWind*.67);
  vec3 curved=normalize(n+flow*(.016+.08*d)+vec3(-n.z,.06,n.x)*d*(.08+strongWind*.46));
  vec3 cloud=field(curved*14.+flow*.2-vec3(0.,0.,t*.11)+d*4.6);
  vec3 ray=field(curved*56.+flow*.43+cloud*.31+vec3(0.,d*7.-t*.21,0.));
  vec3 fine=field(curved*186.+cloud*.45+vec3(d*14.-t*.5,0.,0.));
  vec4 flux=textureLod(magneticMap,uvOf(curved),.65);
  float bands=flux.a*.68+.13*flow.y+.12*cloud.x+.14*ray.z+.088*fine.y+.19;
  float plumes=sat(.49+flow.z*.31+cloud.z*.28+ray.y*.36+fine.y*.22+.28*flux.b);
  float lengthScale=.38+1.05*reach;
  float outflow=d/lengthScale;
  float envelope=.5+.4*bands+.2*flux.b;
  float diffuse=.28*exp(-outflow*5.2)*envelope+.055*exp(-outflow*2.9);
  float coronaRay=pow(max(0.,bands),2.3)*(.98+strongWind*.62)*exp(-outflow*(9.-3.3*strongWind));
  float plume=pow(plumes,2.1)*(.46+1.9*flux.b)*exp(-outflow*(23.-10.*flux.b));
  float spike=(.32+.46*plumes+.36*fine.x+.23*ray.y)*exp(-outflow*75.);
  float light=(diffuse+coronaRay+plume+max(spike,0.))*corona;
  vec3 fiery=tint*mix(tint,vec3(1.),.26);
  vec3 colour=(fiery*light+tint*(plume*.27+spike*.31)*corona)*pulse;
  if(strongWind>.5)colour+=tint*vec3(.69,.86,1.)*pow(plumes,3.)*exp(-outflow*5.3);
  colour=max(colour,0.)*(1.-smoothstep(.66*limit,limit,d+1.));
  return vec4(colour,sat(peak(colour)*1.13));
}
vec3 photosphere(vec3 local,float mu){
  vec3 p=warp(local);
  float t=flowTime;
  vec3 a=field(p*10.4+vec3(.15*t,.12*t,-.21*t));
  vec3 b=field(p*33.+a*.54+vec3(.39*t,-.24*t,.19*t));
  vec3 n=normalize(p+(a*.012+b*.005)*convection);
  vec2 uv=uvOf(n),dx=grad(dFdx(uv)),dy=grad(dFdy(uv));
  vec4 masks=textureGrad(magneticMap,uv,dx,dy);
  vec3 base=textureGrad(surfaceMap,uv,dx,dy).rgb;
  vec3 grain=field(n*134.+b*.44+vec3(.34*t,-.53*t,.21*t));
  float detail=smoothstep(42.,308.,radius);
  float boil=(grain.x*.067+grain.y*.04+b.z*.03)*detail*contrast;
  float heat=masks.b*(.61+.28*a.x+.32*grain.z);
  float flare=pow(sat(.25+.68*field(p*5.3+vec3(.12*t,0.,.11*t)).y+.23*a.y),3.)*masks.b;
  float depth=flavour==2?.38:.46;
  float limb=1.055-depth*(1.-pow(max(.0001,mu),.64));
  vec3 col=base*limb*(1.+boil+.075*a.z*convection);
  col+=tint*(heat*.13+flare*1.35)*(1.-masks.g);
  col+=mix(tint,vec3(1.),.43)*flare*.58;
  col+=tint*(.08+.28*masks.a)*pow(1.-mu,5.)*corona;
  if(flavour==2)col+=tint*(.012+.13*heat);
  if(flavour==3)col*=.81+.12*b.y;
  return brighter(col,pulse);
}
vec4 accretion(vec2 p,float z,float r){
  if(disc<=0.)return vec4(0.);
  float c=axis.z<0.?-1.:1.;
  float h=-dot(p,axis.xy)*c/max(.028,abs(axis.z));
  vec3 q=vec3(p,h);
  float d=length(q);
  if(d<1.09||d>2.91||(r<1.&&h<z))return vec4(0.);
  vec3 n=toLocal*q;
  float a=atan(n.x,n.z)+d*1.72+flowTime*1.02/pow(d,1.49);
  vec3 ring=vec3(cos(a),sin(a),d);
  vec3 fog=field(ring*vec3(2.,2.,7.)+.6);
  float bands=field(ring*vec3(7.,7.,37.)+fog*.48).r;
  float filaments=field(ring*vec3(11.,11.,104.)+fog*.8).g;
  float plenitude=.49+.24*fog.b+.25*bands+.15*filaments+.08*sin(48.*d+1.8*fog.x);
  float width=smoothstep(1.09,1.31,d)*(1.-smoothstep(1.31,2.86,d));
  float v=sat(width*disc*(.51+1.34*plenitude));
  vec3 col=mix(tint*tint,mix(tint,vec3(1.),.66),sat(2.1-d+plenitude*.51));
  return vec4(col*v*(.75+.48*plenitude),v);
}
vec3 jets(vec2 p,float z,float r){
  if(beam<=0.)return vec3(0.);
  vec2 n=pole.xy;
  float foreshorten=max(.01,length(n));
  n/=foreshorten;
  float h=dot(p,n),along=abs(h)/foreshorten;
  if(r<1.&&h*pole.z<0.)return vec3(0.);
  float side=abs(p.x*n.y-p.y*n.x);
  float spread=.055+.077*along;
  float u=side/spread;
  float focus=exp(-u*u*1.8)+.53*exp(-u*u*.24)+.12*exp(-u*u*.04);
  float edges=exp(-pow(abs(u-.77),2.)*145.);
  float knots=field(vec3(u*.48,h*5.,along*3.1-flowTime*1.44)).z;
  float span=(1.-smoothstep(1.05,3.55,along))*smoothstep(.62,1.,along);
  float v=(focus*(.78+.17*knots)+edges*.16)*span;
  float cap=length(vec3(p,z)-sign(h)*pole);
  v+=.91*exp(-17.*cap*cap);
  return mix(tint,vec3(1.),.26)*v*beam*pulse;
}
void main(){
  vec2 p=(gl_FragCoord.xy-centre)/radius;
  float r=length(p),z=sqrt(max(0.,1.-r*r));
  float pixel=1./radius;
  if(r>limit+pixel)discard;
  vec4 light=vec4(0.);
  if(r>1.-pixel)light=wind(p/max(.0001,r),max(0.,r-1.));
  if(r<1.+pixel){
    vec3 n=normalize(toLocal*vec3(p,z));
    vec3 surface=photosphere(n,z);
    float edge=1.-smoothstep(-.68*pixel,.68*pixel,r-1.);
    light=mix(light,vec4(surface,1.),edge);
  }
  vec4 disk=accretion(p,z,r);
  light=disk+light*(1.-disk.a);
  vec3 rays=jets(p,z,r);
  light.rgb+=rays;
  light.a=max(light.a,sat(peak(rays)));
  frag=vec4(brighter(light.rgb,boost),light.a);
}
