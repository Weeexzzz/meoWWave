import {softBox} from '../rewards/scene.mjs';
// Летние острова и транспорт Мяувика. Всё собирается из примитивов, «вперёд» у транспорта это +z.
import * as THREE from '../assets/vinyl/three.mjs';
const TAU=Math.PI*2,HP=Math.PI/2,V=(x,y,z)=>new THREE.Vector3(x,y,z);
export const rides={
  balloon:{seat:1.24,z:.05,scale:.51,fly:1},carpet:{seat:1.01,z:0,fly:1},
  train:{seat:1.52,z:-1.07,scale:.54},skis:{seat:.44,z:0,scale:.59},snail:{seat:1.28,z:.79,scale:.54},
  bike:{seat:1.85,z:-.75,bar:[1.28,3.04,.78]},moto:{seat:2.08,z:-.96,bar:[1.2,2.85,1.05]},
  scooter:{seat:.64,z:-.04,scale:.55,bar:[1,2.45,1.5]},skate:{seat:.66,z:0,scale:.55},
  car:{seat:1.88,z:-.46,scale:.56},trike:{seat:1.51,z:-.7,bar:[1.08,2.95,.95]},
  tractor:{seat:2.02,z:-1.25,scale:.54,bar:[.5,3,-.35]},sled:{seat:.87,z:-.15},
  surf:{seat:.55,z:0,scale:.55,wave:1},boat:{seat:.81,z:-.12,scale:.56,wave:1},ufo:{seat:1.24,z:0,fly:1},
  rocket:{seat:1.78,z:-.16,fly:1},broom:{seat:1.01,z:0,scale:.52,fly:1},
  plane:{seat:1.83,z:-.26,scale:.56,fly:1},cloud:{seat:1.24,z:0,fly:1}
};
export const scenes=['beach','sea','meadow'];

function kit(g){
  const mat=(color,o={})=>new THREE.MeshPhysicalMaterial({color,roughness:.52,metalness:.09,clearcoat:.2,clearcoatRoughness:.22,side:THREE.DoubleSide,...o});
  const put=(geo,m,x=0,y=0,z=0,rx=0,ry=0,rz=0,s,to=g)=>{const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);if(s)o.scale.set(...s);to.add(o);return o};
  const ball=(r,m,x,y,z,s,to)=>put(new THREE.SphereGeometry(r,26,18),m,x,y,z,0,0,0,s,to);
  const cyl=(a,b,h,m,x,y,z,rx=0,ry=0,rz=0,s,to)=>put(new THREE.CylinderGeometry(a,b,h,36),m,x,y,z,rx,ry,rz,s,to);
  const ring=(R,r,m,x,y,z,rx=HP,ry=0,rz=0,s,to)=>put(new THREE.TorusGeometry(R,r,14,48),m,x,y,z,rx,ry,rz,s,to);
  const box=(w,h,d,m,x,y,z,rx=0,ry=0,rz=0,to)=>put(softBox(w,h,d),m,x,y,z,rx,ry,rz,null,to);
  const tube=(pts,r,m)=>put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>V(...p))),28,r,10),m);
  const rod=(a,b,r,m)=>{const p=V(...a),q=V(...b),o=cyl(r,r,p.distanceTo(q),m,0,0,0);o.position.copy(p).add(q).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),q.clone().sub(p).normalize());return o};
  const cap=(r,h,m,x,y,z,rx=0,ry=0,rz=0,s)=>put(new THREE.CapsuleGeometry(r,h,8,20),m,x,y,z,rx,ry,rz,s);
  const cone=(r,h,m,x,y,z,rx=0,ry=0,rz=0,s)=>put(new THREE.ConeGeometry(r,h,30),m,x,y,z,rx,ry,rz,s);
  const steel=mat('#dbe3ee',{metalness:.8,roughness:.38}),black=mat('#1a1a22',{roughness:.6}),white=mat('#ffffff'),gold=mat('#ffc53d',{metalness:.8,roughness:.38});
  const glow=(c,k=1)=>mat(c,{emissive:c,emissiveIntensity:k});
  // Колесо крутится целиком, спицы это показывают.
  const wheel=(R,t,x,y,z,rim=steel,spokes=6)=>{const w=new THREE.Group();w.position.set(x,y,z);w.userData.spin=1/R;g.add(w);ring(R-t,t,black,0,0,0,0,HP,0,null,w);ring(R-t*1.9,t*.35,rim,0,0,0,0,HP,0,null,w);cyl(t*.9,t*.9,t*2.2,rim,0,0,0,0,0,HP,null,w);for(const side of [-1,1]){ring(R-t*1.12,t*.09,rim,side*t*.98,0,0,0,HP,0,null,w);ball(t*.6,gold,side*t*1.08,0,0,[.4,1,1],w)}for(const side of [-1,1]){
    ring(t*1.05,t*.13,steel,side*t*.93,0,0,0,HP,0,null,w);
    if(R>.6)for(let k=0;k<6;k++){
      const a=k*TAU/6;
      ball(.032,steel,side*t*1.1,t*.74*Math.cos(a),t*.74*Math.sin(a),[.55,1,1],w);
    }
  }
  for(let i=0;i<spokes;i++)box(t*.35,(R-t)*1.9,t*.35,rim,0,0,0,i/spokes*Math.PI,0,0,w);return w};
  return {g,mat,put,ball,cyl,ring,box,tube,rod,cap,cone,steel,black,white,gold,glow,wheel};
}
function flag(o,name,value=1){o.userData[name]=value;return o}

