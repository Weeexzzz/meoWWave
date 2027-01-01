// 3D-модели значков собираются из примитивов Three.js, внешние файлы не нужны.
import * as THREE from '../assets/vinyl/three.mjs';

const shape = points => { const s = new THREE.Shape(); points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y)); s.closePath(); return s; };
const extrude = (s,depth=.35,bevel=.08) => {
  const g = new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:5,curveSegments:32});
  g.center(); return g;
};
const star = (n,outer,inner) => shape(Array.from({length:n*2},(_,i)=>{
  const r=i%2?inner:outer, a=Math.PI/2+i*Math.PI/n; return [Math.cos(a)*r,Math.sin(a)*r];
}));

// Enamel pin construction. Bevel the edges without changing mounting points or UV seams.
export function softBox(w,h,d) {
  const geo=new THREE.BoxGeometry(w,h,d,4,4,4),p=geo.attributes.position,n=geo.attributes.normal;
  const r=Math.min(w,h,d)*.19,half=new THREE.Vector3(w/2,h/2,d/2);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),delta=new THREE.Vector3();
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i);
    for(const k of ['x','y','z']){
      const f=a[k]/half[k];
      if(Math.abs(f)<.99)a[k]=2*f*(half[k]-r);
      b[k]=THREE.MathUtils.clamp(a[k],r-half[k],half[k]-r);
    }
    delta.subVectors(a,b).normalize();b.addScaledVector(delta,r);
    p.setXYZ(i,b.x,b.y,b.z);n.setXYZ(i,delta.x,delta.y,delta.z);
  }
  return geo;
}

function setting(model,base,emblem){
  const mount=new THREE.Group(),face=new THREE.Group();
  const audio='vinyl headphones mic cassette speaker note guitar drum piano disco wave note2 boombox'.split(' ').includes(model);
  const travel='compass rocket planet anchor ufo globe wheel helm finish palm lantern'.split(' ').includes(model);
  const royal='wavecat bug shield sword key trophy crystal medal star ring diamond'.split(' ').includes(model);
  const nature='flame moon snow tree snowman flower butterfly mushroom sun cloud leaf fish cherry'.split(' ').includes(model);
  const facets=96;
  const hue={};base.getHSL(hue);
  const tint=new THREE.Color().setHSL(hue.h,Math.max(.35,hue.s),.45);
  const rim=new THREE.MeshPhysicalMaterial({color:royal?0xffcd74:travel?0xffbc90:tint.clone().lerp(new THREE.Color(0xffffff),.62),roughness:.33,metalness:.82,clearcoat:.32});
  const shell=new THREE.MeshPhysicalMaterial({color:tint.clone().multiplyScalar(.22),metalness:.48,roughness:.41,clearcoat:.2});
  const enamel=new THREE.MeshPhysicalMaterial({color:tint.clone().multiplyScalar(.115).add(new THREE.Color(0x141526)),metalness:.05,roughness:.62,clearcoat:.15,clearcoatRoughness:.18});
  function disc(r,h,z,mat){
    const o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,facets),mat);
    o.rotation.x=Math.PI/2;o.rotation.y=Math.PI/facets;o.position.z=z;face.add(o);return o;
  }
  disc(1.235,.133,-.085,shell);
  // A sloped reflective shoulder catches light as the medal rotates.
  const shoulder=new THREE.Mesh(new THREE.TorusGeometry(1.191,.062,16,96),rim);
  shoulder.position.z=-.016;face.add(shoulder);
  disc(1.174,.055,.006,enamel);
  disc(1.09,.012,.037,rim);const plate=disc(1.067,.014,.047,enamel);
  // One merged geometry for the dial marks, including different rhythms for each series.
  const positions=[],marks=audio?48:travel?36:royal?24:nature?12:16;
  for(let i=0;i<marks;i++){
    const a=2*Math.PI*i/marks, x=Math.sin(a),y=Math.cos(a);
    const r=facets===6?1.002:facets===8?1.045:1.098;
    const w=i%4===0?.033:.017;
    const length=audio?.025+.049*(1+Math.cos(i*1.72))/2:i%3===0?.067:.027;
    for(const [u,v] of [[-w,0],[w,0],[w,length],[-w,0],[w,length],[-w,length]])
      positions.push(x*(r+v)+y*u,y*(r+v)-x*u,.059);
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.computeVertexNormals();
  face.add(new THREE.Mesh(geo,rim));
  const box=new THREE.Box3().setFromObject(emblem,true),size=box.getSize(new THREE.Vector3());
  const scale=Math.min(1.84/Math.max(size.x,size.y),2.12/Math.hypot(size.x,size.y),1.02/size.z);
  emblem.scale.setScalar(scale);
  // Measure transformed vertices, not rotated local bounding boxes.
  const surface=new THREE.Box3().setFromObject(plate,true).max.z;
  emblem.position.z=surface-box.min.z*scale-.008;
  face.position.z=-Math.min(.4,.1+size.z*scale*.28);
  face.add(emblem);mount.add(face);
  return mount;
}

