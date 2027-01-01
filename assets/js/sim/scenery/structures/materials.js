import * as THREE from "three";

// Four shared materials. Patterns are evaluated in millimetres in the shader, so
// they stay sharp at any distance and fade out before they can alias.
const NOISE = /* glsl */`
float sHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float sNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(sHash(i),sHash(i+vec2(1,0)),f.x),mix(sHash(i+vec2(0,1)),sHash(i+vec2(1,1)),f.x),f.y);}
vec3 toLinear(vec3 c){return pow(c,vec3(2.2));}`;

const SOLID_PARS = /* glsl */`
varying vec4 vSurf; varying vec3 vWorldP; varying vec3 vWorldN; varying vec2 vMm; uniform float uNight;
${NOISE}
float groove(float x,float w){float d=abs(fract(x)-.5);return smoothstep(.5-w,.5-w*.35,d);}
// x: height in mm, y: albedo factor
vec2 surfacePattern(vec2 p,int k){
  if(k==1){float r=floor(p.y/.34);vec2 q=vec2(p.x/.68+mod(r,2.)*.5,p.y/.34);float g=max(groove(q.x,.07),groove(q.y,.13));return vec2(-.05*g,mix(.93+.12*sHash(floor(q)),.72,g));}
  if(k==2){float f=abs(fract(p.x/1.7)-.5)*2.;float t=smoothstep(.32,.62,f);return vec2(.32*t,.9+.1*t);}
  if(k==3){float f=fract(p.y/1.5);return vec2(.2*(1.-f),mix(1.,.68,smoothstep(.9,1.,f)));}
  if(k==4){float r=floor(p.y/1.65);float x=fract(p.x/1.8),f=fract(p.y/1.65);float wave=.34*(1.-cos(6.2832*x))*.5+.12*smoothstep(.72,.95,x);return vec2(wave+.3*(1.-f),(.86+.22*sHash(vec2(floor(p.x/1.8),r)))*mix(1.,.5,smoothstep(.86,1.,f)));}
  if(k==5){vec2 q=p/vec2(12.,6.);float g=max(groove(q.x,.012),groove(q.y,.02));vec2 h=(fract(q)-.5)*vec2(12.,6.);h=abs(h)-vec2(3.,1.5);float o=1.-smoothstep(.1,.2,length(h));return vec2(-.07*g-.1*o,1.-.16*g-.3*o+.05*(sHash(floor(q))-.5));}
  if(k==6){float g=groove(p.x/7.,.02);return vec2(.03*g+.05*sNoise(p*4.),.92+.12*sNoise(p*3.)+.05*g);}
  if(k==7){vec2 q=p/2.;q.x+=mod(floor(q.y),2.)*.5;float g=max(groove(q.x,.05),groove(q.y,.05));return vec2(-.06*g,mix(.9+.16*sHash(floor(q)),.66,g));}
  if(k==8){float r=floor(p.y/.5);vec2 q=vec2(p.x/1.5+mod(r,2.)*.5,p.y/.5);float g=max(groove(q.x,.05),groove(q.y,.13));return vec2(-.07*g,mix(.8+.35*sHash(floor(q)),1.25,g));}
  if(k==9){float r=floor(p.y/1.25);vec2 q=vec2(p.x/3.+mod(r,2.)*.5,p.y/1.25);float f=fract(q.y);return vec2(.14*(1.-f)-.06*groove(q.x,.03),(.9+.16*sHash(floor(q)))*mix(1.,.6,max(groove(q.x,.03),smoothstep(.9,1.,f))));}
  if(k==10){float d=abs(fract(p.x/2.9)-.5)*2.9;float t=1.-smoothstep(.1,.22,d);return vec2(.34*t,1.-.14*smoothstep(.35,.2,d)*(1.-t));}
  if(k==11){vec2 q=fract(p/.4)-.5;float t=1.-smoothstep(.16,.36,length(q));float g=max(groove(p.x/2.,.03),groove(p.y/2.,.03));return vec2(.09*t,.93+.1*t-.18*g);}
  if(k==12){float s=sHash(floor(p*5.));return vec2(.05*s,.86+.26*s);}
  if(k==13){float s=sHash(floor(p*1.7));return vec2(.3*sNoise(p*2.),.7+.5*s);}
  if(k==14){float g=groove(p.x/1.,.06);return vec2(-.07*g,(.84+.26*sHash(vec2(floor(p.x),3.)))*(1.-.35*g));}
  if(k==15){float g=groove(p.y/.55,.24);return vec2(-.2*g,1.-.62*g);}
  return vec2(.009*sNoise(p*3.)*smoothstep(.55,.8,vSurf.y),1.);
}
float patternPitch(int k){return k==1?.34:k==2?1.7:k==3?1.5:k==4?1.65:k==5?3.:k==7?2.:k==8?.5:k==9?1.25:k==10?1.45:k==11?.4:k==12?.3:k==13?.6:k==14?1.:k==15?.55:1.2;}
vec3 bumped(vec3 pos,vec3 N,vec2 dH,float side){vec3 sx=dFdx(pos),sy=dFdy(pos),a=cross(sy,N),b=cross(N,sx);float det=dot(sx,a)*side;vec3 g=sign(det)*(dH.x*a+dH.y*b);return normalize(abs(det)*N-g);}`;