export function vehicle(id){
  const g=new THREE.Group(),{mat,put,ball,cyl,ring,box,tube,rod,cap,cone,steel,black,white,gold,glow,wheel}=kit(g);
  const flame=(x,y,z,s=1,rx=-HP)=>{flag(cone(.3*s,1.1*s,glow('#ffb12e',1.7),x,y,z,rx),'flame');flag(cone(.17*s,.7*s,glow('#fff2b0',1.8),x,y,z,rx),'flame')};
  const all={
    bike(){const m=mat('#ff4f6d',{clearcoat:1});wheel(1.05,.12,0,1.05,2.1);wheel(1.05,.12,0,1.05,-2.1);
      rod([0,1.05,-2.1],[0,.95,-.2],.09,m);rod([0,.95,-.2],[0,2.05,1.45],.11,m);rod([0,1.6,-.75],[0,2.05,1.45],.1,m);rod([0,1.05,-2.1],[0,1.6,-.75],.09,m);rod([0,.95,-.2],[0,1.7,-.8],.09,m);
      for(const s of[-1,1])rod([s*.2,1.05,2.1],[s*.12,2.1,1.45],.07,steel);rod([0,2.05,1.45],[0,3,1.15],.08,steel);rod([-1.15,3.05,.85],[1.15,3.05,.85],.075,steel);for(const s of[-1,1])rod([s*1.1,3.05,.85],[s*1.55,3.02,.6],.12,black);
      ball(.2,glow('#fff3b5',1.3),0,2.55,1.65);ball(.14,gold,.6,3.18,.9);const p=new THREE.Group();p.position.set(0,.95,-.2);p.userData.spin=.7;g.add(p);ring(.32,.05,steel,0,0,0,0,HP,0,null,p);for(const s of[-1,1]){box(.08,.6,.08,steel,s*.25,s*.3,0,0,0,0,p);box(.4,.08,.24,black,s*.45,s*.6,0,0,0,0,p)}
      box(1.5,.75,.8,mat('#c98f52',{roughness:.9}),0,2.45,2.35);for(const[x,c]of[[-.4,'#ff8ac2'],[.05,'#ffd34e'],[.45,'#ffffff']])ball(.22,mat(c),x,2.95,2.35);cyl(.85,.6,.28,black,0,1.72,-.75,0,0,0,[1,1,1.1])},
    moto(){const m=mat('#7a3cff',{clearcoat:1,metalness:.35,roughness:.2});wheel(1.05,.32,0,1.05,2.35,gold,3);wheel(1.05,.36,0,1.05,-2.1,gold,3);
      ball(.95,m,0,1.55,.95,[.75,.72,1.25]);box(.8,.5,2.2,black,0,1.05,.1);ball(.55,steel,0,.85,.2,[1.05,.9,1.1]);cap(.55,1.4,black,0,1.55,-1,HP,0,0,[1.15,1,.45]);cone(.6,1.5,m,0,1.8,-2.35,-1.95,0,0,[1.05,1,.5]);
      for(const s of[-1,1]){rod([s*.35,1.05,2.35],[s*.4,2.55,1.55],.1,steel);cap(.16,1.9,steel,s*.75,.75,-1.4,HP+.1);cyl(.2,.14,.3,black,s*.75,.92,-2.6,HP+.1);rod([s*.3,2.65,1.5],[s*1.25,2.85,1.05],.08,black);ball(.2,steel,s*1.25,3.15,1.15,[1.2,.8,.4]);flame(s*.75,.95,-3.1,.7)}
      ball(.45,m,0,2.35,1.9,[1,1,.8]);ball(.33,glow('#fff7cc',1.5),0,2.35,2.15);put(new THREE.SphereGeometry(.75,24,16,0,TAU,0,HP),mat('#9adfff',{transparent:true,opacity:.4,roughness:.05}),0,2.5,1.55,.5,0,0,[1,1.1,.5]);ball(.14,glow('#ff3040',1.4),0,1.95,-2.9)},
    scooter(){const m=mat('#17c3b2',{clearcoat:1});wheel(.42,.12,0,.42,2.1);wheel(.42,.12,0,.42,-2.1);box(1.15,.16,3.4,m,0,.52,-.15);box(.95,.04,2.8,black,0,.62,-.2);rod([0,.42,2.1],[0,.95,1.9],.12,m);rod([0,.7,2],[0,2.45,1.55],.1,steel);rod([-1.1,2.45,1.5],[1.1,2.45,1.5],.08,steel);for(const s of[-1,1]){rod([s*.75,2.45,1.5],[s*1.25,2.45,1.5],.13,mat('#ff5fa2'));for(const c of[0,1,2])rod([s*1.25,2.45,1.5],[s*(1.5+c*.1),2.02+c*.2,1.3],.03,mat(['#ffd34e','#ff5fa2','#5ad1ff'][c]))}ball(.2,glow('#fff3b5',1.3),0,2,1.85)},
    balloon(){
      const wicker=mat('#af6941'),rope=mat('#e6ad68');
      box(2.84,.85,2.52,wicker,0,.68,0);
      for(let i=0;i<4;i++)box(2.9,.062,2.59,rope,0,.38+i*.2,0);
      box(3,.16,2.68,wicker,0,1.16,0);
      for(const x of [-1,1])for(const z of [-1,1]){
        rod([x*1.39,1.17,z*1.22],[x*.87,5.45,z*.84],.042,rope);
        ball(.105,gold,x*1.39,1.24,z*1.22);
      }
      const panels=[mat('#d84a57'),mat('#ffdf9a')];
      for(let i=0;i<12;i++)put(new THREE.SphereGeometry(2.32,8,24,i*TAU/12,TAU/12),panels[i%2],0,7.43,0,0,0,0,[1,1.1,1]);
      cyl(.72,.49,.5,wicker,0,4.96,0);
      ring(.55,.06,gold,0,4.78,0);
    },
    skis(){
      const m=mat('#3267bd');
      for(const s of [-1,1]){
        box(.55,.12,4.6,m,s*.59,.25,0);
        box(.55,.12,.7,m,s*.59,.45,2.5,-.6);
        box(.48,.16,1.41,black,s*.59,.36,0);
        rod([s*1.27,1.48,.46],[s*1.61,.12,-.79],.047,steel);
        rod([s*1.27,1.48,.46],[s*1.31,1.24,.24],.091,black);
        cyl(.18,.18,.05,black,s*1.56,.25,-.65);
      }
    },
    snail(){
      const skin=mat('#91be65',{roughness:.76}),belly=mat('#dceaa3');
      const shell=mat('#a55333',{roughness:.57}),trim=mat('#efad65');
      ball(1,belly,0,.32,0,[1.09,.29,3.54]);
      ball(1,skin,0,.67,.06,[1.06,.55,3.31]);
      ball(1,skin,0,1.12,2.62,[.86,.79,.91]);
      ball(1,shell,0,1.84,-1.84,[1.17,1.43,1.44]);
      for(const s of [-1,1]){
        const spiral=Array.from({length:48},(_,i)=>{
          const a=i*.22,r=.085+i*.026;
          return [s*1.17*Math.sqrt(1-(r/1.44)**2),1.84+r*Math.cos(a),-1.84+r*Math.sin(a)];
        });
        tube(spiral,.079,trim);
        tube([[s*.36,1.49,2.72],[s*.55,2.06,2.85],[s*.67,2.39,2.99]],.088,skin);
        ball(.263,white,s*.67,2.39,2.99);
        ball(.153,black,s*.69,2.4,3.184);
        ball(.052,white,s*.65,2.464,3.314);
        ball(.139,mat('#ec9882'),s*.45,1.22,3.37,[1,.6,.34]);
      }
      tube([[-.23,1.13,3.49],[0,1.05,3.54],[.23,1.13,3.49]],.027,black);
      // The saddle sits between the front edge of the shell and the neck.
      ball(1,mat('#734334'),0,1.14,.79,[.99,.15,1.02]);
      ring(.93,.04,trim,0,1.175,.79,HP,0,0,[1,1.06,1]);
    },
    carpet(){box(3.4,.16,4,mat('#b5274f'),0,.9,0);box(2.6,.18,3.2,mat('#ffc53d'),0,.91,0);box(1.8,.2,2.4,mat('#5b2a86'),0,.92,0);for(const s of[-1,1])for(let i=-3;i<4;i++)box(.12,.06,.4,mat('#ffe7a0'),i*.48,.86,s*2.15)},
    train(){const m=mat('#2f9e63'),d=mat('#24303a');box(2.2,1,3.8,m,0,1,0);cyl(.75,.75,1.8,d,0,1.9,1,Math.PI/2);cyl(.3,.2,.9,d,0,2.9,1.5);for(const z of[-1.2,1.2])for(const s of[-1,1])wheel(.55,.18,s*1.2,.55,z)},
    skate(){const m=mat('#ff7a2f',{clearcoat:1});for(const z of[-1.35,1.35])for(const s of[-1,1])wheel(.32,.14,s*.55,.32,z,mat('#ffe14d'),2);box(1.35,.12,3.3,m,0,.6,0);for(const s of[-1,1])box(1.35,.12,.9,m,0,.76,s*2,-s*.38);box(1.25,.03,3.2,black,0,.68,0);for(const z of[-1.35,1.35])box(.9,.16,.35,steel,0,.45,z)},
    car(){const m=mat('#ff3d55',{clearcoat:1,metalness:.2,roughness:.2});for(const z of[-1.75,1.75])for(const s of[-1,1])wheel(.72,.24,s*1.5,.72,z,white,5);cap(1.35,2.9,m,0,1.1,0,HP,0,0,[1.15,1,.58]);ball(1.2,m,0,1.25,1.7,[1.15,.65,1.1]);ring(1.55,.14,black,0,1.75,-.35,HP,0,0,[1,1.05,1]);put(new THREE.CylinderGeometry(1.6,1.6,1,32,1,true,-.8,1.6),mat('#bfeaff',{transparent:true,opacity:.35,roughness:.03}),0,2.2,-.15);for(const s of[-1,1]){ball(.34,glow('#fff7cc',1.1),s*.8,1.4,2.75);ball(.18,glow('#ff3040',1.2),s*.9,1.3,-2.85);box(.5,.18,.1,steel,s*.3,.9,3.02)}cap(.12,2.3,steel,0,.72,2.95,0,0,HP);cap(.12,2.3,steel,0,.72,-2.95,0,0,HP);box(.35,.02,5,white,0,1.92,.5,.03);rod([1.2,1.5,-2.2],[1.4,4,-2.6],.03,steel);ball(.13,m,1.4,4,-2.6)},
    trike(){const m=mat('#3d8bff',{clearcoat:1});wheel(1,.18,0,1,2);for(const s of[-1,1])wheel(.65,.16,s*1.15,.65,-1.9,mat('#ffd34e'),4);rod([-1.15,.65,-1.9],[1.15,.65,-1.9],.1,steel);rod([0,.8,-1.9],[0,1.9,1.4],.15,m);for(const s of[-1,1])rod([s*.28,1,2],[s*.15,2,1.5],.08,steel);rod([0,2,1.5],[0,2.9,1.2],.09,m);rod([-1.1,2.95,.95],[1.1,2.95,.95],.08,steel);cyl(.95,.7,.3,mat('#ff4f6d'),0,1.35,-.7);ball(.2,mat('#ff4f6d'),0,2.4,1.75)},
    tractor(){const m=mat('#38b259',{clearcoat:.8});for(const s of[-1,1]){wheel(1.35,.38,s*1.45,1.35,-1.4,mat('#ffd34e'),5);wheel(.7,.24,s*1.1,.7,2,mat('#ffd34e'),5)}box(1.5,1.1,2.9,m,0,1.75,1.1);box(1.2,.8,.1,black,0,1.75,2.58);for(let i=-2;i<3;i++)box(.08,.75,.12,steel,i*.24,1.75,2.62);box(1.9,.5,1.9,m,0,1.65,-1.2);for(const s of[-1,1])ball(.22,glow('#fff7cc'),s*.5,2.25,2.6);cyl(.12,.12,1.3,black,.45,2.9,1.8);for(let i=0;i<3;i++)flag(ball(.2+i*.09,mat('#eef1f6',{transparent:true,opacity:.7-i*.16}),.45,3.8+i*.45,1.7-i*.35),'puff',i);rod([0,2.2,-.1],[0,3,-.35],.07,black);ring(.5,.07,black,0,3,-.35,1.2)},
    sled(){const w=mat('#b06f3c',{roughness:.7}),r=mat('#e23b4e');for(const s of[-1,1]){tube([[s*.85,.2,-2.3],[s*.85,.12,0],[s*.85,.2,1.8],[s*.85,.8,2.6],[s*.85,1.35,2.35]],.11,r);for(const z of[-1.5,0,1.3])rod([s*.85,.18,z],[s*.75,.75,z],.08,r)}for(let i=-1.5;i<2;i++)box(.42,.14,3.9,w,i*.46,.8,-.3);rod([-.85,1.3,2.35],[.85,1.3,2.35],.08,r);tube([[-.5,1.3,2.4],[0,2.2,2.1],[.5,1.3,2.4]],.04,gold);box(1.2,.8,.8,mat('#3d8bff'),0,1.3,-1.95);box(.2,.84,.84,gold,0,1.3,-1.95)},
    surf(){sea(3.5);const b=ball(1,mat('#fff3df',{clearcoat:1}),0,.42,.1,[.95,.12,2.9]);b.userData.rock=1;ball(1,mat('#ff5f6d',{clearcoat:1}),0,.45,.1,[.22,.125,2.8]);for(const s of[-1,1])ball(1,mat('#33c4d8',{clearcoat:1}),s*.42,.44,.1,[.1,.12,2.5]);cone(.3,.8,mat('#33c4d8'),0,.2,-2.4,.4,0,0,[.25,1,1])},
    boat(){sea(3.7);const m=mat('#ffffff',{clearcoat:1}),r=mat('#ff4f55');const b=put(new THREE.SphereGeometry(1,36,20,0,TAU,HP,HP),m,0,1.05,0,0,0,0,[1.5,1,2.75]);b.userData.rock=1;ring(1,.075,r,0,1.05,0,HP,0,0,[1.5,2.75,1]);put(new THREE.CircleGeometry(.96,36),mat('#c98f52'),0,.8,0,HP,0,0,[1.4,2.6,1]);rod([-.95,1,-1.7],[-.95,5.3,-1.7],.07,mat('#8a5a34'));const f=new THREE.Shape();f.moveTo(0,0);f.lineTo(0,1.1);f.lineTo(-1.6,.55);flag(put(new THREE.ShapeGeometry(f),r,-.95,4.1,-1.7,0,HP),'wavy');ring(.42,.13,r,1.42,.95,.6,0,HP);box(.6,.8,.5,black,0,1.25,-2.6)},
    ufo(){const m=mat('#c3cde0',{metalness:.85,roughness:.15});ball(1,m,0,.75,0,[2.6,.5,2.6]);ring(2.5,.14,mat('#8a5cff',{metalness:.6}),0,.75,0);const w=flag(new THREE.Group(),'turn');w.position.y=.72;g.add(w);for(let i=0;i<10;i++)ball(.16,glow(['#ffe45c','#5dffb0','#ff6fc4'][i%3],1.4),Math.cos(i/10*TAU)*2.25,-.12,Math.sin(i/10*TAU)*2.25,null,w);cone(1.7,1.9,new THREE.MeshBasicMaterial({color:'#9dffcf',transparent:true,opacity:.2,depthWrite:false}),0,-.45,0);ring(1.5,.09,steel,0,1.18,0)},
    rocket(){const m=mat('#ffffff',{clearcoat:1}),r=mat('#ff4d42',{clearcoat:1});cap(.85,3.2,m,0,.95,0,HP);cone(.86,1.5,r,0,.95,3,HP);ring(.86,.08,r,0,.95,1.5,0);ball(.36,mat('#5cd0ff',{metalness:.5}),.72,1.1,1.1,[.5,1,1]);ball(.36,mat('#5cd0ff',{metalness:.5}),-.72,1.1,1.1,[.5,1,1]);for(const a of[0,HP,Math.PI,-HP]){const f=new THREE.Shape();f.moveTo(0,0);f.lineTo(1.1,-1.2);f.lineTo(1.1,-1.8);f.lineTo(0,-1.2);put(new THREE.ExtrudeGeometry(f,{depth:.12,bevelSize:.03,bevelThickness:.03}),r,Math.cos(a)*.7,.95+Math.sin(a)*.7,-1.3,HP,a,0)}flame(0,.95,-3.2,1.4)},
    broom(){rod([0,.7,-2.3],[0,.85,3],.13,mat('#8a5a34',{roughness:.8}));cone(.75,1.9,mat('#e3b23c',{roughness:1}),0,.68,-2.9,HP);ring(.42,.09,mat('#c22745'),0,.7,-2.15,0);for(let i=0;i<7;i++)flag(ball(.1,glow(['#ffe45c','#b98cff','#6fe7ff'][i%3],1.5),Math.sin(i*2.1)*.6,.7+Math.cos(i*3)*.5,-4-i*.13),'star',i);ball(.24,glow('#ffb12e',1.2),0,.4,2.7)},
    plane(){const m=mat('#ffd34e',{clearcoat:1}),r=mat('#ff5a4d',{clearcoat:1});cap(1.05,3.2,m,0,1,0,HP,0,0,[1.15,1,.8]);ball(.95,r,0,1,2.4,[1.15,.85,.7]);cap(.42,6.2,r,0,1.05,.65,0,0,HP,[.25,1,1.3]);cap(.3,2.3,r,0,1.25,-2.4,0,0,HP,[.3,1,1.3]);cap(.32,.8,r,0,1.9,-2.45,-.3,0,0,[.3,1,1.2]);ring(1.3,.12,black,0,1.75,-.25);const p=flag(new THREE.Group(),'prop');p.position.set(0,1,3.15);g.add(p);for(let i=0;i<3;i++){const a=new THREE.Group();a.rotation.z=i/3*TAU;p.add(a);ball(1,black,0,.75,0,[.16,.75,.06],a)}ball(.22,steel,0,1,3.15);for(const s of[-1,1])wheel(.35,.13,s*.8,.05,1,steel,3)},
    cloud(){const m=mat('#ffffff',{roughness:.9,clearcoat:0,emissive:'#a9c8ff',emissiveIntensity:.18});for(const[x,y,z,r]of[[0,.4,0,1.25],[-1.3,.35,.2,.95],[1.3,.35,.2,.95],[0,.35,1.6,1],[0,.35,-1.6,.95],[-.95,.45,1.1,.85],[.95,.45,1.1,.85],[-.95,.35,-1.1,.8],[.95,.35,-1.1,.8]])ball(r,m,x,y,z,[1,.72,1]);['#ff5a5a','#ffa23d','#ffe14d','#5fd97a','#4db4ff','#a779ff'].forEach((c,i)=>box(.15,.09,2.6,glow(c,.35),-.4+i*.16,.5-.02,-3.1,.12))},
  };
  // Кусочек моря под доской и катером
  function sea(R){const w=new THREE.Mesh(new THREE.SphereGeometry(1,48,18,0,TAU,0,HP),mat('#2fb9dc',{roughness:.12,clearcoat:1,transparent:true,opacity:.86}));w.scale.set(R*.62,.36,R);w.position.y=0;g.add(w);for(let i=0;i<12;i++){const a=i/12*TAU;flag(ball(.26,white,Math.cos(a)*R*.6,.08,Math.sin(a)*R*.97,[1,.6,1]),'foam',i)}}
  (all[id]||all.bike)();
  const {seat,z,bar}=rides[id]||rides.bike;
  if(['bike','moto','trike','tractor','train','car','plane','rocket'].includes(id)){
    const suede=mat('#383041',{roughness:.88,clearcoat:0});
    ball(1,suede,0,seat-.085,z,[.98,.11,1.04]);
    ring(.95,.025,gold,0,seat-.095,z,HP,0,0,[1,1.08,1]);
  }
  // Sweep the grips back to the paw contact points in the scaled rider mesh.
  if(id==='broom')ball(1,black,0,.9,0,[.72,.13,.89]);
  if(bar)for(const side of [-1,1]){
    const [x,y,front]=bar;
    const k=rides[id].scale??.66,h=seat+1.48*k,end=z+.68*k,grip=1.98*k;
    tube([[side*x,y,front],[side*1.33,y,front-.22],[side*grip,h,end+.16]],.055,steel);
    rod([side*grip,h,end+.19],[side*grip,h,end-.16],.093,black);
    ring(.095,.018,gold,side*grip,h,end+.16,0);
  }
  if(['bike','moto','trike','scooter'].includes(id)){
    const y=id==='scooter'?2:id==='trike'?2.4:2.43;
    const front=id==='scooter'?1.91:1.76;
    if(id==='trike')rod([0,2.38,1.39],[0,y,front],.094,steel);
    cyl(.245,.21,.23,steel,0,y,front,HP);
    ring(.215,.035,black,0,y,front+.12,0);
    ball(.205,glow('#ffeac4',.7),0,y,front+.13,[1,1,.48]);
  }
  return g;
}