function build(model,color) {
  const group = new THREE.Group();
  const base = new THREE.Color(color);
  const metal = new THREE.MeshPhysicalMaterial({color:base,metalness:.46,roughness:.24,clearcoat:1,clearcoatRoughness:.12});
  const dark = new THREE.MeshPhysicalMaterial({color:base.clone().multiplyScalar(.16),metalness:.4,roughness:.35,clearcoat:.8});
  const light = new THREE.MeshPhysicalMaterial({color:base.clone().lerp(new THREE.Color('#fff'),.6),metalness:.3,roughness:.2,clearcoat:1});
  const add = (geometry,material=metal,x=0,y=0,z=0) => { const m=new THREE.Mesh(geometry,material); m.position.set(x,y,z); group.add(m); return m; };
  const ball = (r,m,x,y,z=0) => add(new THREE.SphereGeometry(r,32,24),m,x,y,z);
  const C = (hex,o={}) => new THREE.MeshPhysicalMaterial({color:hex,metalness:.1,roughness:.32,clearcoat:1,clearcoatRoughness:.15,...o});
  const gem = hex => C(hex,{metalness:.35,roughness:.04,flatShading:true,iridescence:.6});
  const glow = hex => C(hex,{emissive:hex,emissiveIntensity:.55});
  const cyl = (a,b,h,m=metal,x=0,y=0,z=0,rx=0,rz=0,n=48) => { const o=add(new THREE.CylinderGeometry(a,b,h,n),m,x,y,z); o.rotation.set(rx,0,rz); return o; };
  const ring = (R,r,m=metal,x=0,y=0,z=0,rx=0,ry=0) => { const o=add(new THREE.TorusGeometry(R,r,16,64),m,x,y,z); o.rotation.set(rx,ry,0); return o; };
  const box = (w,h,d,m=metal,x=0,y=0,z=0,rz=0) => { const o=add(extrude(shape([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]),d,.03),m,x,y,z); o.rotation.z=rz; return o; };
  const cone = (r,h,m=metal,x=0,y=0,z=0,rx=0,rz=0,n=40) => { const o=add(new THREE.ConeGeometry(r,h,n),m,x,y,z); o.rotation.set(rx,0,rz); return o; };
  const rod = (r,h,m=metal,x=0,y=0,z=0,rz=0,rx=0) => { const o=add(new THREE.CapsuleGeometry(r,h,8,20),m,x,y,z); o.rotation.set(rx,0,rz); return o; };
  const white=C('#ffffff'), ink=C('#17161f'), gold=C('#ffc53d',{metalness:.95,roughness:.2}), HP=Math.PI/2, TAU=Math.PI*2;
  const loop = (n,f) => { for(let i=0;i<n;i++) f(i/n*TAU,i); };
  const models = {
    medal(){for(const s of[-1,1])box(.34,1,.05,C(s<0?'#ff4d5e':'#4d8dff'),s*.3,.62,-.1,s*.45);cyl(.72,.72,.2,metal,0,-.32,0,HP);ring(.66,.06,light,0,-.32,.1);add(extrude(star(5,.42,.19),.1,.04),light,0,-.32,.15)},
    ring(){ring(.72,.13,metal,0,-.3);cone(.42,.5,gem('#8ff3ff'),0,.55,0,Math.PI,0,8);cyl(.24,.42,.2,gem('#c5fbff'),0,.9,0,0,0,8);loop(4,a=>rod(.05,.3,metal,Math.cos(a)*.32,.55,Math.sin(a)*.32))},
    rocket(){add(new THREE.CapsuleGeometry(.38,1,16,36),white);cone(.4,.6,metal,0,1.0);ball(.2,C('#5cd0ff',{metalness:.5}),0,.35,.3);ring(.2,.05,metal,0,.35,.36);loop(3,a=>{const f=add(extrude(shape([[0,0],[.5,-.45],[.5,-.75],[0,-.4]]),.06,.03),metal,Math.cos(a+.5)*.5,-.62,Math.sin(a+.5)*.5);f.rotation.y=-a-.5});cone(.26,.7,glow('#ffb12e'),0,-1.15,0,Math.PI)},
    planet(){ball(.78,metal,0,0);for(const[y,r]of[[.3,.735],[-.12,.79],[-.42,.675]])ring(r,.045,light,0,y,0,HP).scale.z=1.6;for(const[R,r,m]of[[1.08,.085,light],[1.27,.05,gold]]){const o=ring(R,r,m,0,0,0,1.2,.22);o.scale.z=.5}ball(.14,white,.72,.82,.2);group.rotation.z=.12},
    sword(){const b=add(extrude(shape([[-.13,-.3],[.13,-.3],[.13,1.05],[0,1.3],[-.13,1.05]]),.05,.05),C('#eef3fb',{metalness:.55,roughness:.2}),0,.3);box(.86,.14,.16,metal,0,-.42);rod(.08,.42,dark,0,-.78);ball(.14,metal,0,-1.12);group.rotation.z=-.5},
    shield(){const s=new THREE.Shape();s.moveTo(0,1.05);s.quadraticCurveTo(.5,.8,.9,.82);s.quadraticCurveTo(.95,-.35,0,-1.1);s.quadraticCurveTo(-.95,-.35,-.9,.82);s.quadraticCurveTo(-.5,.8,0,1.05);add(extrude(s,.18,.1));const i=add(extrude(s,.2,.04),dark,0,.02,.1);i.scale.set(.78,.78,1);add(extrude(star(5,.42,.19),.08,.04),light,0,.05,.28)},
    anchor(){ring(.2,.07,metal,0,.92);rod(.09,1.35,metal,0,.02);rod(.07,.7,metal,0,.52,0,HP);const t=add(new THREE.TorusGeometry(.72,.1,16,48,Math.PI),metal,0,-.12);t.rotation.z=Math.PI;for(const s of[-1,1])cone(.2,.36,metal,s*.74,.02,0,0,s*.1)},
    key(){ring(.38,.12,metal,0,.62);rod(.09,1.1,metal,0,-.35);box(.3,.13,.1,metal,.2,-.62);box(.38,.13,.1,metal,.24,-.92);ball(.13,gem('#ff5b8a'),0,.62)},
    bulb(){ball(.62,C('#ffe58a',{emissive:'#ffc62e',emissiveIntensity:.45,roughness:.08}),0,.3);cyl(.42,.28,.4,C('#ffe58a',{emissive:'#ffc62e',emissiveIntensity:.3}),0,-.28);for(let i=0;i<4;i++)ring(.27,.05,C('#c5ccd8',{metalness:.95}),0,-.52-i*.12,0,HP);ball(.12,ink,0,-1.0)},
    book(){box(1.25,1.55,.12,metal,0,0,-.18);box(1.25,1.55,.12,metal,0,0,.2);box(1.15,1.42,.24,white,.05,0,0);box(.8,.12,.04,gold,0,.35,.3);box(.55,.08,.04,gold,0,.1,.3)},
    camera(){box(1.55,1,.45,ink);box(.6,.22,.35,ink,-.1,.62);cyl(.42,.42,.35,metal,0,-.03,.35,HP);cyl(.3,.3,.38,C('#3a57ff',{roughness:.02,metalness:.6}),0,-.03,.37,HP);ball(.09,glow('#ff4040'),.6,.32,.28);box(1.55,.12,.47,metal,0,.33)},
    gamepad(){const s=C(color,{metalness:.2});ball(.52,s,-.62,-.12).scale.set(1,1.15,.55);ball(.52,s,.62,-.12).scale.set(1,1.15,.55);box(1.1,.72,.36,s,0,.08);for(const x of[-.62,.62])rod(.11,.34,ink,x,.47,0,Math.PI/2);box(.72,.3,.1,ink,0,.08,-.24);box(.36,.11,.1,ink,-.62,.1,.3);box(.11,.36,.1,ink,-.62,.1,.3);[['#ff5a6a',.15,0],['#5ad1ff',-.15,0],['#ffd64a',0,.15],['#7dff95',0,-.15]].forEach(([h,x,y])=>ball(.075,glow(h),.62+x,.1+y,.3));for(const x of[-.24,.24])cyl(.13,.13,.14,ink,x,-.2,.26,HP)},
    guitar(){ball(.55,metal,0,-.6).scale.z=.3;ball(.42,metal,0,-.08).scale.z=.32;box(.17,1.15,.1,C('#6b4226'),0,.55,.12);box(.3,.32,.1,dark,0,1.2,.1);cyl(.16,.16,.05,ink,0,-.3,.16,HP);box(.32,.07,.08,ink,0,-.75,.2);group.rotation.z=-.55},
    drum(){cyl(.82,.82,.7,metal,0,-.15);cyl(.78,.78,.74,white,0,-.15);for(const y of[.22,-.52])ring(.83,.06,gold,0,y,0,HP);loop(8,a=>rod(.025,.6,gold,Math.cos(a)*.85,-.15,Math.sin(a)*.85));for(const s of[-1,1]){rod(.045,1,C('#c98a4b'),s*.35,.65,.2,s*.8);ball(.09,C('#c98a4b'),s*-.03,.35,.2)}},
    piano(){box(1.7,.5,.9,ink,0,-.25);for(let i=0;i<7;i++)box(.2,.1,.6,white,-.69+i*.23,.08,.2);for(const i of[0,1,3,4,5])box(.12,.12,.36,ink,-.57+i*.23,.18,.06);box(1.7,.75,.12,metal,0,.4,-.42)},
    disco(){const cs=[color,'#ffffff','#8fe9ff','#ff9be0','#fff3a8'];for(let i=1;i<10;i++){const v=i/10*Math.PI,n=Math.max(5,Math.round(20*Math.sin(v)));loop(n,(a,k)=>{const m=add(softBox(.235,.235,.05),C(cs[(k*3+i*2)%5],{metalness:.35,roughness:.12,emissive:cs[(k*3+i*2)%5],emissiveIntensity:(k+i)%4?.08:.55}),Math.sin(v)*Math.cos(a)*.84,Math.cos(v)*.84-.1,Math.sin(v)*Math.sin(a)*.84);m.lookAt(Math.sin(v)*Math.cos(a)*4,Math.cos(v)*4-.1,Math.sin(v)*Math.sin(a)*4)})}ball(.8,C('#8f86b8'),0,-.1);cyl(.13,.17,.16,gold,0,.84);rod(.025,.22,gold,0,1.02)},
    bell(){const p=[[0,.85],[.22,.82],[.42,.6],[.48,.1],[.62,-.35],[.85,-.6],[.8,-.68],[0,-.62]].map(q=>new THREE.Vector2(...q));add(new THREE.LatheGeometry(p,56),metal).material.side=THREE.DoubleSide;ball(.18,dark,0,-.72);ring(.14,.05,metal,0,.95)},
    cane(){const pts=[];for(let i=0;i<=20;i++){const a=i/20*Math.PI;pts.push(new THREE.Vector3(Math.cos(a)*.42,.55+Math.sin(a)*.42,0))}for(let i=1;i<=14;i++)pts.push(new THREE.Vector3(-.42,.55-i*.12,0));const c=new THREE.CatmullRomCurve3(pts);add(new THREE.TubeGeometry(c,90,.16,16),white);for(let i=0;i<11;i++){const t=(i+.5)/11,p=c.getPointAt(t),d=c.getTangentAt(t),m=add(new THREE.TorusGeometry(.135,.055,10,28),C('#ff3b4e'),p.x,p.y,p.z);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d);m.rotateX(.35)}},
    snowman(){ball(.6,white,0,-.55);ball(.42,white,0,.25);ball(.3,white,0,.8);cone(.06,.3,C('#ff8a2b'),0,.8,.4,HP);for(const s of[-1,1]){ball(.04,ink,s*.1,.9,.27);rod(.035,.6,C('#6b4226'),s*.62,.42,0,-s*.9)}cyl(.24,.24,.32,metal,0,1.14);cyl(.38,.38,.05,metal,0,.98);for(const y of[.35,.15])ball(.045,ink,0,y,.41);ring(.3,.08,C('#ff4458'),0,.56,0,HP)},
    gift(){box(1.35,1.1,1.1,metal,0,-.25);box(1.5,.28,1.25,metal,0,.42);box(.26,1.12,1.14,light,0,-.25);box(.28,.3,1.29,light,0,.42);for(const s of[-1,1])ring(.26,.09,light,s*.27,.78,0,0,s*.5);ball(.12,light,0,.65)},
    tree(){for(const[r,h,y]of[[.85,.8,-.35],[.66,.72,.12],[.44,.62,.58]])cone(r,h,C('#23a35b',{roughness:.6}),0,y);cyl(.13,.16,.35,C('#7b4a2a'),0,-.92);add(extrude(star(5,.2,.09),.05,.02),glow('#ffd34a'),0,1.02);loop(16,(a,i)=>{const y=-.62+(i%4)*.36,r=.78-(i%4)*.2;ball(.075,glow(['#ff4f64','#4fc9ff','#ffd34a','#c67bff'][i%4]),Math.cos(a+i)*r,y,Math.sin(a+i)*r)})},
    mushroom(){const p=[[0,.75],[.45,.65],[.8,.3],[.92,-.05],[.8,-.14],[0,-.1]].map(q=>new THREE.Vector2(...q));add(new THREE.LatheGeometry(p,48),metal,0,.15);cyl(.26,.36,.85,white,0,-.45);[[0,.88,.15],[.5,.6,.35],[-.45,.55,.45],[.1,.52,.72],[-.65,.32,.55],[.72,.3,.45]].forEach(([x,y,z])=>ball(.11,white,x,y,z*.95))},
    flower(){loop(8,a=>{const m=ball(.32,metal,Math.cos(a)*.6,.2+Math.sin(a)*.6,0);m.scale.set(1.25,.72,.35);m.rotation.z=a});ball(.32,gold,0,.2,.12).scale.z=.6;rod(.06,.7,C('#4fb866'),0,-.85);ball(.24,C('#4fb866'),.24,-.85).scale.set(1.2,.5,.25)},
    butterfly(){for(const s of[-1,1]){const a=ball(.58,metal,s*.58,.38);a.scale.set(1,.85,.1);a.rotation.z=s*.6;const b=ball(.42,light,s*.45,-.42);b.scale.set(.9,1,.12);b.rotation.z=-s*.5;ball(.17,light,s*.68,.45,.07).scale.z=.2;rod(.02,.4,ink,s*.16,.85,0,-s*.4);ball(.05,ink,s*.26,1.08)}rod(.1,.9,ink)},
    fish(){ball(.62,metal,.12,0).scale.set(1.25,.8,.5);const t=add(extrude(shape([[0,0],[-.6,.5],[-.45,0],[-.6,-.5]]),.08,.05),light,-.92,0);ball(.12,white,.55,.14,.26);ball(.06,ink,.6,.14,.36);const f=add(extrude(shape([[-.3,0],[.3,0],[-.1,.45]]),.05,.04),light,.05,.62);for(const x of[-.12,-.4])ball(.5,light,x,0,0).scale.set(.12,x<-.3?.78:.96,.66)},
    ghost(){const p=[[0,1],[.35,.92],[.62,.6],[.68,0],[.7,-.75],[.55,-.9],[0,-.8]].map(q=>new THREE.Vector2(...q));add(new THREE.LatheGeometry(p,48),C(color,{emissive:color,emissiveIntensity:.18}));for(const s of[-1,1])ball(.11,ink,s*.24,.35,.58).scale.y=1.4;ball(.1,ink,0,.02,.66);loop(7,a=>ball(.2,C(color),Math.cos(a)*.52,-.85,Math.sin(a)*.52))},
    skull(){ball(.72,metal,0,.25).scale.z=.9;box(.68,.42,.5,metal,0,-.5,.1);for(const s of[-1,1])ball(.2,ink,s*.27,.18,.52).scale.z=.6;cone(.09,.18,ink,0,-.1,.66);for(let i=-2;i<3;i++)box(.025,.26,.04,ink,i*.13,-.58,.39)},
    dice(){box(1.25,1.25,1.12,metal);const d=(x,y,z)=>ball(.11,white,x,y,z);d(0,0,.62);for(const[x,y]of[[-1,1],[1,-1],[1,1],[-1,-1]])d(x*.35,y*.35,.6);for(const[y,z]of[[.3,.3],[-.3,-.3],[0,0]]){d(.65,y,z);d(y,.65,z)}},
    cube(){const cs=['#ff4b4b','#ffd23d','#3dd17a','#3d8bff','#ff8f3d','#ffffff'];for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)add(softBox(.42,.42,.42),C(cs[Math.abs(x*7+y*5+z*3+20)%6]),x*.46,y*.46,z*.46)},
    hourglass(){for(const y of[.95,-.95])cyl(.68,.68,.14,metal,0,y);const p=[[.5,.85],[.52,.5],[.08,0],[.52,-.5],[.5,-.85]].map(q=>new THREE.Vector2(...q));add(new THREE.LatheGeometry(p,40),new THREE.MeshPhysicalMaterial({color:'#dff6ff',transparent:true,opacity:.35,roughness:.03,clearcoat:1,side:2}));cone(.42,.5,glow('#ffc54a'),0,-.58);cone(.3,.35,glow('#ffc54a'),0,.3,0,Math.PI);loop(3,a=>rod(.05,1.6,metal,Math.cos(a)*.6,0,Math.sin(a)*.6))},
    clock(){cyl(.92,.92,.24,metal,0,0,0,HP);cyl(.78,.78,.26,white,0,0,.01,HP);loop(12,a=>ball(.045,ink,Math.cos(a)*.64,Math.sin(a)*.64,.15));rod(.045,.32,ink,0,.18,.18);rod(.035,.46,metal,.2,.14,.2,-.95);ball(.08,metal,0,0,.2);for(const s of[-1,1])ball(.24,metal,s*.6,.9)},
    umbrella(){const u=add(new THREE.SphereGeometry(.95,8,12,0,TAU,0,HP),metal,0,.1);u.material.side=2;u.scale.y=.8;rod(.04,1.4,dark,0,-.2);const h=add(new THREE.TorusGeometry(.17,.045,10,24,Math.PI),dark,.17,-.92);h.rotation.z=Math.PI;ball(.07,light,0,.92)},
    coffee(){cyl(.56,.44,1,metal,0,-.2);cyl(.5,.5,.03,C('#5a3218'),0,.31);const h=ring(.28,.08,metal,.62,-.15);cyl(.85,.75,.08,light,0,-.76);for(const x of[-.18,.14]){const c=new THREE.CatmullRomCurve3([[x,.45,0],[x+.13,.65,0],[x-.1,.85,0],[x+.06,1.08,0]].map(p=>new THREE.Vector3(...p)));add(new THREE.TubeGeometry(c,24,.045,8),white)}},
    donut(){ring(.58,.32,C('#d99a55'));const g=ring(.58,.33,metal,0,0,.06);g.scale.z=.85;loop(18,(a,i)=>{const r=.45+(i%3)*.13,m=rod(.03,.1,C(['#fff','#5ad1ff','#ffe14d','#8dff8a'][i%4]),Math.cos(a)*r,Math.sin(a)*r,.36,a*2.3)})},
    pizza(){add(extrude(shape([[0,-1.05],[.75,.62],[-.75,.62]]),.12,.05),C('#ffcf5a'));rod(.17,1.35,C('#c9813c'),0,.68,0,HP);[[0,-.35],[.28,.2],[-.3,.28]].forEach(([x,y])=>cyl(.17,.17,.06,C('#e0402f'),x,y,.13,HP));[[.1,.42],[-.1,-.02]].forEach(([x,y])=>ball(.06,C('#58b04c'),x,y,.14))},
    icecream(){cone(.45,1.1,C('#d99a55',{roughness:.6}),0,-.55,0,Math.PI);ball(.46,metal,0,.2);ball(.38,light,.05,.62);ball(.12,C('#ff3148'),.06,1.03);rod(.05,.55,C('#7a4325'),.35,.8,0,-.4)},
    cherry(){for(const[x,y]of[[-.42,-.5],[.42,-.38]]){ball(.42,metal,x,y);const c=new THREE.CatmullRomCurve3([[x,y+.36,0],[x*.7,.3,0],[.1,.95,0]].map(p=>new THREE.Vector3(...p)));add(new THREE.TubeGeometry(c,20,.04,8),C('#5b8f3a'))}const l=ball(.34,C('#5fc75a'),.42,.88);l.scale.set(1.2,.5,.18);l.rotation.z=.4},
    infinity(){const c=new THREE.CatmullRomCurve3(Array.from({length:40},(_,i)=>{const t=i/40*TAU,d=1+Math.sin(t)**2;return new THREE.Vector3(1.05*Math.cos(t)/d,1.15*Math.sin(t)*Math.cos(t)/d,.18*Math.sin(t))}),true);add(new THREE.TubeGeometry(c,160,.17,20,true))},
    atom(){ball(.22,glow(color),0,0);for(let i=0;i<3;i++){const g=new THREE.Group();g.rotation.z=i*Math.PI/3;group.add(g);const r=new THREE.Mesh(new THREE.TorusGeometry(.95,.035,10,72),metal);r.scale.y=.36;g.add(r);const e=new THREE.Mesh(new THREE.SphereGeometry(.1,20,14),light);e.position.set(.95*Math.cos(i*2+1),.34*Math.sin(i*2+1),0);g.add(e)}},
    ufo(){ball(.95,metal,0,-.15).scale.y=.3;ball(.48,C('#a8f0ff',{roughness:.03,metalness:.3,transparent:true,opacity:.75}),0,.08);loop(9,a=>ball(.08,glow('#ffe45c'),Math.cos(a)*.78,-.2,Math.sin(a)*.78));cone(.6,.85,new THREE.MeshBasicMaterial({color:'#9dffcf',transparent:true,opacity:.28}),0,-.78)},
    sun(){ball(.58,glow(color),0,0);loop(12,(a,i)=>{const m=cone(.13,.4,metal,Math.cos(a)*.88,Math.sin(a)*.88,0,0,a-HP)})},
    cloud(){for(const[x,y,r]of[[-.6,0,.4],[0,.22,.55],[.58,.04,.42],[.1,-.12,.45],[-.3,-.12,.4]])ball(r,white,x,y);add(extrude(shape([[.1,.35],[-.25,-.12],[0,-.12],[-.1,-.5],[.28,.05],[.02,.05]]),.1,.04),metal,.02,-.72,.1)},
    rainbow(){['#ff5a5a','#ffa23d','#ffe14d','#5fd97a','#4db4ff','#a779ff'].forEach((h,i)=>add(new THREE.TorusGeometry(1-i*.115,.062,14,56,Math.PI),C(h),0,-.3));for(const s of[-1,1])for(const[x,y,r]of[[0,0,.24],[.2,-.06,.18],[-.2,-.06,.18]])ball(r,white,s*.72+x,-.4+y,.05)},
    leaf(){const s=new THREE.Shape();s.moveTo(0,-.9);s.quadraticCurveTo(1,-.3,0,1.05);s.quadraticCurveTo(-1,-.3,0,-.9);add(extrude(s,.12,.09));rod(.035,1.5,light,0,-.1,.18);for(const y of[-.4,0,.4])for(const t of[-1,1])rod(.022,.26,light,t*.16,y,.17,-t*.9)},
    wave(){for(let i=0;i<9;i++){const h=.25+Math.abs(Math.sin(i*1.25+.6))*.95;rod(.075,h*1.35,i%2?light:metal,-.88+i*.22,0)}},
    cat(){ball(.72,metal,0,-.1).scale.set(1.1,.95,.8);for(const s of[-1,1]){cone(.32,.6,metal,s*.52,.62,0,0,-s*.25,4);cone(.18,.36,C('#ff9fb4'),s*.52,.6,.14,0,-s*.25,4);ball(.12,ink,s*.29,0,.55).scale.y=1.3;ball(.035,white,s*.26,.05,.66);for(const y of[-.22,-.32])rod(.012,.42,ink,s*.66,y,.5,HP+s*(y+.27)*3)}ball(.075,C('#ff7f9f'),0,-.2,.62)},
    magnet(){const t=add(new THREE.TorusGeometry(.6,.24,20,48,Math.PI),metal,0,.15);for(const s of[-1,1]){cyl(.24,.24,.55,metal,s*.6,-.12);cyl(.245,.245,.3,C('#e8edf5',{metalness:.9}),s*.6,-.52)}},
    lock(){box(1.2,.95,.45,metal,0,-.35);const t=add(new THREE.TorusGeometry(.38,.1,16,40,Math.PI),light,0,.35);for(const s of[-1,1])cyl(.1,.1,.35,light,s*.38,.2);cyl(.13,.13,.1,ink,0,-.28,.28,HP);box(.09,.3,.08,ink,0,-.45,.28)},
    feather(){const c=add(extrude((()=>{const s=new THREE.Shape();s.moveTo(-.05,-.7);s.quadraticCurveTo(-.65,.2,.1,1.15);s.quadraticCurveTo(.55,.3,.05,-.7);return s})(),.04,.05),metal);rod(.03,1.9,light,0,-.1,.1);group.rotation.z=-.4},
    crystal(){for(const[x,y,h,r,z]of[[0,0,1.5,.36,0],[-.5,-.35,.95,.25,-.28],[.5,-.3,1.05,.26,.25],[.12,-.5,.7,.2,.05]]){const g=gem(color);cyl(r,r*.85,h*.6,g,x,y-.15,0,0,z,6);const t=cone(r,h*.4,g,x-Math.sin(z)*h*.5,y-.15+Math.cos(z)*h*.5,0,0,z,6)}cyl(.75,.85,.22,dark,0,-.95,0,0,0,7)},
    boombox(){box(1.8,.95,.5,ink,0,-.1);for(const s of[-1,1]){ring(.3,.06,metal,s*.55,-.12,.32);cone(.28,.14,light,s*.55,-.12,.32,HP);ball(.1,ink,s*.55,-.12,.4)}box(.42,.3,.06,C('#51e0ff',{emissive:'#1a9dc4',emissiveIntensity:.6}),0,.05,.3);const h=add(new THREE.TorusGeometry(.62,.055,12,40,Math.PI),metal,0,.38);h.scale.y=.6},
    wavecat(){for(const s of[-1,1]){const e=add(extrude(shape([[-.36,-.3],[.36,-.3],[s*.1,.52]]),.16,.06),metal,s*.58,.74,0);e.rotation.z=-s*.32;const i=add(extrude(shape([[-.2,-.18],[.2,-.18],[s*.06,.28]]),.1,.03),C('#ffb3d9'),s*.57,.72,.12);i.rotation.z=-s*.32}cyl(.98,.98,.26,metal,0,-.1,0,HP);ring(.92,.07,gold,0,-.1,.12);cyl(.84,.84,.3,dark,0,-.1,0,HP);
      const w=new THREE.CatmullRomCurve3([[-.62,.12],[-.36,-.38],[-.02,.1],[.32,-.38],[.6,.12]].map(([x,y])=>new THREE.Vector3(x,y,.2)));add(new THREE.TubeGeometry(w,60,.105,14),white);for(const x of[-.62,.6])ball(.105,white,x,.12,.2);for(const s of[-1,1])ball(.07,glow('#8ff3ff'),s*.3,.32,.2)},
    wheel(){ring(.82,.2,ink);ring(.6,.06,C('#dfe6f0',{metalness:.9}));cyl(.2,.2,.34,metal,0,0,0,HP);loop(5,a=>{const b=box(.13,.5,.1,metal,-Math.sin(a)*.38,Math.cos(a)*.38,0,a)});loop(18,a=>{const b=box(.12,.1,.36,ink,Math.cos(a)*1.01,Math.sin(a)*1.01,0,a)});ball(.09,light,0,0,.18)},
    helm(){ring(.62,.1,metal);ring(.62,.03,gold,0,0,.1);cyl(.2,.2,.26,metal,0,0,0,HP);ball(.09,gold,0,0,.16);loop(8,a=>{rod(.055,.62,metal,Math.cos(a)*.5,Math.sin(a)*.5,0,a-HP);rod(.085,.2,metal,Math.cos(a)*.95,Math.sin(a)*.95,0,a-HP)})},
    finish(){for(const s of[-1,1]){const g=new THREE.Group();g.rotation.z=-s*.42;g.position.set(s*.1,-.25,s*.1);group.add(g);const p=new THREE.Mesh(new THREE.CapsuleGeometry(.045,2,8,16),gold);g.add(p);for(let y=0;y<4;y++)for(let x=0;x<5;x++){const q=new THREE.Mesh(softBox(.205,.205,.05),(x+y)%2?ink:white);q.position.set(s*(.14+x*.2),.92-y*.2,.07*Math.sin(x*1.3));g.add(q)}}},
    palm(){const sand=ball(.95,C('#ffe0a0',{roughness:.9}),0,-.95);sand.scale.set(1.1,.3,.8);cyl(1.18,1.1,.16,C('#2fb9dc'),0,-1.02).scale.z=.85;for(let i=0;i<7;i++)cyl(.09,.13,.26,C('#a8703f',{roughness:.8}),-.1+.035*i*i*.35,-.68+i*.23,0,0,-.05*i);loop(7,a=>{const l=ball(.5,metal,.33+Math.cos(a)*.44,.88-.1*Math.abs(Math.cos(a)),Math.sin(a)*.44);l.scale.set(1.05,.11,.3);l.rotation.set(0,-a,0);l.rotateZ(-.42)});for(const s of[-1,1])ball(.11,C('#6b3f1e'),.33+s*.13,.76,.12);ball(.24,glow('#ffd34a'),-.72,.85,-.2)},
    bug(){
      const body=ball(.75,metal,0,-.1); body.scale.set(.85,1.05,.6);
      ball(.36,dark,0,.82); add(softBox(.05,1.4,.1),dark,0,-.1,.43);
      for(const s of [-1,1]){ for(const [y,r] of [[.35,.4],[-.1,0],[-.55,-.4]]) add(new THREE.CapsuleGeometry(.055,.5,6,12),dark,s*.82,y).rotation.z=s*(-Math.PI/2+r);
        ball(.14,dark,s*.3,.15,.38); ball(.11,dark,s*.28,-.4,.36);
        add(new THREE.CapsuleGeometry(.035,.35,6,12),dark,s*.2,1.2).rotation.z=-s*.5; }
    },
    heart(){
      const s=new THREE.Shape(); s.moveTo(0,-1);
      s.bezierCurveTo(-1.5,-.1,-1.1,1.1,-.45,1); s.bezierCurveTo(-.15,.98,0,.7,0,.55);
      s.bezierCurveTo(0,.7,.15,.98,.45,1); s.bezierCurveTo(1.1,1.1,1.5,-.1,0,-1);
      add(extrude(s,.35,.16));
    },
    paw(){
      // лапка: мягкое основание, гладкая подушечка и четыре пальчика по дуге
      const fur=C('#fff0e2',{roughness:.6}), skin=C(color,{roughness:.35});
      const soft=(r,m,x,y,z,sx,sy,sz,rz=0)=>{const o=ball(r,m,x,y,z);o.scale.set(sx,sy,sz);o.rotation.z=rz;return o};
      soft(1,fur,0,-.05,-.12,1.08,1.08,.34);
      soft(.5,skin,0,-.4,.2,1.2,.92,.45);
      for(const [x,y,a] of[[-.68,.14,.55],[-.27,.52,.16],[.27,.52,-.16],[.68,.14,-.55]])soft(.21,skin,x,y,.22,.85,1.15,.6,a);
    },
    note2(){const m=C(color,{metalness:.4});for(const [x,y] of[[-.55,-.7],[.55,-.5]]){const h=ball(.36,m,x,y);h.scale.set(1.2,.85,.8);h.rotation.z=.35;rod(.075,1.35,m,x+.34,y+.75)}box(1.2,.24,.16,m,.34,.86,0,.18)},
    hourglass(){const g=C('#cfefff',{transparent:true,opacity:.45}),sand=C(color);for(const s of[-1,1]){cyl(.78,.78,.14,gold,0,s*1.05);cyl(s>0?.58:.08,s>0?.08:.58,.95,g,0,s*.5);for(const x of[-.66,.66])rod(.05,1.9,gold,x,0)}cyl(.06,.42,.42,sand,0,-.74);cyl(.34,.06,.28,sand,0,.3)},
    trophy(){const m=C(color,{metalness:.9,roughness:.2});cyl(.72,.3,.95,m,0,.5);ring(.72,.07,m,0,.98,0,Math.PI/2);for(const s of[-1,1])ring(.3,.075,m,s*.72,.55);cyl(.12,.16,.55,m,0,-.25);cyl(.4,.52,.2,m,0,-.6);box(1,.34,.7,C('#5a3420'),0,-.9)},
    lantern(){const m=C('#3b3f4a',{metalness:.8}),l=C(color,{emissive:color,emissiveIntensity:.8});cyl(.42,.42,1,l,0,-.1);for(const x of[-.46,0,.46])rod(.045,1,m,x,-.1,x?0:.45);cyl(.6,.6,.16,m,0,-.75);cyl(.22,.66,.4,m,0,.66);ring(.24,.05,m,0,1.08)},
    bigheart(){const h=new THREE.Shape();h.moveTo(0,-1);h.bezierCurveTo(-1.6,.05,-.95,1.35,0,.5);h.bezierCurveTo(.95,1.35,1.6,.05,0,-1);add(extrude(h,.34,.18),C(color,{metalness:.3}));ball(.13,C('#ffffff'),-.5,.42,.36).scale.set(1,1.6,.3)},
    globe(){ball(.86,C(color),0,.12);for(const [x,y,z,r] of[[-.35,.45,.62,.32],[.4,.05,.68,.3],[-.1,-.35,.68,.24],[.55,.55,.3,.22]])ball(r,C('#5fcf7a',{roughness:.7}),x,y,z).scale.z=.5;ring(1.04,.055,gold,0,.12,0,0,.4);cyl(.08,.08,.34,gold,0,-.9);cyl(.42,.55,.16,gold,0,-1.1)},
    star(){ add(extrude(star(5,1.05,.48),.3,.12)); },
    vinyl(){
      const turn=m=>{m.rotation.x=Math.PI/2;return m};
      const black=new THREE.MeshPhysicalMaterial({color:'#101014',metalness:.5,roughness:.3,clearcoat:1});
      turn(add(new THREE.CylinderGeometry(1.1,1.1,.1,96),black));
      for(let r=.55;r<1.05;r+=.1) for(const z of [.05,-.05]) add(new THREE.TorusGeometry(r,.012,8,96),dark,0,0,z);
      turn(add(new THREE.CylinderGeometry(.42,.42,.13,64))); turn(add(new THREE.CylinderGeometry(.07,.07,.16,32),light));
    },
    headphones(){
      add(new THREE.TorusGeometry(.85,.1,20,64,Math.PI),metal,0,.05);
      for(const s of [-1,1]){ const cup=add(new THREE.CylinderGeometry(.38,.38,.28,40),metal,s*.85,-.2); cup.rotation.z=Math.PI/2;
        const pad=add(new THREE.TorusGeometry(.28,.12,16,40),dark,s*.66,-.2); pad.rotation.y=Math.PI/2; }
    },
    flame(){
      const s=new THREE.Shape(); s.moveTo(0,-1); s.bezierCurveTo(-1,-1,-1,0,-.55,.4); s.bezierCurveTo(-.45,.1,-.25,.1,-.2,.2);
      s.bezierCurveTo(-.3,.7,0,1,.25,1.2); s.bezierCurveTo(.2,.7,.85,.4,.8,-.25); s.bezierCurveTo(.8,-.8,.4,-1,0,-1);
      add(extrude(s,.3,.1)); const inner=add(extrude(s,.55,.06),light,.03,-.38); inner.scale.set(.48,.48,1);
    },
    moon(){
      const s=new THREE.Shape(); s.absarc(0,0,1,Math.PI*.32,Math.PI*1.68,false); s.absarc(.42,0,.86,Math.PI*1.62,Math.PI*.38,true);
      add(extrude(s,.3,.08),metal,-.15); const little=add(extrude(star(5,.3,.13),.12,.04),light,.62,.3); little.rotation.z=.2;
    },
    diamond(){
      const flat=new THREE.MeshPhysicalMaterial({color:base,metalness:.25,roughness:.05,clearcoat:1,flatShading:true});
      add(new THREE.CylinderGeometry(.62,1,.42,10),flat,0,.55); const low=add(new THREE.ConeGeometry(1,1.3,10),flat,0,-.31); low.rotation.x=Math.PI;
    },
    bolt(){ add(extrude(shape([[.2,1.1],[-.65,-.1],[-.08,-.1],[-.25,-1.1],[.65,.2],[.08,.2]]),.3,.09)); },
    mic(){
      add(new THREE.CapsuleGeometry(.25,1,12,36),metal,0,-.35);
      ball(.44,dark,0,.66);
      for(let i=-4;i<=4;i++) add(new THREE.TorusGeometry(Math.sqrt(.44**2-(i*.08)**2),.014,8,44),light,0,.66+i*.08).rotation.x=Math.PI/2;
      add(new THREE.TorusGeometry(.246,.03,10,36),light,0,.15).rotation.x=Math.PI/2;
    },
    cassette(){
      add(extrude(shape([[-1,-.62],[1,-.62],[1,.62],[-1,.62]]),.24,.085));
      add(softBox(1.48,.55,.055),dark,0,.12,.17);
      for(const x of [-.43,.43]){
        add(new THREE.TorusGeometry(.18,.052,12,32),light,x,.12,.21);
        for(let i=0;i<6;i++){const a=i*Math.PI/3;ball(.026,light,x+.12*Math.cos(a),.12+.12*Math.sin(a),.23);}
      }
      add(softBox(.9,.10,.08),light,0,-.3,.18);
    },
    compass(){
      for(const [r,h,z,mat] of [[.94,.27,0,metal],[.78,.1,.15,dark]])add(new THREE.CylinderGeometry(r,r,h,64),mat,0,0,z).rotation.x=Math.PI/2;
      add(new THREE.TorusGeometry(.82,.045,12,56),light,0,0,.18);
      add(extrude(shape([[0,.68],[-.15,0],[0,-.55],[.15,0]]),.07,.02),light,0,0,.24).rotation.z=-.36;
      ball(.07,metal,0,0,.32);
    },
    speaker(){
      add(extrude(shape([[-.68,-1],[.68,-1],[.68,1],[-.68,1]]),.43,.09),dark);
      for(const [y,r] of [[-.35,.43],[.55,.24]]){
        add(new THREE.TorusGeometry(r,.066,14,44),metal,0,y,.28);
        add(new THREE.ConeGeometry(r,.13,44),light,0,y,.28).rotation.x=Math.PI/2;
        ball(r*.32,dark,0,y,.38).scale.z=.35;
      }
    },
    trophy(){
      add(new THREE.CylinderGeometry(.62,.39,.27,40),dark,0,-.83);
      add(new THREE.CylinderGeometry(.12,.19,.53,32),metal,0,-.47);
      add(new THREE.LatheGeometry([[0,-.24],[.29,-.24],[.49,-.05],[.62,.25],[.66,.62],[.58,.62],[.54,.3],[.41,.02],[.22,-.12],[0,-.12]].map(p=>new THREE.Vector2(...p)),48),metal);
      for(const s of [-1,1]) add(new THREE.TorusGeometry(.31,.057,12,40),light,s*.55,.28).scale.x=.8;
    },
    note(){for(const[x,y]of[[-.5,-.72],[.52,-.55]]){const h=ball(.34,metal,x,y);h.scale.set(1.2,.85,.7);h.rotation.z=.35;rod(.07,1.35,metal,x+.3,y+.72)}const b=add(extrude(shape([[-.28,.62],[.9,.8],[.9,1.12],[-.28,.94]]),.16,.05),metal);b.position.set(.31,.86,0)},
    snow(){
      for(let i=0;i<6;i++){ const arm=new THREE.Group(); arm.rotation.z=i*Math.PI/3; group.add(arm);
        const rod=(len,x,y,rz)=>{const m=new THREE.Mesh(new THREE.CapsuleGeometry(.065,len,6,12),metal);m.position.set(x,y,0);m.rotation.z=rz;arm.add(m)};
        rod(.95,0,.55,0); for(const s of [-1,1]) rod(.28,s*.15,.75,-s*.8); }
      ball(.2,light,0,0);
    },
  };
  (models[model]||models.star)();
  if(model==='trophy' && color!=='#ffcb61'){
    add(extrude(star(5,.25,.13),.04,.02),light,0,.43,.63);
  }
  // Значки одного размера, даже если модель собрана крупнее или мельче.
  const span = new THREE.Box3().setFromObject(group), mid = span.getCenter(new THREE.Vector3());
  const outer = new THREE.Group(); group.position.sub(mid); outer.add(group); 
  if(model==='hourglass' && color==='#c98a4b')for(const sign of [-1,1])for(let i=0;i<3;i++)ball(.19-i*.025,light,sign*(.58+i*.12),.1+i*.16,.07);
  return setting(model,base,outer);
}

