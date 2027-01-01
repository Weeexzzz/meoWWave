// Мяувик: живой 3D-котик. Модель лежит в cat.bin, одежда собирается из примитивов.
import * as THREE from '../assets/vinyl/three.mjs';
import {lightStudio,frameModel} from '../rewards/scene.mjs';
import {clothes} from './wardrobe.mjs';
import {vehicle,scenery,animate,rides} from './world.mjs';
const V = (...a) => new THREE.Vector3(...a);
const sm = (a,b,v) => { v=Math.min(1,Math.max(0,(v-a)/(b-a))); return v*v*(3-2*v); };
const hold = (v,a=.2,b=.8) => sm(0,a,v)*(1-sm(b,1,v)), arc = v => v<=0||v>=1?0:4*v*(1-v), TAU = Math.PI*2, sin = Math.sin;

let source;
const load = () => source ||= Promise.all([fetch(new URL('cat.json',import.meta.url)).then(r=>r.json()),fetch(new URL('cat.bin',import.meta.url)).then(r=>r.arrayBuffer())])
  .catch(e=>{ source=null; throw e; });
// Two opposing passes soften the indexed silhouette without shrinking the ears.
function soften(g){
  const pos=g.attributes.position.array,idx=g.index.array;
  const sum=new Float32Array(pos.length),count=new Uint16Array(pos.length/3);
  for(const amount of [.38,-.34,.32,-.28]){
    sum.fill(0);count.fill(0);
    for(let i=0;i<idx.length;i++){
      const u=idx[i],v=idx[i%3===2?i-2:i+1];
      count[u]++;
      for(let j=0;j<3;j++)sum[3*u+j]+=pos[3*v+j];
    }
    for(let i=0;i<pos.length;i++){
      const n=count[Math.floor(i/3)];
      if(n)pos[i]+=amount*(sum[i]/n-pos[i]);
    }
  }
  g.deleteAttribute('normal');
  g.computeVertexNormals();
}
// Immutable vertex data can be shared, but every renderer owns its GPU buffers.
const meshes=new Map();
function geometry(index,bin,name) {
  const cached=meshes.get(name)?.deref();
  if(cached){
    const geometry=new THREE.BufferGeometry();
    for(const [key,attr] of Object.entries(cached.attributes))geometry.setAttribute(key,attr);
    geometry.setIndex(cached.index);
    return geometry;
  }
  const e=index[name], at=(k,T)=>new T(bin,e[k][0],e[k][1]/T.BYTES_PER_ELEMENT), g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(Float32Array.from(at('p',Int16Array),v=>v/8000),3));
  g.setAttribute('normal',new THREE.BufferAttribute(at('n',Int8Array),3,true));
  if (e.c) g.setAttribute('color',new THREE.BufferAttribute(Float32Array.from(at('c',Uint8Array),v=>(v/255)**2.2),3));
  g.setIndex(new THREE.BufferAttribute(at('i',Uint16Array),1));
  if(name==='cat'||name==='ears')soften(g);
  meshes.set(name,new WeakRef(g));
  return g;
}