/* Острова: пляж, открытое море и летний луг. */
export function scenery(id,time){
  const g=new THREE.Group(),{mat,put,ball,cyl,ring,box,tube,rod,cap,cone,steel,black,white,gold,glow}=kit(g);
  function water(radius,y,shallow){
    // One tessellated surface meets the sides at a stationary shoreline.
    const m=new THREE.ShaderMaterial({
      uniforms:{uT:time,R:{value:radius},D:{value:shallow}},
      vertexShader:`uniform float uT,R;
        varying vec3 p;
        void main(){
          p=position;
          float swell=.09*sin(p.x*2.+uT*1.35)+.052*sin(p.z*3.-uT+p.x);
          p.y+=swell*(1.-smoothstep(.82,1.,length(p.xz)/R));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform float uT,R,D;
        varying vec3 p;
        void main(){
          float r=length(p.xz)/R;
          float wave=sin(p.z*6.+1.8*sin(p.x*2.+uT)+uT)+sin(p.x*5.-uT*.74);
          vec3 colour=mix(vec3(.09,.81,.74),vec3(.04,.31,.63),smoothstep(D,1.,r));
          float edge=sin(39.*r+wave*1.25-uT*1.65);
          float froth=smoothstep(.84,1.,edge)*smoothstep(.62,.95,r);
          colour+=p.y*.53+smoothstep(1.63,2.,wave)*.18;
          gl_FragColor=vec4(mix(colour,vec3(.88,1.,1.),froth*.61+smoothstep(.98,1.,r)*.32),1.);
        }`
    });
    const plane=new THREE.RingGeometry(0,radius,80,25);
    plane.rotateX(-HP);
    put(plane,m,0,y+.45,0);
    cyl(radius,radius*.92,.57,mat('#167bab'),0,y+.15,0);
    ring(radius-.015,.042,mat('#8de8e0'),0,y+.435,0);
  }
  function lighthouse(){
    const x=-2.64,z=-1.38,red=mat('#d74839');
    ball(1,mat('#4b6579'),x,.98,z,[.89,.43,.75]);
    for(let i=0;i<5;i++)cyl(.45-i*.04,.49-i*.04,.43,i%2?red:white,x,1.52+i*.43,z);
    cyl(.49,.39,.13,black,x,3.47,z);
    cyl(.28,.28,.46,glow('#ffb931',.8),x,3.75,z);
    for(const s of [-1,1])rod([x+s*.27,3.5,z],[x+s*.27,4,z],.035,black);
    cone(.48,.43,red,x,4.17,z);ball(.067,gold,x,4.41,z);
    box(.19,.34,.06,black,x,1.55,z+.46);
  }
  function grass(){
    const blades=new THREE.InstancedMesh(new THREE.ConeGeometry(.053,1,4),mat('#48954d',{roughness:1}),320);
    const blade=new THREE.Object3D();
    for(let i=0;i<blades.count;i++){
      const a=i*2.39996,r=.54+.42*((i*71)%317)/317;
      const h=.16+.25*(.5+.5*Math.sin(i*3.2));
      blade.position.set(Math.cos(a)*r*4,.18+.75*Math.sqrt(1-r*r)+h*.38,Math.sin(a)*r*3.1);
      blade.rotation.set(.38*Math.sin(i),a,.53*Math.cos(i));
      blade.scale.set(1,h,1);blade.updateMatrix();
      blades.setMatrixAt(i,blade.matrix);
      blades.setColorAt(i,new THREE.Color(i%3?'#acdc87':'#ffed97'));
    }
    g.add(blades);
  }
  const sun=(x,y,z,r=.75)=>{ball(r,glow('#ffd34a',1.1),x,y,z);const s=flag(new THREE.Group(),'ray');s.position.set(x,y,z);g.add(s);for(let i=0;i<12;i++){const a=i/12*TAU,o=put(new THREE.ConeGeometry(.11,.42,12),glow('#ffb52b',.9),Math.cos(a)*(r+.36),Math.sin(a)*(r+.36),0,0,0,a-HP,null,s)}};
  const cloud=(x,y,z,k=1)=>{const c=flag(new THREE.Group(),'drift',x);c.position.set(x,y,z);g.add(c);const m=mat('#ffffff',{roughness:1,clearcoat:0,emissive:'#bcd8ff',emissiveIntensity:.25});for(const[a,b,r]of[[0,0,.42],[.45,-.05,.32],[-.45,-.06,.3],[.15,.2,.3]])ball(r*k,m,a*k,b*k,0,[1,.8,.8],c)};
  const palm=(x,z,h,lean)=>{const w=mat('#a8703f',{roughness:.9}),l=mat('#2fae5a',{roughness:.6});const top=[x+lean,h,z];for(let i=0;i<9;i++){const t=i/8;cyl(.2-.07*t,.24-.07*t,h/8,w,x+lean*t*t,.4+(h-.4)*t,z,0,0,-lean*t*.3)}const crown=flag(new THREE.Group(),'palm');crown.position.set(...top);g.add(crown);for(let i=0;i<8;i++){const a=i/8*TAU,p=new THREE.PlaneGeometry(.62,2.1,4,10),q=p.attributes.position;for(let k=0;k<q.count;k++){const u=(q.getY(k)+1.05)/2.1,xx=q.getX(k)*Math.sin(Math.PI*Math.min(1,u*.92+.08))*1.1;q.setXYZ(k,xx,.45*Math.sin(u*2.6)-u*u*.85-Math.abs(xx)*.5,u*2)}p.computeVertexNormals();put(p,l,0,.1,0,0,a,0,null,crown)}for(const a of[0,2.1,4.2])ball(.2,mat('#7a4a26'),Math.cos(a)*.26,-.1,Math.sin(a)*.26,null,crown)};
  const star=(x,y,z,c)=>{const s=new THREE.Shape();for(let i=0;i<10;i++){const a=i/10*TAU,r=i%2?.13:.32;i?s.lineTo(Math.cos(a)*r,Math.sin(a)*r):s.moveTo(r,0)}put(new THREE.ExtrudeGeometry(s,{depth:.06,bevelSize:.04,bevelThickness:.04}),mat(c),x,y,z,-HP,0,.4)};
  const all={
    lanterns(){
      const brass=mat('#976647',{metalness:.65}),lit=glow('#ffb242',.8);
      for(const [x,z,height] of [[-2.32,-1.27,3.8],[2.65,-1.04,2.38]]){
        cyl(.06,.085,height,brass,x,height/2,z);
        cyl(.21,.26,.24,brass,x,.15,z);
        cyl(.34,.28,.13,brass,x,height,z);
        cyl(.27,.21,.65,lit,x,height+.34,z);
        for(const s of [-1,1])rod([x+s*.21,height,z],[x+s*.29,height+.7,z],.034,brass);
        cone(.46,.45,brass,x,height+.89,z);
        cone(.4,.36,white,x,height+.99,z);
        ball(.074,gold,x,height+1.18,z);
      }
    },
    beach(){water(4.05,.14,.67);ball(1,mat('#ffe0a0',{roughness:1,clearcoat:0}),-.1,.32,-.35,[3.25,.62,2.75]);palm(-2.45,-1.08,4.9,-.22);sun(2.75,6.2,-1.8);cloud(.2,6.7,-2.4,.9);
      const u=new THREE.Group();u.position.set(2.27,.53,-1.32);u.rotation.z=-.084;g.add(u);cyl(.05,.05,3.3,white,0,1.6,0,0,0,0,null,u);for(let i=0;i<8;i++)put(new THREE.SphereGeometry(1.45,10,10,i/8*TAU,TAU/8,0,HP),mat(i%2?'#fff5dc':'#e85843'),0,2.75,0,0,0,0,[1,.55,1],u);ball(.1,gold,0,3.58,0,null,u);
      const b=flag(new THREE.Group(),'toy');b.position.set(-1.95,1.15,1.35);g.add(b);for(let i=0;i<6;i++)put(new THREE.SphereGeometry(.46,8,18,i/6*TAU,TAU/6),mat(['#ff5f6d','#ffffff','#3d8bff','#ffffff','#ffd34e','#ffffff'][i]),0,0,0,.4,0,.3,null,b);
      star(1.75,.92,1.35,'#ff7a5c');star(-2.7,.75,.3,'#ffb04e');cyl(.32,.25,.46,mat('#33c4d8'),2.35,.95,.55);tube([[2.05,1.1,.55],[2.35,1.6,.55],[2.65,1.1,.55]],.03,white);cone(.27,.42,mat('#ffd98f',{roughness:1}),1.15,1.05,1.75);for(let i=0;i<9;i++)box(.205,.05,.83,i%2?white:mat('#ec7064'),-.98+.2*i,.79,1.59,.18);
      const sand=mat('#f2b56a',{roughness:1});
      for(const x of [1.32,1.97]){
        cyl(.23,.29,.56,sand,x,.97,1.09);
        for(let i=0;i<6;i++)box(.11,.14,.11,sand,x+.18*Math.cos(i*TAU/6),1.3,1.09+.18*Math.sin(i*TAU/6));
      }
      box(.61,.35,.32,sand,1.63,.93,1.09)},
    sea(){water(4.1,.55,.22);lighthouse();sun(-2.7,6.1,-1.9);cloud(1.7,6.5,-2.3);cloud(-.4,5.5,-2.7,.6);
      const b=flag(new THREE.Group(),'sail');b.position.set(2.75,1.1,-1.75);g.add(b);put(new THREE.SphereGeometry(1,28,14,0,TAU,HP,HP),mat('#c0573a'),0,.25,0,0,0,0,[.85,.45,.38],b);cyl(.035,.035,2,mat('#7a4a26'),0,1.2,0,0,0,0,null,b);for(const s of[-1,1]){const f=new THREE.Shape();f.moveTo(0,0);f.lineTo(s*.75,0);f.lineTo(0,1.6);put(new THREE.ShapeGeometry(f),mat(s<0?'#ff5f6d':'#ffffff'),s*.05,.5,0,0,0,0,null,b)}
      const d=flag(new THREE.Group(),'dolphin');g.add(d);const m=mat('#5f8fd6',{roughness:.2,clearcoat:1});ball(.5,m,0,0,0,[1.55,.72,.62],d);ball(.42,mat('#e3efff'),.06,-.12,0,[1.45,.62,.56],d);ball(.17,m,.82,-.04,0,[1.5,.6,.7],d);put(new THREE.ConeGeometry(.2,.5,16),m,-.05,.42,0,0,0,.5,[1,1,.35],d);for(const s of[-1,1]){put(new THREE.ConeGeometry(.17,.55,14),m,-.86,.02,s*.18,s*1.1,0,1.4,[1,1,.35],d);ball(.05,black,.55,.08,s*.24,null,d)}
      const buoy=mat('#f05a3f');
      for(let i=0;i<8;i++){
        const arc=put(new THREE.TorusGeometry(1.63,.33,16,20,TAU/8),i%2?white:buoy,0,.95,0,HP,0,i*TAU/8);
        arc.userData.float=1;
      }},
    meadow(){grass();ball(1,mat('#8abf50',{roughness:1,clearcoat:0}),0,.2,0,[4,.75,3.1]);ball(1,mat('#8a5a34',{roughness:1,clearcoat:0}),0,.1,0,[3.85,.7,2.95]).position.y=-.12;sun(2.6,6.2,-1.8);cloud(-1.6,6.4,-2.2);cloud(.9,5.7,-2.6,.6);
      const stem=mat('#3f9b46');for(const[x,z,h,r]of[[-2.75,-.9,4.2,.42],[-2.1,-1.6,3.3,.34],[2.7,-1.1,3.3,.36]]){const f=flag(new THREE.Group(),'grow',x);f.position.set(x,.6,z);g.add(f);cyl(.07,.09,h,stem,0,h/2,0,0,0,0,null,f);for(let i=0;i<13;i++){const a=i/13*TAU;ball(r*.42,mat('#ffc62e'),Math.cos(a)*r*1.35,h+Math.sin(a)*r*1.35,.05,[1,1,.35],f)}ball(r*.95,mat('#6b3f1e',{roughness:1}),0,h,.045,[1,1,.52],f);for(const s of[-1,1])ball(.3,stem,s*.35,h*.45,0,[1.3,.45,.3],f)}
      const cs=['#ff7eb0','#ffffff','#b78bff','#ff8f5c','#ffe14d'].map(c=>mat(c));for(let i=0;i<20;i++){const a=i*2.4,r=1.9+(i%5)*.33,x=Math.cos(a)*r*1.12,z=Math.sin(a)*r*.82,y=.2+.75*Math.sqrt(Math.max(0,1-(x/4)**2-(z/3.1)**2));if(Math.abs(x)<1.4&&z<1.2)continue;cyl(.025,.03,.36,stem,x,y+.16,z);for(let k=0;k<5;k++)ball(.1,cs[i%5],x+Math.cos(k/5*TAU)*.13,y+.36+Math.sin(k/5*TAU)*.13,z);ball(.08,gold,x,y+.36,z+.05)}
      for(const[x,z,c]of[[-1.7,1.5,'#ff5fa2'],[2.3,.9,'#5a8cff']]){const b=flag(new THREE.Group(),'fly',x);b.position.set(x,2.4,z);g.add(b);for(const s of[-1,1]){const w=flag(new THREE.Group(),'wing',s);b.add(w);ball(.26,mat(c),s*.24,.1,0,[1,1.1,.12],w);ball(.18,mat('#fff'),s*.2,-.18,0,[1,1,.12],w)}ball(.06,black,0,0,0,[1,3,1],b)}},
  };
  all[id]?.();return g;
}
/** Движение предметов: колёса, флаг, волны, дельфин, солнце. */
export function animate(g,t,dt,speed=1){
  g.traverse(o=>{const u=o.userData;
    if(u.spin)o.rotation.x+=dt*speed*5*u.spin;
    if(u.flame)o.scale.y=.75+.4*Math.abs(Math.sin(t*23+o.position.x));
    if(u.turn)o.rotation.y=t*2;if(u.prop)o.rotation.z+=dt*26;if(u.ray)o.rotation.z=t*.25;
    if(u.puff!==undefined){const k=(t*.8+u.puff/3)%1;o.position.y=3.6+k*1.5;o.position.z=1.75-k*1.3;o.scale.setScalar(.5+k)}
    if(u.star!==undefined){const k=(t*.9+u.star/7)%1;o.position.z=-3.7-k*1.6;o.scale.setScalar(1.2*(1-k))}
    if(u.foam!==undefined)o.scale.setScalar(.75+.35*Math.sin(t*4+u.foam*1.7));
    if(u.wavy)o.rotation.y=Math.PI/2+.35*Math.sin(t*5);if(u.palm)o.rotation.set(.05*Math.sin(t*1.1),0,.07*Math.sin(t*.9));
    if(u.drift!==undefined)o.position.x=u.drift+.35*Math.sin(t*.35+u.drift);
    if(u.toy){o.position.y=1.15+.55*Math.abs(Math.sin(t*2.1));o.rotation.y=t}
    if(u.sail){o.rotation.z=.09*Math.sin(t*1.4);o.position.y=1.1+.08*Math.sin(t*1.7)}
    if(u.float)o.position.y=.95+.09*Math.sin(t*1.5);
    if(u.dolphin){const k=(t*.22)%1,a=Math.min(1,k/.42)*Math.PI;o.visible=k<.42;o.position.set(-3.35+2.1*(1-Math.cos(a))/2,.55+1.5*Math.sin(a),1.95);o.rotation.z=1.05*Math.cos(a)}
    if(u.grow!==undefined)o.rotation.z=.05*Math.sin(t*1.2+u.grow);
    if(u.fly!==undefined){o.position.x=u.fly+.7*Math.sin(t*.8+u.fly);o.position.y=2.3+.5*Math.sin(t*1.7+u.fly)}
    if(u.wing)o.rotation.y=u.wing*.9*Math.abs(Math.sin(t*11));
  });
}