/** Мягкие студийные отражения: без них металл выглядит плоским. */
export function studio(renderer) {
  const room = new THREE.Scene(); room.background = new THREE.Color('#2a2833');
  const lamp = (w,h,x,y,z,c,k) => { const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide})); m.position.set(x,y,z); m.lookAt(0,0,0); room.add(m); };
  lamp(1.1,6,3,5,5,'#fff3dc',2.4); lamp(6,.6,0,-3,3,'#94cbff',1.8); lamp(7,3,0,7,3,'#ffffff',7); lamp(3,6,-7,1,3,'#cfe0ff',4); lamp(2,6,7,1,2,'#ffe2c4',4.5); lamp(6,2,0,-6,2,'#8f7cff',1.2); lamp(5,2,0,2,-8,'#ffffff',3);
  const maker = new THREE.PMREMGenerator(renderer), map = maker.fromScene(room,.03).texture;
  room.traverse(o=>{o.geometry?.dispose();o.material?.dispose()}); maker.dispose();
  return map;
}
// Same studio for the wardrobe, pins and offline thumbnails.
// Generated by tools/bake-studio.cjs from studio(). Keep one CPU copy for all contexts.
async function readStudio(){
  const response=await fetch(new URL('./studio.bin',import.meta.url));
  if(!response.ok) return null;
  const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return bytes.byteLength===768*1024*8?new Uint16Array(bytes):null;
}
const pixels=typeof window==='undefined'?null:await readStudio().catch(()=>null);
function environment(renderer){
  if(!pixels)return studio(renderer);
  const texture=new THREE.DataTexture(pixels,768,1024,THREE.RGBAFormat,THREE.HalfFloatType);
  texture.mapping=THREE.CubeUVReflectionMapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}