/* Перламутровый мех: цвета текут по поверхности. */
function pearl(material,time,power) {
  material.onBeforeCompile = s => {
    s.uniforms.uT=time; s.uniforms.uK={value:power};
    s.vertexShader='varying vec3 vOb;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvOb=position;');
    s.fragmentShader=`varying vec3 vOb;uniform float uT,uK;
vec3 hl(float t){t=fract(t)*5.;vec3 a=vec3(.12,.85,1.),b=vec3(.22,.32,1.),c=vec3(.72,.25,1.),d=vec3(1.,.32,.62),e=vec3(1.,.72,.30);
vec3 r=mix(a,b,smoothstep(0.,1.,t));r=mix(r,c,smoothstep(1.,2.,t));r=mix(r,d,smoothstep(2.,3.,t));r=mix(r,e,smoothstep(3.,4.,t));return mix(r,a,smoothstep(4.,5.,t));}
`+s.fragmentShader.replace('#include <opaque_fragment>',`{vec3 V_=normalize(vViewPosition);float f_=pow(1.-clamp(dot(normal,V_),0.,1.),2.);vec3 r_=reflect(-V_,normal);
float t_=r_.x*.34+r_.y*.42+vOb.y*.11+vOb.x*.07+.10*sin(vOb.y*1.7+vOb.x*1.1+uT*.7)+uT*.08;vec3 h_=hl(t_);float l_=dot(outgoingLight,vec3(.3,.59,.11));
outgoingLight=mix(outgoingLight,l_*(h_*.95+.42),uK*(.045+.25*f_))+uK*h_*f_*.07;}
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'pearl'+power;
  return material;
}
// Object-space guard hairs follow the body without UV seams or a second mesh.
function coat(material,pearly){
  const base=material.onBeforeCompile;
  material.onBeforeCompile=function(shader,renderer){
    base.call(this,shader,renderer);
    shader.vertexShader='varying vec3 coatP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncoatP=position;');
    shader.fragmentShader=`varying vec3 coatP;
    float fibreHash(vec3 p){
      p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float fibres(vec3 p){
      vec3 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(fibreHash(i),fibreHash(i+vec3(1,0,0)),f.x),
                 mix(fibreHash(i+vec3(0,0,1)),fibreHash(i+vec3(1,0,1)),f.x),f.z)*(1.-f.y)
           + mix(mix(fibreHash(i+vec3(0,1,0)),fibreHash(i+vec3(1,1,0)),f.x),
                 mix(fibreHash(i+vec3(0,1,1)),fibreHash(i+vec3(1,1,1)),f.x),f.z)*f.y;
    }
    `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 furP=coatP;
      furP.xz+=.035*sin(furP.y*4.+furP.zx*2.);
      float tuft=fibres(furP*vec3(5.,2.,5.))-.5;
      float detail=1.-smoothstep(.013,.083,length(fwidth(furP)));
      float hair=fibres(furP*vec3(31.,5.,31.)+tuft*1.6)-.5;
      diffuseColor.rgb*=1.+.22*tuft+.53*hair*detail;
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(normal+vec3(.09*hair,.035*tuft,.04*hair)*detail);
    `);
  };
  material.customProgramCacheKey=()=>pearly?'coat-pearl':'coat';
}
export const furs = {
  pearl:{pearl:1}, snow:{color:'#ffffff'}, ginger:{color:'#ff9a4a'}, black:{color:'#1e1e21',ink:'#ffe27a'}, grey:{color:'#9aa4b5'}, cream:{color:'#ffdfb0'},
  pink:{color:'#ff9ccb'}, mint:{color:'#8cf0c8'}, sky:{color:'#8cc8ff'}, lilac:{color:'#c3a1ff'}, gold:{color:'#ffc23d',metal:.78}, silver:{color:'#dfe7f2',metal:.78},
  neon:{color:'#ff48e4',glow:.16}, ember:{color:'#ff5a30',glow:.14},
};