const SOLID_COLOR = /* glsl */`
int pk=int(vSurf.x+.5);
float fw=max(length(dFdx(vMm)),length(dFdy(vMm)));
float pFade=1.-smoothstep(.22,.55,fw/patternPitch(pk));
vec2 pat=surfacePattern(vMm,pk);
vec3 base=toLinear(vColor.rgb);
base*=mix(pk==15?.72:.95,pat.y,pFade);
vec2 wp=abs(vWorldN.y)>.6?vWorldP.xz:vec2(vWorldP.x+vWorldP.z,vWorldP.y);
float soot=sNoise(wp*.055)*.6+sNoise(wp*.21+7.)*.4;
float up=step(.6,vWorldN.y),wallness=1.-abs(vWorldN.y);
float streak=sNoise(vec2(wp.x*.9+2.*sNoise(wp*.03),wp.y*.045+3.))*sNoise(vec2(wp.x*.21,wp.y*.03))*(.55+.75*sNoise(wp*.035+11.));
float grime=vSurf.z*(wallness*.38*smoothstep(.22,.62,streak)+up*.3*soot+.12*soot);
base=mix(base,base*vec3(.5,.46,.4)+vec3(.012,.011,.009),grime);
base*=1.-.34*wallness*exp(-max(vWorldP.y+6.,0.)*.55)*(1.-.4*vSurf.w);
base*=.965+.07*sNoise(wp*7.);
diffuseColor.rgb=base;`;

const GOODS = /* glsl */`
// Stocked shelves: three rows of packets in runs of one colour, shaded under each shelf.
vec3 goods(vec2 w,float seed,vec3 back){
  float row=floor(w.y/2.6),f=fract(w.y/2.6),run=floor(w.x/(2.2+1.6*sHash(vec2(row,seed))));
  float a=sHash(vec2(run+row*17.,seed*31.)),b=sHash(vec2(run*3.+row,seed*17.+4.)),pack=fract(w.x/.62);
  vec3 c=a<.3?vec3(.5,.13,.08):a<.48?vec3(.62,.47,.16):a<.62?vec3(.13,.29,.2):a<.76?vec3(.13,.22,.36):vec3(.62,.6,.54);
  c=mix(c,vec3(.6,.57,.5),.25+.3*b)*(.8+.25*sHash(vec2(floor(w.x/.62),row)))*mix(.55,1.,smoothstep(0.,.18,min(pack,1.-pack)));
  float top=.58+.25*b; c=f>top?back*.22:c; return f<.09?vec3(.6):c*(1.1-.5*f);
}`;