export function lightStudio(scene,renderer){
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=.86;
  scene.environment=environment(renderer);
  scene.environmentIntensity=.68;
  scene.add(new THREE.HemisphereLight('#fff8f1','#9088ab',.82));
  function light(position,color,intensity){
    const l=new THREE.DirectionalLight(color,intensity);
    l.position.set(...position);scene.add(l);return l;
  }
  light([-4,7,6],'#fff4e6',2.05);
  light([5,2,4],'#c9ddff',.92);
  const rim=light([3,5,-5],'#ffffff',2.55);
  const sync=()=>{
    const css=getComputedStyle(document.body);
    const color=css.getPropertyValue('--accent').trim();
    rim.color.set(0xfffaff);
    if(THREE.Color.NAMES?.[color]||/^(#|rgb|hsl)/.test(color))rim.color.lerp(new THREE.Color(color),.38);
  };
  sync();
  window.addEventListener('plus:look',sync);
  return ()=>window.removeEventListener('plus:look',sync);
}

// Fit visible geometry, ignoring hidden costumes, ground shadows and particles.
export function frameModel(camera,object,tilt=0,padding=1.12){
  object.updateMatrixWorld(true);
  const bounds=new THREE.Box3(),part=new THREE.Box3();
  object.traverseVisible(o=>{
    if(!o.isMesh||o.userData.ground)return;
    const g=o.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    bounds.union(part.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
  });
  if(bounds.isEmpty())return;
  const mid=bounds.getCenter(new THREE.Vector3()),half=bounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
  const distance=half.z+padding*Math.max(half.x/camera.aspect,half.y+tilt*half.z)/Math.tan(camera.fov*Math.PI/360);
  camera.position.set(mid.x,mid.y+distance*tilt,mid.z+distance);
  camera.lookAt(mid);
  camera.updateProjectionMatrix();
}

function stage(canvas,size,alwaysKeep) {
  const renderer = new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:alwaysKeep});
  renderer.setPixelRatio(alwaysKeep?1:Math.min(Math.max(1.4,devicePixelRatio),2));
  renderer.setSize(size,size,false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const disposeLights=lightStudio(scene,renderer);
  const camera = new THREE.PerspectiveCamera(32,1,.1,30);
  return {renderer,scene,camera,disposeLights};
}
const free = group => group.traverse(o=>{ o.geometry?.dispose(); o.material?.dispose(); });

const cache = new Map();
let shots;
// Картинки каталога лежат готовыми файлами: сетка открывается сразу и не занимает видеокарту.
const ready = () => ready.set ||= new Set(Object.values(globalThis.meowRewardsCatalog?.badges||{}).map(b=>b.model+b.color));
/** Картинка модели для сетки значков и подписи рядом с ником. */
export function thumbnail(model,color,alive=false) {
  if(model==='kotik')return new URL('thumbs/kotik-9adcff.webp',import.meta.url).href;
  const key = model+color;
  if (!alive && ready().has(key)) return new URL('thumbs/'+model+'-'+color.slice(1).toLowerCase()+'.webp',import.meta.url).href;
  if (!cache.has(key)) {
    shots ||= stage(document.createElement('canvas'),320,true);
    const group = build(model,color);
    group.rotation.set(.075,-.12,-.02);
    shots.scene.add(group);frameModel(shots.camera,group,0,1.055);
    shots.renderer.render(shots.scene,shots.camera);
    cache.set(key,shots.renderer.domElement.toDataURL());
    shots.scene.remove(group); free(group);
  }
  return cache.get(key);
}

/** Крупная модель: вращается сама, можно крутить мышью. */
export function createViewer(canvas,{still=false}={}) {
  const {renderer,scene,camera,disposeLights} = stage(canvas,320,false);
  let group, frame = 0, drag = null, spin = 0, before = 0, deadline=0;
  const wake=()=>{if(!frame)frame=window.meowFrames.request(draw)};
  const draw = now => {
    frame=0;
    if (!group || !canvas.isConnected) return;
    const steps=before?Math.min(6,(now-before)*.06):1;
    before=now;
    if (!drag) {
      const ease=1-Math.pow(.95,steps);
      const decay=Math.pow(.94,steps);
      const target=still?0:Math.sin(now/1350)*.37;
      group.rotation.y+=(target-group.rotation.y)*ease+spin*.94*(1-decay)/.06;
      spin*=decay;
      group.rotation.x+=(.09-group.rotation.x)*ease;
      if(!still||Math.abs(spin)>.0001||Math.abs(group.rotation.y)>.001||Math.abs(group.rotation.x-.09)>.001)
        frame=window.meowFrames.request(draw,deadline=window.meowFrames.nextFrame(now,deadline,1000/60));
    }
    renderer.render(scene,camera);
  };
  canvas.onpointerdown = e => { drag={x:e.clientX,y:e.clientY}; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = e => {
    if (!drag || !group) return;
    wake();spin = (e.clientX-drag.x)*.01; group.rotation.y += spin;
    group.rotation.x = Math.max(-1.2,Math.min(1.2,group.rotation.x+(e.clientY-drag.y)*.01));
    drag = {x:e.clientX,y:e.clientY};
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => { drag = null;wake(); };
  frame = window.meowFrames.request(draw);
  return {
    show(model,color) { wake(); if(group){scene.remove(group);free(group)} group=build(model,color); scene.add(group);frameModel(camera,group,0,1.1);group.rotation.set(.12,-.32,0); },
    destroy() { canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=null;window.meowFrames.cancel(frame); if(group)free(group); disposeLights();scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

export async function showAward(canvas,model,color,still=false){
  if(model==='kotik'){
    const {createCat}=await import('../plus/cat.mjs');
    return createCat(canvas,{auto:!still,free:true,mode:{glass:true,winter:true,air:'snow',fur:'pearl',wear:{head:'santa'}}});
  }
  const viewer=createViewer(canvas,{still});
  viewer.show(model,color);
  return viewer;
}