/* Стеклянный куб с радужными гранями. Складывается со сценой, поэтому прозрачный фон остаётся прозрачным. */
function cube(time) {
  const box=(size,depth,R,b)=>{const s=new THREE.Shape(),h=size/2;s.moveTo(-h+R,-h);s.lineTo(h-R,-h);s.absarc(h-R,-h+R,R,-Math.PI/2,0);s.lineTo(h,h-R);s.absarc(h-R,h-R,R,0,Math.PI/2);s.lineTo(-h+R,h);s.absarc(-h+R,h-R,R,Math.PI/2,Math.PI);s.lineTo(-h,-h+R);s.absarc(-h+R,-h+R,R,Math.PI,Math.PI*1.5);
    const g=new THREE.ExtrudeGeometry(s,{depth:depth-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelOffset:-b,bevelSegments:10,curveSegments:24});g.center();return g};
  const m=(side,k)=>new THREE.ShaderMaterial({side,transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,uniforms:{uT:time,k:{value:k}},
    vertexShader:'varying vec3 vN,vW,vO,vP;void main(){vO=position;vP=normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`varying vec3 vN,vW,vO,vP;uniform float uT,k;
vec3 holo(float t){t=fract(t);vec3 a=vec3(.10,.75,.95),b=vec3(.16,.22,1.),c=vec3(.62,.28,1.),d=vec3(1.,.46,.22),e=vec3(.95,.85,.95);float q=t*5.;vec3 r=mix(a,b,smoothstep(0.,1.,q));r=mix(r,c,smoothstep(1.,2.,q));r=mix(r,d,smoothstep(2.,3.,q));r=mix(r,e,smoothstep(3.,4.,q));return mix(r,a,smoothstep(4.,5.,q));}
float strip(vec3 d){float a=pow(.5+.5*sin(d.x*7.+d.y*4.5+1.7*sin(d.z*4.+d.y*2.)),7.),b=pow(.5+.5*sin(d.y*9.-d.z*6.+2.*sin(d.x*3.)),12.);return a*.8+b*1.1+smoothstep(.72,.95,d.y)*.9;}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(!gl_FrontFacing)N=-N;float f=pow(1.-abs(dot(N,V)),2.6),face=smoothstep(.97,.999,abs(vP.z));
vec3 r=reflect(-V,N),q=refract(-V,N,.68);float t=uT*.04;
vec3 c=strip(r)*holo(r.x*.55+r.y*.45+vO.x*.03+t)*(.3+f*.8)*(1.-.86*face)+strip(q*vec3(1.4,1.4,-1.))*holo(q.y*.9-q.x*.6+.2+t)*.5*(1.-face)+vec3(.4,.5,1.)*f*.28;
vec2 p=vO.xy*.2;c+=face*(holo(p.x*.4+p.y*.3+t+.1)*.10*pow(.5+.5*sin(p.x*3.+p.y*4.+uT*.2),2.));c=mix(c,vec3(dot(c,vec3(.3,.55,.15))),.4)*k*(1.-face*.9)+vec3(.16,.18,.2)*pow(f,2.);gl_FragColor=vec4(c,clamp(max(c.r,max(c.g,c.b)),0.,1.));}`});
  const g=new THREE.Group(),a=box(8.7,4.2,1.68,.42),x=new THREE.Mesh(a,m(THREE.BackSide,.55)),y=new THREE.Mesh(a,m(THREE.FrontSide,1));
  x.renderOrder=5;y.renderOrder=6;g.add(x,y);return g;
}
function particleShader(kind){
  const shapes={
    snow:'max(.33,.87*pow(abs(cos(3.*angle)),5.))',
    petals:'.65+.23*cos(5.*angle)',
    spray:'.6-.24*sin(angle)',
    sakura:'.67+.20*sin(angle)-.13*cos(4.*angle)',
    leaves:'.72-.25*sin(2.*angle)',
    stars:'.3+.68*pow(abs(cos(2.*angle)),4.)',
    sparks:'.23+.73*pow(abs(sin(angle+.4)),5.)',
    embers:'.45+.36*sin(angle)+.12*cos(3.*angle)',
    dust:'.54+.32*abs(sin(3.*angle))'
  };
  return `varying vec3 vC;varying float vA;
    float disc(float d){return 1.-smoothstep(-.095,.095,d);}
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=length(p),angle=atan(p.y,p.x+.00001);
      float a=disc(r-(${shapes[kind]||'.85'}));
      ${kind==='bubbles'?'a=a*(.19+.72*smoothstep(.48,.78,r))+.75*disc(length(p+vec2(.33,.39))-.14);':''}
      ${kind==='notes'?'a=max(disc(length((p-vec2(-.26,.45))*vec2(.9,1.15))-.37),max(disc(max(abs(p.x)-.105,abs(p.y+.17)-.62)),disc(max(abs(p.x-.24)-.26,abs(p.y+.61-.45*p.x)-.16))));':''}
      a=clamp(a,0.,1.)*vA;
      gl_FragColor=vec4(vC*a,a);
    }`;
}

const airs={ // частицы вокруг котика под тему
  snow:{n:150,c:['#ffffff','#dff1ff'],v:-.8,s:.075,sway:.4}, sakura:{n:46,c:['#ff9dbd','#ffd0df'],v:-.55,s:.17,sway:.9}, bubbles:{n:46,c:['#9ff5ff','#e6ffff'],v:.75,s:.12,sway:.3},
  stars:{n:90,c:['#ffffff','#a7b2ff','#ffe7a8'],v:.04,s:.07,sway:.05,blink:1}, sparks:{n:50,c:['#ff3df2','#38f0ff'],v:.6,s:.07,sway:.5,blink:1}, embers:{n:44,c:['#ff9a4a','#ffd27a'],v:.45,s:.07,sway:.6,blink:1},
  petals:{n:30,c:['#ff9dc8','#ffffff','#ffe38a'],v:.22,s:.11,sway:1}, spray:{n:44,c:['#d8fbff','#ffffff'],v:.4,s:.075,sway:.4,blink:1},
  leaves:{n:34,c:['#a5dd6c','#e6c14b'],v:-.5,s:.16,sway:1}, dust:{n:50,c:['#ffd873','#fff4c8'],v:.18,s:.065,sway:.3,blink:1}, notes:{n:20,c:['#ffb75a','#fa7eb7','#95ceff'],v:.35,s:.18,sway:.5},
};
const REST={x:0,y:0,rx:0,ry:0,rz:0,sx:1,sy:1,hy:0,hr:0,hz:0,nz:0,ny:0,eye:1};
const AN={
  jump:[1400,(v,o)=>{for(const q of[0,.5]){const u=(v-q)*2;if(u<0||u>=1)continue;const f=(u-.2)/.6;o.y=(q?1:.7)*arc(f);const s=.16*(Math.exp(-(((u-.13)/.08)**2))+Math.exp(-(((u-.86)/.07)**2)));o.sy=1-s+.06*arc(f);o.sx=1+s*.4;o.hy=.35*arc((u-.3)/.6)}}],
  spin:[1500,(v,o)=>{o.ry=TAU*2*sm(.05,.95,v);o.y=.7*hold(v)}],
  flip:[1400,(v,o)=>{const h=hold(v,.25,.75);o.y=1.6*h;o.rx=-TAU*sm(.18,.82,v)*0;o.rz=-TAU*sm(.18,.82,v);o.pivot=1}],
  dance:[2800,(v,o)=>{const h=hold(v,.12,.88),b=v*TAU*4;o.rz=.12*sin(b)*h;o.y=.28*Math.abs(sin(b))*h;o.ry=.3*sin(b/2)*h;o.sy=1+.04*sin(b*2)*h;o.hz=-.16*sin(b-.6)*h;o.nz=.1*sin(b)*h}],
  shake:[1100,(v,o)=>{const h=hold(v,.1,.5),b=v*TAU*9;o.ry=.2*sin(b)*h;o.hz=.2*sin(b-1)*h;o.eye=1-.92*hold(v,.1,.7)}],
  hat:[1700,(v,o)=>{const f=(v-.12)/.68;o.hy=1.5*arc(f);o.hr=TAU*2*sm(.12,.8,v)}],
  sing:[2600,(v,o)=>{const h=hold(v,.12,.88),b=v*TAU*3;o.nz=.2*sin(b*2)*h;o.ny=.1*Math.abs(sin(b*2))*h;o.rz=.06*sin(b)*h;o.sy=1+.035*sin(b*2)*h;o.eye=1-.85*hold(v,.15,.8)}],
  purr:[1600,(v,o)=>{const h=hold(v,.15,.75);o.eye=1-.9*h;o.rz=.09*h;o.sy=1+.012*sin(v*TAU*22)*h;o.sx=1-.012*sin(v*TAU*22)*h}],
  poke:[700,(v,o)=>{const e=Math.exp(-v*5)*sin(v*26);o.rx=-.16*e;o.sy=1-.08*e;o.eye=1-.92*hold(v,.05,.4)}],
  ear:[650,(v,o)=>{o.rz=.16*Math.exp(-v*4)*sin(v*34);o.eye=1-.9*hold(v,.05,.35)}],
  tail:[900,(v,o)=>{o.ry=-.75*hold(v,.2,.65);o.y=.3*arc(v)}],
  belly:[1500,(v,o)=>{const h=hold(v,.1,.7),b=v*TAU*7;o.rz=.07*sin(b)*h;o.sy=1+.045*sin(b*1.5)*h;o.rx=-.1*h;o.eye=1-.88*h}],
  dizzy:[2600,(v,o)=>{const h=1-v;o.rz=.24*sin(v*TAU*2.6)*h;o.rx=.1*Math.cos(v*TAU*2.6)*h;o.eye=.3+.7*v}],
  angry:[1300,(v,o)=>{const h=hold(v,.1,.7);o.y=.12*Math.abs(sin(v*TAU*5))*h;o.rx=.16*h;o.eye=1-.45*h;o.ry=.05*sin(v*TAU*11)*h}],
  eat:[2000,(v,o)=>{const h=hold(v,.1,.85);o.sy=1-.05*Math.abs(sin(v*TAU*4))*h;o.rx=.12*h;o.nz=.08*sin(v*TAU*4)*h}],
  sleep:[4200,(v,o)=>{const h=hold(v,.15,.88);o.eye=1-.93*h;o.rz=.13*h;o.sy=1+.025*sin(v*TAU*2)*h}],
  wow:[900,(v,o)=>{const h=hold(v,.1,.7);o.sy=1+.12*h;o.sx=1-.05*h;o.hy=.5*arc(v);o.eye=1+.5*h}],
};
export async function createCat(canvas,options={}) {
  const [index,bin]=await load(), time={value:0};
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"low-power",preserveDrawingBuffer:Boolean(options.keep)});
  renderer.setPixelRatio(options.keep?1:Math.min(Math.max(options.passive?1:1.5,devicePixelRatio),options.passive?1.5:1.75)); renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=.91;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(30,1,.1,100);
  const disposeLights=lightStudio(scene,renderer);
  const world=new THREE.Group(),root=new THREE.Group(),body=new THREE.Group(),hatPivot=new THREE.Group(),deco=new THREE.Group();
  let glass=null;
  scene.add(world);world.add(root,deco);root.add(body);body.position.y=2.97;hatPivot.position.set(0,2.1,.1);body.add(hatPivot);
  const P=(c,o={})=>new THREE.MeshPhysicalMaterial({color:c,roughness:.61,clearcoat:.12,...o}),mesh=(n,m,to=body)=>{const o=new THREE.Mesh(geometry(index,bin,n),m);to.add(o);return o};
  let fur=P('#fff',{vertexColors:true});
  const cat=mesh('cat',fur),note=mesh('note',P('#000000',{metalness:.9,roughness:.18,clearcoat:1})),mouth=mesh('mouth',P('#120614')),eyes=mesh('eyes',P('#141226',{clearcoat:1,roughness:.2})),ears=mesh('ears',P('#ff9fb4'));
  const shade=new THREE.Mesh(new THREE.CircleGeometry(2.7,48),new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;void main(){gl_FragColor=vec4(0.,0.,.05,.42*pow(max(0.,1.-dot(u,u)),1.5));}'}));
  shade.userData.ground=true;shade.rotation.x=-Math.PI/2;shade.position.y=.01;world.add(shade);
  // Ёлка, сугроб, подарки
  const winter=new THREE.Group();deco.add(winter);
  let star;
  function buildWinter(){
  mesh('snow',P('#e8f3ff',{roughness:.6}),winter);mesh('tree',P('#fff',{vertexColors:true,roughness:.65}),winter);mesh('balls',P('#fff',{vertexColors:true,metalness:.4,roughness:.15,clearcoat:1}),winter);mesh('gifts',P('#fff',{vertexColors:true,roughness:.35}),winter);
  star=mesh('star',P('#ffb52b',{emissive:'#ff9a16',emissiveIntensity:1.1,metalness:.3}),winter);
  mesh('bulbs',new THREE.ShaderMaterial({uniforms:{uT:time},vertexShader:'attribute vec3 color;varying vec3 vC;varying float vI,vZ;uniform float uT;void main(){float a=atan(position.z+.5,position.x+2.5);vI=pow(.5+.5*sin(a+position.y*3.2+uT*4.),3.);float h=position.y*.35+a*.16-uT*.12;vC=mix(color,.55+.45*cos(6.283*(h+vec3(0.,.33,.67))),.6);vZ=normalize(normalMatrix*normal).z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*.035*vI,1.);}',
    fragmentShader:'varying vec3 vC;varying float vI,vZ;void main(){gl_FragColor=vec4(vC*(.4+1.5*vI)+pow(max(vZ,0.),3.)*vI,1.);}'}),winter);
  winter.position.y=2.97;
  }
  let air=null,airKind='',wear=new Map(),mode={},set3=null,setId='',ride=null,rideId='',pace=1;
  const spot=()=>mode.ride?{x:0,y:rides[mode.ride]?.seat||0,z:rides[mode.ride]?.z||0,k:rides[mode.ride]?.scale??.66}:mode.winter?{x:.63,y:.115,z:0,k:.8}:mode.scene==='sea'?{x:0,y:-.15,z:0,k:.78}:mode.scene?{x:.1,y:mode.glass?.858:.925,z:-.2,k:.74}:mode.glass?{x:0,y:.2,z:0,k:.8}:{x:0,y:0,z:0,k:1};
  const free=o=>o.traverse(x=>{if(x.isInstancedMesh)x.dispose();x.geometry?.dispose();if(x.material)[].concat(x.material).forEach(m=>m.dispose())});
  function setAir(kind){
    if(kind===airKind)return;airKind=kind;if(air){deco.remove(air);free(air);air=null}
    const a=airs[kind];if(!a)return;const p=[],q=[],c=[];
    for(let i=0;i<a.n;i++){p.push((Math.random()-.5)*7.4,Math.random()*7,(Math.random()-.5)*3);q.push(Math.random(),Math.random(),Math.random());c.push(...new THREE.Color(a.c[i%a.c.length]).toArray())}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('seed',new THREE.Float32BufferAttribute(q,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    air=new THREE.Points(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uT:time,v:{value:a.v},s:{value:a.s},w:{value:a.sway},b:{value:a.blink||0},H:{value:300}},
      vertexShader:'attribute vec3 seed,color;uniform float uT,v,s,w,b,H;varying vec3 vC;varying float vA;void main(){vec3 p=position;p.y=mod(p.y+uT*v*(.5+seed.x),7.);p.x+=w*sin(uT*(.5+seed.y)+seed.z*6.28);vA=smoothstep(0.,1.35,p.y)*(1.-smoothstep(5.55,7.,p.y))*mix(1.,.35+.65*pow(.5+.5*sin(uT*3.*(.5+seed.x)+seed.y*20.),2.),b);vC=color;vec4 m=modelViewMatrix*vec4(p,1.);gl_PointSize=s*(.6+seed.z)*H*7.9/-m.z;gl_Position=projectionMatrix*m;}',
      fragmentShader:particleShader(kind),premultipliedAlpha:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor}));
    air.frustumCulled=false;air.renderOrder=4;deco.add(air);resize();
  }
  let lastFur;
  function setFur(id){
    const f=furs[id]||furs.pearl;
    if(f===lastFur)return;
    lastFur=f;
    const m=P(f.color||'#fff',{vertexColors:true,roughness:f.metal?.49:.89,metalness:f.metal||0,clearcoat:f.metal?.15:0,clearcoatRoughness:.46,sheen:f.metal?.08:.54,sheenColor:new THREE.Color(f.color||0xffffff).lerp(new THREE.Color(0xffffff),.3),emissive:f.glow?f.color:'#000',emissiveIntensity:f.glow||0});
    if(f.pearl)pearl(m,time,.77);
    coat(m,f.pearl);
    cat.material.dispose();cat.material=fur=m;eyes.material.color.set(f.ink||'#141226');mouth.material.color.set(f.ink||'#120614')}
  function set(next={}){
    aligned=false;
    mode={...mode,...next};if(mode.glass&&!glass){glass=cube(time);world.add(glass)}if(glass)glass.visible=Boolean(mode.glass);winter.visible=Boolean(mode.winter);if(winter.visible&&!star)buildWinter();world.rotation.z=mode.glass?.05:0;shade.visible=!mode.winter&&!mode.scene&&!rides[mode.ride]?.fly;shade.scale.set(1,mode.ride?1.52:.81,1);
    deco.position.y=0;if(glass)glass.position.y=2.95;
    const S3=mode.ride?'':mode.winter&&!mode.glass?'lanterns':mode.scene||'';if(S3!==setId){if(set3){deco.remove(set3);free(set3)}set3=S3?scenery(S3,time):null;setId=S3;if(set3)deco.add(set3)}
    if((mode.ride||'')!==rideId){if(ride){world.remove(ride);free(ride)}rideId=mode.ride||'';ride=rideId?vehicle(rideId):null;if(ride)world.add(ride)}
    if(set3){const q=mode.glass?.93:1;set3.scale.setScalar(q)}
    setAir(mode.air||'');setFur(mode.fur);
    const want=mode.wear||{};
    const fit={ride:!!ride};
    for(const slot of ['head','face','neck','back']){
      const id=want[slot],old=wear.get(slot);
      const key=slot==='back'&&fit.ride;
      if(old && old.id===id && old.key===key)continue;
      if(old){old.o.removeFromParent();free(old.o);wear.delete(slot)}
      if(!id)continue;
      const o=clothes(id,fit);
      if(slot==='head'&&!['phones','halo','ushanka'].includes(id)){
        o.position.set(0,-2.1,-.1);hatPivot.add(o);
      }else body.add(o);
      wear.set(slot,{id,key,o});
    }
    resize();
  }
  // Measure only after reframing. Ignore the soft shadow and isolated particles.
  function alignFeet(){
    const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const rows=Math.floor(h*.45),pixels=new Uint8Array(w*rows*4);
    gl.readPixels(0,0,w,rows,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    for(let y=0;y<rows;y++){
      let run=0;
      for(let x=0;x<w;x++){
        run=pixels[(y*w+x)*4+3]>185?run+1:0;
        if(run>=Math.max(3,w*.045)){
          canvas.style.setProperty('--feet-offset',(100*y/h)+'%');
          return;
        }
      }
    }
  }
  let width=0,height=0,measureFeet=false;
  let aligned=false;
  function resize(){const w=canvas.clientWidth||options.size||300,h=canvas.clientHeight||options.size||300;if(w!==width||h!==height){width=w;height=h;renderer.setSize(w,h,false)}camera.aspect=w/h;wake();
    pose(performance.now(),0);
    frameModel(camera,world,.084,mode.ride?1.14:1.09);
    measureFeet=options.alignFeet&&!aligned;
    if(air)air.material.uniforms.H.value=h*renderer.getPixelRatio()}
  // Движение
  let cur=null,start=0,frame=0,prev=0,sq=0,sv=0,target=0,lean=0,lv=0,lt=0,look={x:0,y:0},gaze={x:0,y:0},nextBlink=2,yaw=options.yaw??-.18,spin=0,turn=0;
  const act=name=>{if(AN[name]){cur=name;start=performance.now();wake()}};
  function pose(now,dt){
    const o={...REST};if(cur){const v=(now-start)/AN[cur][0];if(v>=1)cur=null;else AN[cur][1](v,o)}
    // Substep springs on slow frames so resuming at 10 fps cannot amplify impulses.
    const steps=Math.max(1,Math.ceil(dt*60)),step=dt/steps;
    for(let i=0;i<steps;i++){
      sv+=((target-sq)*210-sv*(target?22:9))*step;
      lv+=((lt-lean)*150-lv*7)*step;
      sq=Math.max(-.55,Math.min(.45,sq+sv*step));
      lean=Math.max(-.7,Math.min(.7,lean+lv*step));
    }
    const follow=1-Math.exp(-6*dt);
    gaze.x+=(look.x-gaze.x)*follow;gaze.y+=(look.y-gaze.y)*follow;
    const t=time.value,beat=mode.music&&!cur?Math.abs(sin(t*5.2)):0,br=.012*sin(t*2.1);
    if(t>nextBlink){o.eye=Math.min(o.eye,Math.abs((t-nextBlink)/.09-1));if(t>nextBlink+.18)nextBlink=t+2+Math.random()*4}
    if(target)o.eye=.12;
    const at=spot(),k=root.userData.k=at.k,bob=mode.scene==='sea'&&!mode.ride?.09*sin(t*1.5):0;
    root.scale.set(k*o.sx*(1-sq*.55),k*o.sy*(1+sq+br-beat*.035),k*o.sx*(1-sq*.55));
    root.rotation.set(o.rx-gaze.y*.12,o.ry+gaze.x*.42,o.rz+lean*.5+(mode.music&&!cur?.045*sin(t*2.6):0));
    const lift=o.y+beat*.1;root.position.set(at.x,at.y+bob+lift*k,at.z);
    if(o.pivot){const c=2.4*k,a=root.rotation.z;root.position.y+=c*(1-Math.cos(a));root.position.x=at.x+c*Math.sin(a)}
    hatPivot.position.y=2.1+o.hy+Math.max(0,sv*.02);hatPivot.rotation.set(0,o.hr,o.hz);note.rotation.z=o.nz;note.position.y=o.ny;eyes.scale.y=o.eye;eyes.position.y=1.005*(1-o.eye);
    if(set3)animate(set3,t,dt);if(ride){animate(ride,t,dt,pace);const fly=rides[rideId]?.fly,wv=rides[rideId]?.wave,h=fly?.16*sin(t*2.3):wv?.12*sin(t*2.6):.035*Math.abs(sin(t*11))*pace;ride.position.y=h;ride.rotation.set(wv?.06*sin(t*2.1):fly?.04*sin(t*1.7):0,0,(wv?.07:fly?.06:.012)*sin(t*1.9));root.position.applyQuaternion(ride.quaternion).add(ride.position);root.quaternion.premultiply(ride.quaternion)}for(const{o:x}of wear.values())x.traverse(q=>{if(q.userData.flame)q.scale.y=.8+.35*Math.abs(sin(t*23+q.position.x));if(q.userData.sway)q.position.x=(q.userData.restX??=q.position.x)+.055*sin(t*1.6+q.position.y)});
    if(mode.ride&&options.head){const w=options.head();pace=w.pace;yaw+=(w.yaw-yaw)*Math.min(1,dt*7)}else if(turn){const decay=Math.pow(.95,dt*30);yaw+=spin*.95*(1-decay)/.05+(options.auto&&!dragging?dt*.45:0);spin*=decay}
    if(options.front)root.rotation.set(0,0,0);
    world.rotation.y=options.front?0:yaw+(turn?0:gaze.x*.08);shade.material.opacity=1;
  }
  let dragging=false;
  let offscreen=false,disposed=false,sleep=0,paused=false;
  function stop(){
    clearTimeout(sleep);if(frame)window.meowFrames.cancel(frame);
    sleep=frame=0;
  }
  function wake(){
    if(options.manual||disposed)return;
    stop();
    if(!paused&&!document.hidden&&!offscreen&&canvas.isConnected)frame=window.meowFrames.request(draw);
  }
  const seen=options.manual?null:new IntersectionObserver(entries=>{
    offscreen=!entries.at(-1).isIntersecting;wake();
  });
  seen?.observe(canvas);
  if(!options.manual)document.addEventListener('visibilitychange',wake);
  let deadline=0;
  function draw(now){
    frame=0;
    if(disposed||paused||document.hidden||offscreen||!canvas.isConnected)return;
    const gap=Math.max(options.interval?.()??0,window.meowFrames.active?33:100);
    if(gap>=1e8){sleep=setTimeout(wake,250);return}
    const dt=Math.min(window.meowFrames.active ? .05 : .18,(now-prev)/1000||0);
    followCursor();
    prev=now;time.value+=dt;pose(now,dt);
    if(measureFeet){
      measureFeet=false;
      shade.visible=false;
      const particles=air?.visible;
      if(air)air.visible=false;
      renderer.render(scene,camera);
      alignFeet();aligned=true;
      shade.visible=true;
      if(air)air.visible=particles;
    }
    renderer.render(scene,camera);
    if(gap<1000){
      deadline=window.meowFrames.nextFrame(now,deadline,gap);
      frame=window.meowFrames.request(draw,deadline);
    }
  }
  // Что под курсором
  const ray=new THREE.Raycaster(),pt=new THREE.Vector2();
  const probe=options.passive?[]:[['head',V(0,1.05,0),V(1.75,1.15,1.45)],['ear',V(-1.3,2.6,.2),V(.55,.75,.5)],['ear',V(1.3,2.6,.2),V(.55,.75,.5)],['belly',V(0,-1.6,0),V(1.6,1.45,1.3)],['tail',V(3,-1.2,0),V(1,1.9,.6)],['paw',V(-2,-1,0),V(.6,.9,.6)],['paw',V(1.95,-1,0),V(.45,.9,.6)],['nose',V(0,.35,1.45),V(.35,.3,.4)]].map(([zone,c,s])=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({visible:false}));m.position.copy(c);m.scale.copy(s);m.userData.zone=zone;body.add(m);return m});
  const zone=e=>{const b=canvas.getBoundingClientRect();pt.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);ray.setFromCamera(pt,camera);world.updateMatrixWorld(true);const h=ray.intersectObjects(probe,false)[0];return h?h.object.userData.zone:''};
  let down=null,taps=[],stroke=0,sx=0,press=0;
  const tell=(kind,e)=>options.react?.(kind,e);
  const on={
    pointerdown(e){if(e.button)return;const z=zone(e);if(!z&&!options.free)return;canvas.setPointerCapture(e.pointerId);down={z,x:e.clientX,y:e.clientY,t:performance.now(),far:0};dragging=true;
      if(z){target=-.12;press=setTimeout(()=>{if(down&&down.far<14){target=-.42;down.squeeze=1;tell('squeeze',e)}},320)}},
    pointermove(e){const b=canvas.getBoundingClientRect();
      if(down){const dx=e.clientX-down.x,dy=e.clientY-down.y;down.far=Math.max(down.far,Math.hypot(dx,dy));
        if(options.free&&(!down.z||down.far>14)&&!down.squeeze){target=0;turn=1;const m=e.clientX-(down.lx??down.x);yaw+=m*.01;spin=m*.004;down.lx=e.clientX;return}
        if(down.far>14){lt=Math.max(-.6,Math.min(.6,-dx/b.width*2.4));target=Math.max(-.45,Math.min(.4,-dy/b.height*1.6));down.pull=1}return}
      const z=zone(e);canvas.style.cursor=z?'grab':options.free?'move':'';if(!options.noStroke){if(z==='head'||z==='belly'||z==='ear'){stroke+=Math.min(40,Math.abs(e.clientX-sx));if(stroke>130){stroke=0;act('purr');tell('stroke',e)}}else stroke*=.8;sx=e.clientX}},
    pointerup(e){clearTimeout(press);const d=down;down=null;dragging=false;target=0;lt=0;if(!d||!d.z)return;
      if(d.pull){sv+=3;tell('pull',e);act('wow');return}if(d.squeeze){sv+=7;act('jump');tell('release',e);return}
      const now=performance.now();taps=taps.filter(t=>now-t<1500).concat(now);sv-=2.4;
      if(taps.length>=7){taps=[];act('dizzy');return tell('dizzy',e)}if(taps.length>=4){act('angry');return tell('knock',e)}
      const m={head:['poke','hat','spin','sing','dance','jump'],ear:['ear'],belly:['belly'],tail:['tail'],paw:['jump','flip','dance'],nose:['shake']}[d.z];act(m[Math.floor(Math.random()*m.length)]);tell(d.z,e)},
    pointercancel(){clearTimeout(press);down=null;dragging=false;target=0;lt=0},
  };
  if(options.ride)yaw=options.ride;
  if(!options.passive)for(const k in on)canvas.addEventListener(k,on[k]);
  let cursor=null;
  const follow=e=>{if(!offscreen&&!paused)cursor={x:e.clientX,y:e.clientY}};
  function followCursor(){
    if(!cursor)return;
    const b=canvas.getBoundingClientRect();
    look.x=Math.max(-1,Math.min(1,(cursor.x-b.left-b.width/2)/500));
    look.y=Math.max(-1,Math.min(1,-(cursor.y-b.top-b.height/2)/400));
    cursor=null;
  }
  if(!options.passive||options.follow)window.addEventListener('pointermove',follow,{passive:true});
  const ro=new ResizeObserver(resize);ro.observe(canvas);if(options.auto)turn=1;
  set(options.mode||{fur:'pearl'});
  wake();
  function portrait(){
    // Render once at splash resolution without allocating a second WebGL context.
    renderer.setSize(256,256,false);
    try{
      pose(performance.now(),0);
      renderer.render(scene,camera);
      return canvas.toDataURL('image/webp',.96);
    }finally{
      renderer.setSize(width,height,false);
      renderer.render(scene,camera);
    }
  }
  return {act,set,wake,portrait,pause(value){if(paused!==value){paused=value;wake()}},home:()=>{yaw=options.yaw??-.18},names:Object.keys(AN),shot(t=1,angle=options.yaw??-.18){yaw=angle;time.value=t;pose(0,0);frameModel(camera,world,.084,1.065);renderer.render(scene,camera);return canvas.toDataURL('image/webp',.95)},state:()=>({cur,sq,target,lean,yaw}),
    destroy(){
      if(disposed)return;
      disposed=true;stop();clearTimeout(press);ro.disconnect();seen?.disconnect();
      document.removeEventListener('visibilitychange',wake);
      window.removeEventListener('pointermove',follow);
      for(const k in on)canvas.removeEventListener(k,on[k]);
      disposeLights();free(scene);scene.environment?.dispose();renderer.dispose();renderer.forceContextLoss();
    }};
}