const GLASS_COLOR = /* glsl */`
float wSeed=vSurf.x; int wKind=int(vSurf.y+.5); vec2 wSize=vSurf.zw;
vec3 Nw=normalize(vWorldN),Tw=normalize(vec3(Nw.z,0.,-Nw.x)),Vw=normalize(vWorldP-cameraPosition);
vec3 rd=vec3(dot(Vw,Tw),Vw.y,-dot(Vw,Nw)); rd.z=max(rd.z,.08);
float depth=wKind==2?34.:wKind==1?30.:wKind==3?26.:16.;
vec2 room=wKind==1?vec2(max(wSize.x,18.),max(17.,wSize.y)):wKind==2?vec2(wSize.x,20.):vec2(max(wSize.x,13.),16.);
vec2 q=vec2(vMm.x*wSize.x+(room.x-wSize.x)*.5,vMm.y*wSize.y+(wKind==2?.5:clamp(room.y-wSize.y-1.,0.,4.)));
vec3 rdi=1./rd; float tx=((rd.x>0.?room.x:0.)-q.x)*rdi.x,ty=((rd.y>0.?room.y:0.)-q.y)*rdi.y,tz=depth*rdi.z;
if(abs(rd.x)<1e-4)tx=1e4; if(abs(rd.y)<1e-4)ty=1e4;
float tr=min(tz,min(tx,ty)); vec3 hit=vec3(q,0.)+rd*tr;
float h1=fract(wSeed*91.7),h2=fract(wSeed*173.3),h3=fract(wSeed*37.9);
vec3 wallC=mix(vec3(.62,.56,.46),vec3(.7,.7,.66),h1),inside;
if(tr==ty){ if(rd.y>0.){float lamp=wKind==0?smoothstep(4.5,1.5,length(hit.xz-vec2(room.x*.5,7.))):step(.62,fract(hit.x/7.))*step(.15,fract(hit.z/9.)); inside=wallC*.9+lamp*(wKind==0?1.3:2.2);} else inside=mix(vec3(.2,.14,.09),vec3(.34,.33,.31),step(.5,float(wKind))*.8); }
else { inside=wallC*mix(1.,.66,hit.z/depth); vec2 w=vec2(tr==tz?hit.x:hit.z,hit.y);
  if(wKind==2)inside=w.y<13.?goods(w,wSeed,inside):inside;
  else if(wKind==1){inside=mix(inside,vec3(.24,.27,.3),step(w.y,7.)*step(.25,sHash(vec2(floor(w.x/5.),wSeed))));}
  else {inside=mix(inside,vec3(.2,.13,.08),step(w.y,9.*h2)*step(.45,sHash(vec2(floor(w.x/6.),wSeed))));}
}
if(wKind==2){float tg=10.*rdi.z; vec2 g=q+rd.xy*tg; if(tg<tr&&g.y<8.2&&g.x>1.5&&g.x<room.x-1.5)inside=goods(g,wSeed*3.1,vec3(.55));
  else if(tr==ty&&rd.y<0.)inside=vec3(.3,.29,.27)*(.9+.2*step(.5,fract(hit.x*.25)));}
float fabric=0.; vec3 cloth=vec3(0.);
if(wKind==0){float shut=uNight*step(.35,h3)*.55+step(.62,h2)*.5; float edge=abs(vMm.x-.5)*2.; fabric=step(1.-max(shut,.16+.2*h1),edge); cloth=mix(vec3(.72,.67,.57),h1>.5?vec3(.55,.6,.55):vec3(.66,.5,.4),h2)*(.8+.2*sin(vMm.x*wSize.x*5.)); if(h3>.55&&fabric<.5){fabric=.62;cloth=vec3(.82);} }
if(wKind==1&&h3>.35){float drop=1.-.75*h2; if(vMm.y>drop){fabric=.9;cloth=vec3(.62,.63,.6)*(.8+.2*step(.3,fract(vMm.y*wSize.y*1.6)));}}
if(wKind==4){fabric=1.;cloth=vec3(.55,.6,.6)*(.92+.08*sNoise(vMm*wSize*3.));}
inside=mix(inside,cloth,fabric);
float onAt=wKind==0?17.1+3.*h1:wKind==1?16.6+1.1*h1:wKind==2?16.3+.6*h1:16.1;
float offAt=wKind==0?21.4+4.2*h2*h3+1.*h1:wKind==1?18.6+3.6*h2*h2+.8*h3:wKind==2?20.6+4.*h2:25.2;
float hr=uHour<5.?uHour+24.:uHour; if(wKind==2&&h3>.93)offAt=30.;
float lit=smoothstep(onAt,onAt+.07,hr)*(1.-smoothstep(offAt,offAt+.07,hr));
if(wKind==0){lit*=step(h3,.72);lit=max(lit,step(.6,h2)*smoothstep(5.3+h1,5.4+h1,uHour)*(1.-smoothstep(6.6+h1,6.7+h1,uHour)));}
if(wKind==4)lit*=step(h3,.3);
if(wKind==1)lit=max(lit*step(h1,.85),.28*step(.4,h1)*smoothstep(8.,8.5,uHour)*(1.-uNight));
if(wKind==2||wKind==3)lit=max(lit,.5*smoothstep(6.,7.,uHour)*(1.-uNight));
vec3 lampC=wKind==0?(h2<.45?vec3(1.,.6,.28):h2<.8?vec3(1.,.77,.5):vec3(.96,.95,.88)):wKind==2?vec3(1.,.93,.8):(h1<.45?vec3(1.,.84,.62):h1<.8?vec3(1.,.95,.86):vec3(.86,.95,1.));
vec3 room3=inside*lit*lampC*(wKind==2?1.0:wKind==0?.58:.44)*mix(.45,1.15,fract(wSeed*57.1))*mix(1.,.62,fabric);
diffuseColor.rgb=inside*mix(.16,.5,fabric)*toLinear(vColor.rgb);`;

function patch(material, uniforms, { color, glass }) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aData; varying vec4 vSurf; varying vec3 vWorldP; varying vec3 vWorldN; varying vec2 vMm;")
      .replace("#include <fog_vertex>", "#include <fog_vertex>\nvSurf=aData; vMm=uv; vWorldP=(modelMatrix*vec4(position,1.)).xyz; vWorldN=mat3(modelMatrix)*normal;");
    let f = shader.fragmentShader.replace("#include <common>", `#include <common>\n${glass ? `varying vec4 vSurf; varying vec3 vWorldP; varying vec3 vWorldN; varying vec2 vMm; uniform float uNight,uHour,uSky;${NOISE}${GOODS}` : SOLID_PARS}`)
      .replace("#include <color_fragment>", color);
    if (glass) {
      f = f.replace("#include <normal_fragment_maps>", "normal=normalize(normal+(vec3(h1,h2,h3)-.5)*.022);")
        .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance+=room3;
          float fr=.04+.96*pow(1.-clamp(rd.z,0.,1.),5.); vec3 rw=reflect(Vw,Nw);
          totalEmissiveRadiance+=uSky*(1.-uNight)*(fr+.1)*mix(vec3(.32,.34,.3),vec3(.62,.74,.86),smoothstep(-.1,.35,rw.y+.05*(h1-.5)));`);
    } else {
      f = f.replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(vSurf.y+.18*(soot-.5)+.12*grime,.12,1.);")
        .replace("#include <normal_fragment_maps>", `{vec2 dx=dFdx(vMm),dy=dFdy(vMm);float h0=pat.x;
          vec2 dH=vec2(surfacePattern(vMm+dx,pk).x-h0,surfacePattern(vMm+dy,pk).x-h0)*pFade;
          normal=bumped(-vViewPosition,normal,dH,faceDirection);}`)
        .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance+=base*vec3(1.,.9,.74)*uNight*(vSurf.w*.62+.05*wallness*exp(-max(vWorldP.y+7.,0.)*.05));`);
    }
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => glass ? "structures-glass" : "structures-solid";
  return material;
}

export function createMaterials(atlas) {
  const uniforms = { uNight: { value: 0 }, uHour: { value: 14 }, uSky: { value: 1 } };
  const solid = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), uniforms, { color: SOLID_COLOR });
  const glass = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .07, metalness: 0, envMapIntensity: 1.25 }), uniforms, { color: GLASS_COLOR, glass: true });
  const sign = new THREE.MeshStandardMaterial({ map: atlas.texture, roughness: .42, alphaTest: .45, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  sign.onBeforeCompile = shader => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aData; varying float vGlow;").replace("#include <fog_vertex>", "#include <fog_vertex>\nvGlow=aData.x;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlow; uniform float uNight;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance+=diffuseColor.rgb*vGlow*mix(.05,.85,uNight);");
  };
  const clear = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: .08, side: THREE.DoubleSide, depthWrite: false });
  const ramp = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  return {
    solid, glass, sign, clear,
    update(hour, environment) {
      uniforms.uHour.value = ((hour % 24) + 24) % 24;
      uniforms.uNight.value = 1 - ramp(5, 6.7, uniforms.uHour.value) * (1 - ramp(16.7, 18.5, uniforms.uHour.value));
      uniforms.uSky.value = environment ? 0 : 1;
    },
    dispose() { for (const m of [solid, glass, sign, clear]) m.dispose(); atlas.texture.dispose(); },
  };
}
