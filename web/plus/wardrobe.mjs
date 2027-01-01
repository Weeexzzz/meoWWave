// Coordinates are in the cat mesh's local space, with +Z toward the viewer.
import * as T from '../assets/vinyl/three.mjs';
import {softBox} from '../rewards/scene.mjs';
const {sin,cos,PI}=Math, TAU=2*PI, sides=[-1,1];
const around=(n,f)=>Array.from({length:n},(_,i)=>f(i*TAU/n,i));
const polar=(a,r,y,z=.08)=>[sin(a)*r,y,z+cos(a)*r];

export function clothes(id,{ride=false}={}){
  const group=new T.Group();
  group.name='wear:'+id;
  function paint(color,extra={}){
    return new T.MeshPhysicalMaterial({color,roughness:.48,metalness:.04,clearcoat:.16,clearcoatRoughness:.35,...extra});
  }
  const cloth=color=>paint(color,{roughness:.88,clearcoat:0,sheen:.38,sheenColor:color,sheenRoughness:.8});
  const metal=color=>paint(color,{metalness:.72,roughness:.34,clearcoat:.25});
  const glass=(color,opacity=.55)=>paint(color,{roughness:.12,transparent:true,opacity,depthWrite:false,clearcoat:.75});
  const light=color=>paint(color,{emissive:color,emissiveIntensity:.55});
  const gold=metal('#f7b64a'),silver=metal('#ced6ef'),ink=paint('#202032'),ivory=cloth('#fff3df');
  const rose=cloth('#d73963'),blue=cloth('#3767eb'),mint=paint('#32c5bb');
  function add(geo,m,x=0,y=0,z=0){
    const o=new T.Mesh(geo,m);o.position.set(x,y,z);group.add(o);return o;
  }
  function oval(m,x,y,z,w,h=w,d=w,angle=0){
    const o=add(new T.SphereGeometry(1,24,16),m,x,y,z);
    o.scale.set(w,h,d);o.rotation.z=angle;return o;
  }
  const box=(m,x,y,z,w,h,d,a=0)=>{const o=add(softBox(w,h,d),m,x,y,z);o.rotation.z=a;return o};
  function drum(m,x,y,z,top,bottom,h){
    return add(new T.CylinderGeometry(top,bottom,h,48),m,x,y,z);
  }
  function ring(m,x,y,z,r,width,flat=false){
    const o=add(new T.TorusGeometry(r,width,10,48),m,x,y,z);
    if(flat)o.rotation.x=PI/2;
    return o;
  }
  function cord(m,r,points,closed=false){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed);
    return add(new T.TubeGeometry(path,Math.max(14,points.length*3),r,8,closed),m);
  }
  function panel(m,pts,z,depth=.07,bevel=.014){
    const outline=new T.Shape(pts.map(([x,y])=>new T.Vector2(x,y)));
    outline.closePath();
    const geo=new T.ExtrudeGeometry(outline,{depth,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2});
    return add(geo,m,0,0,z-depth/2);
  }
  const star=(m,x,y,z,r)=>panel(m,around(10,(a,i)=>[x+sin(a)*r*(i%2?.46:1),y+cos(a)*r*(i%2?.46:1)]),z,.035,.01);
  function flower(m,x,y,z,a=0,size=1){
    around(5,b=>oval(m,x+cos(b)*cos(a)*.14*size,y+sin(b)*.14*size,z-cos(b)*sin(a)*.14*size,.116*size));
    oval(gold,x+.07*sin(a),y,z+.07*cos(a),.092*size);
  }
  function bow(m,x,y,z,k){
    for(const s of sides){
      panel(m,[[.04,0],[.54,.28],[.64,.21],[.64,-.2],[.54,-.27]].map(([u,v])=>[x+s*u*k,y+v*k]),z,.13*k,.055*k);
      cord(rose,.024*k,[[x+s*.13*k,y,z+.13*k],[x+s*.33*k,y+.04*k,z+.13*k],[x+s*.48*k,y+.06*k,z+.13*k]]);
    }
    oval(gold,x,y,z+.085*k,.17*k,.19*k,.12*k);
    oval(ivory,x,y,z+.18*k,.09*k);
  }

  // At y=2.1 the ears start at |x|=.55. Only the front and back of a brim can flare.
  function brim(m,r,depth=1.1){
    const o=drum(m,0,2.1,.08,1,1,.088),p=o.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      p.setX(i,p.getX(i)*(.53+(r-.53)*Math.min(1,Math.abs(z)*1.95)**2));
      p.setZ(i,z*depth);
    }
    o.geometry.computeVertexNormals();
    cord(m,.046,around(64,a=>[sin(a)*(.53+(r-.53)*Math.min(1,Math.abs(cos(a))*1.95)**2),2.1,.08+depth*cos(a)]),true);
  }
  function dome(m,trim){
    oval(m,0,2.13,.08,.67,.87,.94);
    const band=ring(trim,0,2.13,.08,.73,.083,true);band.scale.set(.84,1.26,1);
    for(const s of sides)cord(trim,.016,[[s*.53,2.15,.66],[s*.46,2.61,.56],[s*.28,2.88,.37],[0,3,.08]]);
  }
  function headset(){
    const shell=paint('#25252a'),edge=metal('#a3a2a0');
    const arc=[[-1.95,1.25,0],[-1.94,2.85,0],[-1.64,3.54,0],[0,3.75,0],[1.64,3.54,0],[1.94,2.85,0],[1.95,1.25,0]];
    cord(ink,.142,arc);
    for(const s of sides)cord(edge,.026,arc.map(([x,y])=>[x,y,s*.132]));
    for(const s of sides){
      oval(ink,s*1.81,1.18,.06,.2,.6,.54);
      oval(shell,s*2.02,1.18,.06,.25,.64,.59);
      ring(edge,s*2.21,1.18,.06,.37,.045).rotation.y=PI/2;
      const plate=drum(shell,s*2.245,1.18,.06,.349,.349,.086);
      plate.rotation.z=PI/2;
      for(let j=-1;j<=1;j++)box(edge,s*2.296,1.18,.06+j*.104,.027,j?.178:.326,.042);
      ring(ink,s*1.79,1.18,.06,.49,.109).rotation.y=PI/2;
      box(silver,s*1.95,1.88,.06,.18,.36,.25);
    }
  }
  function peak(m){
    oval(m,0,2.08,1.11,1.04,.075,.65).rotation.x=.12;
    cord(ivory,.023,around(32,a=>[1.02*sin(a),2.08-.076*cos(a),1.11+.63*cos(a)]),true);
  }
  const head={
    santa(){
      const red=cloth('#d52d51');
      const path=new T.CatmullRomCurve3([[0,2.1,.08],[0,2.65,.08],[.14,3.2,.1],[.51,3.41,.2],[.82,3.17,.48]].map(v=>new T.Vector3(...v)));
      const geo=new T.TubeGeometry(path,32,1,32,false),p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const t=Math.floor(i/33)/32,c=path.getPointAt(t),v=new T.Vector3().fromBufferAttribute(p,i).sub(c).multiplyScalar(.64*(1-t)+.058);
        v.z*=1.33;p.setXYZ(i,c.x+v.x,c.y+v.y,c.z+v.z);
      }
      geo.computeVertexNormals();add(geo,red);
      ring(ivory,0,2.15,.08,.71,.17,true).scale.set(.8,1.23,1);
      oval(ivory,.82,3.14,.48,.26);star(gold,-.12,2.53,.81,.14);
    },
    cap(){dome(blue,paint('#93caff'));peak(blue);oval(gold,0,3,.08,.09);star(ivory,0,2.52,.94,.18)},
    beanie(){
      const wool=cloth('#fa775b');dome(wool,ivory);
      ring(ivory,0,2.22,.08,.72,.16,true).scale.set(.82,1.28,1);
      for(let i=-5;i<=5;i++)cord(wool,.018,[[i*.084,2.13,1.16-.011*i*i],[i*.084,2.3,1.16-.011*i*i]]);
      oval(ivory,0,3.15,.08,.29);
    },
    phones(){headset()},
    crown(){
      drum(gold,0,2.3,.09,.7,.61,.41);
      ring(gold,0,2.13,.09,.63,.054,true);
      around(8,(a,i)=>{
        const h=i%2?.46:.69;
        drum(gold,...polar(a,.65,2.46+h/2,.09),.025,.262,h);
        oval(i%2?mint:rose,...polar(a,.65,2.46+h,.09),.096);
        oval(i%2?rose:mint,...polar(a,.685,2.32,.09),.09);
      });
    },
    wizard(){
      const velvet=cloth('#51389b');brim(velvet,1.56);
      drum(velvet,0,3.11,.08,.04,.68,2).rotation.z=.085;
      ring(gold,.06,2.31,.08,.62,.06,true);
      star(gold,0,2.75,.57,.19);star(ivory,-.2,3.32,.36,.1);star(gold,-.09,4.14,.08,.18);
    },
    tophat(){
      brim(ink,1.35);drum(ink,0,2.83,.08,.8,.59,1.41);
      drum(rose,0,2.37,.08,.68,.64,.27);ring(gold,0,3.52,.08,.79,.046,true);
      box(gold,0,2.36,.76,.32,.24,.06);box(ink,0,2.36,.8,.2,.13,.04);
    },
    flowers(){
      cord(mint,.05,around(36,a=>[sin(a)*(.56+.8*Math.abs(cos(a))),2.17,.08+cos(a)]),true);
      const amber=cloth('#ee9d59');
      around(12,(a,i)=>flower([ivory,rose,amber][i%3],sin(a)*(.56+.8*Math.abs(cos(a))),2.21,.08+cos(a),a,.87));
    },
    ushanka(){
      const cocoa=cloth('#724443'),trim=cloth('#e6ac81');dome(cocoa,trim);
      box(trim,0,2.27,1,1.84,.49,.27);star(gold,0,2.27,1.18,.19);
      for(const s of sides){
        cord(cocoa,.145,[[s*.76,2.24,1],[s*1.55,2.1,.76],[s*1.8,1.77,.25]]);
        oval(trim,s*1.79,1.45,.21,.23,.62,.41);
      }
    },
    chef(){
      drum(ivory,0,2.46,.08,.69,.57,.77);
      ring(rose,0,2.24,.08,.602,.044,true);
      around(7,a=>oval(ivory,...polar(a,.54,3.06),.43,.5,.44));oval(ivory,0,3.18,.08,.52);
    },
    cowboy(){
      const felt=cloth('#ae6941');brim(felt,1.94,1.25);
      drum(felt,0,2.56,.08,.51,.65,.95);oval(felt,0,3,.08,.53,.2,.52);
      drum(ink,0,2.35,.08,.65,.68,.22);star(gold,0,2.4,.8,.21);
    },
    pirate(){
      dome(rose,rose);ring(ink,0,2.13,.08,.73,.105,true).scale.set(.84,1.28,1);
      oval(ivory,0,2.56,.94,.21,.19,.05);
      for(const s of sides){oval(ink,s*.082,2.58,.99,.05);box(ivory,0,2.31,1,.49,.049,.05,s*.37)}
    },
    bow(){bow(cloth('#ee5997'),.92,2.36,.55,1.02);ring(gold,.97,2.31,.1,.33,.06,true)},
    antlers(){
      const wood=cloth('#996344');
      for(const s of sides){
        cord(wood,.095,[[s*.41,2.07,.59],[s*.56,2.78,.67],[s*1.13,3.27,.68],[s*1.28,3.83,.61]]);
        for(const [x,y,d] of [[.54,2.73,-.12],[1.1,3.25,.56]]){
          cord(wood,.078,[[s*x,y,.67],[s*(x+d),y+.24,.7],[s*(x+d),y+.52,.7]]);
          oval(wood,s*(x+d),y+.52,.7,.078);
        }
        oval(wood,s*1.28,3.83,.61,.095);ring(gold,s*.41,2.16,.59,.14,.046,true);
      }
    },
    halo(){
      const y=3.78;
      const core=new T.MeshBasicMaterial({color:'#ffdd14',toneMapped:false});
      ring(core,0,y,.08,1.22,.072,true);
      ring(gold,0,y,.08,1.04,.024,true);
      // A local alpha falloff avoids a full-screen bloom pass in every cat preview.
      for(const [width,opacity] of [[.13,.46],[.21,.26],[.32,.14],[.46,.064]]){
        const aura=new T.MeshBasicMaterial({color:'#ffc400',transparent:true,opacity,depthWrite:false,toneMapped:false});
        ring(aura,0,y,.08,1.22,width,true);
      }
      star(core,1.13,y+.09,.61,.17);
      star(core,-.93,y-.04,.88,.104);
    }
  };

  function glasses(kind,frame,lens){
    const y=1.09,z=1.73;
    const mono=kind==='monocle',sport=kind==='goggles';
    if(!mono)cord(frame,.057,[[-.27,y,z],[0,y+.105,z+.03],[.27,y,z]]);
    for(const s of mono?[1]:sides){
      const x=.68*s;
      const shape=()=>{
        switch(kind){
          case 'cat':return [[-.46,.18],[.67,.43],[.49,-.13],[.18,-.34],[-.21,-.31],[-.44,-.13]].map(([u,v])=>[x+s*u,y+v]);
          case 'octagon':return around(8,a=>[x+.52*sin(a+PI/8),y+.47*cos(a+PI/8)]);
          case 'diamond':return around(4,a=>[x+.58*sin(a),y+.41*cos(a)]);
          case 'frames':return [[-.54,.32],[.54,.32],[.47,-.32],[-.47,-.32]].map(([u,v])=>[x+u,y+v]);
          case 'aviator':return around(32,a=>[x+.52*sin(a),y+.4*cos(a)-.11*s*sin(a)]);
          case 'hearts':return around(48,a=>[x+.51*sin(a)**3,y+.06+.032*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))]);
          case 'star':return around(10,(a,i)=>[x+sin(a)*(i%2?.32:.56),y+cos(a)*(i%2?.32:.56)]);
          case 'pixel':return [[-.51,.26],[.51,.26],[.51,-.1],[.36,-.1],[.36,-.24],[.22,-.24],[.22,-.35],[-.23,-.35],[-.23,-.24],[-.38,-.24],[-.38,-.12],[-.51,-.12]].map(([u,v])=>[x+u,y+v]);
          case 'mask':return around(32,a=>[x+.48*sin(a),y+.24*cos(a)+s*.11*sin(a)]);
          default:return around(36,a=>[x+(sport?.56:.49)*sin(a),y+(kind==='shades'?.36:.465)*cos(a)]);
        }
      };
      const pts=shape();
      panel(lens,pts,z,.038,.009);
      if(['diamond','frames','octagon','cat','star'].includes(kind)){
        pts.forEach(([u,v],i)=>{
          const [a,b]=pts[(i+1)%pts.length];
          box(frame,(u+a)/2,(v+b)/2,z,Math.hypot(u-a,v-b)+.056,.087,.095,Math.atan2(b-v,a-u));
        });
      }else if(kind!=='pixel')cord(frame,sport?.088:.047,pts.map(([u,v])=>[u,v,z]),true);
      oval(ivory,x-.16,y+.125,z+.039,.094,.035,.017,.65);
      if(mono){
        cord(gold,.024,[[1.14,1,1.73],[1.46,.35,1.72],[1.87,.37,1.25],[1.8,.87,.42]]);
        oval(gold,1.16,1,z,.078);
      }else{
        cord(frame,sport?.082:.045,[[s*1.08,y+.085,z],[s*1.33,1.22,1.64],[s*1.69,1.19,1],[s*1.8,.95,.27]]);
        oval(silver,1.26*s,1.2,1.69,.062);
      }
    }
  }
  const face={
    round(){glasses('round',gold,glass('#95cfff',.24))},
    monocle(){glasses('monocle',gold,glass('#73e5ed',.33))},
    shades(){glasses('shades',ink,glass('#161832',.94))},
    pixel(){glasses('pixel',ink,ink);for(const x of [-.84,.5])for(let i=0;i<3;i++)box(ivory,x+i*.125,1.24-i*.13,1.78,.125,.125,.035)},
    hearts(){glasses('hearts',rose,glass('#ff4077',.66))},
    starglasses(){glasses('star',gold,glass('#9241dc',.67))},
    bunny(){glasses('cat',rose,glass('#cf628b',.42))},
    octagon(){glasses('octagon',silver,glass('#46339d',.7))},
    diamond(){glasses('diamond',gold,glass('#12caa7',.56))},
    frames(){glasses('frames',ink,glass('#bacbfa',.19))},
    aviator(){
      glasses('aviator',gold,glass('#473833',.8));
      box(gold,0,1.43,1.74,.84,.05,.052);
    },
    patch(){
      cord(ink,.057,[[-1.78,1.58,.22],[-1.5,1.48,1],[-.7,1.09,1.72],[.53,1.61,1.48],[1.68,1.78,.53]]);
      panel(ink,[[-1.18,1.39],[-.22,1.39],[-.28,.92],[-.56,.68],[-.86,.68],[-1.13,.91]],1.77,.06,.045);
      star(gold,-.7,1.08,1.84,.22);
    },
    sunvisor(){
      const outline=[[-1.43,1.43],[1.43,1.43],[1.18,.81],[.36,.74],[0,.91],[-.36,.74],[-1.18,.81]];
      panel(glass('#183da1',.84),outline,1.76);
      box(ink,0,1.46,1.77,2.95,.15,.13);
      box(light('#71ecff'),0,1.36,1.82,2.7,.044,.04);
      for(const s of sides)cord(ink,.082,[[s*1.41,1.46,1.77],[s*1.71,1.36,1.11],[s*1.78,1.05,.26]]);
    },
    goggles(){
      glasses('goggles',metal('#bd6835'),glass('#416174',.67));
      for(const s of sides)ring(gold,s*.68,1.09,1.81,.437,.026).scale.x=1.2;
    },
    mask(){
      const plum=metal('#864ad2');
      glasses('mask',plum,glass('#372050',.78));
      for(const s of sides)panel(plum,[[.24,1.28],[1.49,1.62],[1.26,.98],[.99,.84],[1.12,1.25],[.64,1.36]].map(([x,y])=>[x*s,y]),1.76);
      star(gold,0,1.26,1.84,.19);
    }
  };

  // Rounded-square section follows the torso. Dip below the note only at the front.
  const pow=v=>Math.sign(v)*Math.abs(v)**.56;
  const collarPoint=(a,dy=0)=>[1.71*pow(sin(a)),-.62-.69*Math.max(0,cos(a))+dy,1.22*pow(cos(a))];
  const collar=(m,r=.085,dy=0)=>cord(m,r,around(40,a=>collarPoint(a,dy)),true);
  function necklace(n,f){
    const path=new T.CatmullRomCurve3(around(48,a=>new T.Vector3(...collarPoint(a))),true);
    for(let i=0;i<n;i++){
      const t=i/n,v=path.getTangentAt(t);
      f(path.getPointAt(t).toArray(),Math.atan2(-v.z,v.x),i);
    }
  }
  const neck={
    scarf(){
      collar(rose,.16);collar(rose,.145,-.18);collar(ivory,.03,-.32);
      box(rose,.56,-1.96,1.53,.39,1.22,.16,.29);
      for(const i of [0,1])box(ivory,.68+i*.036,-2.34-i*.125,1.54,.4,.052,.17,.29);
      oval(rose,.4,-1.4,1.43,.31,.23,.22);
    },
    tie(){collar(ink);bow(rose,0,-1.42,1.47,1.16)},
    bell(){
      collar(rose,.115);ring(gold,0,-1.46,1.43,.13,.048);
      oval(gold,0,-1.87,1.56,.36);ring(gold,0,-1.83,1.56,.355,.032,true);
      oval(ink,0,-1.96,1.91,.068,.068,.024);box(ink,0,-2.04,1.88,.032,.16,.028);
    },
    medal(){
      collar(blue,.105);
      for(const s of sides)box(blue,s*.31,-1.51,1.44,.22,.85,.085,-s*.85);
      drum(gold,0,-1.97,1.55,.45,.45,.14).rotation.x=PI/2;
      ring(gold,0,-1.97,1.63,.406,.041);star(ivory,0,-1.97,1.66,.3);
    },
    lei(){
      collar(mint,.05);
      const colors=[rose,ivory,cloth('#ff9245')];
      necklace(15,([x,y,z],a,i)=>flower(colors[i%3],x,y-.08,z,a,1.18));
    },
    chain(){
      necklace(32,(p,a,i)=>{
        const o=ring(gold,...p,.177,.043);
        o.rotation.order='YXZ';o.rotation.y=a;o.rotation.x=i%2?.65:-.65;
      });
      star(gold,0,-1.81,1.56,.41);ring(gold,0,-1.5,1.45,.1,.036);
    },
    pearls(){
      const pearl=paint('#fff4ef',{iridescence:.44,roughness:.28});
      necklace(34,p=>oval(pearl,...p,.157));
      oval(mint,0,-1.64,1.47,.165,.22,.14);
    },
    bandana(){
      collar(blue,.129);
      panel(blue,[[-.89,-1.19],[.89,-1.19],[0,-2.13]],1.44,.07,.045);
      cord(ivory,.03,[[-.72,-1.28,1.51],[0,-2,1.52],[.72,-1.28,1.51]]);
      star(ivory,0,-1.56,1.53,.19);
    },
    swimring(){
      collar(ink,.066);
      panel(blue,[[-.27,-1.26],[.27,-1.26],[.14,-1.59],[.28,-2.36],[0,-2.64],[-.28,-2.36],[-.14,-1.59]],1.55);
      for(const i of [0,1,2])box(ivory,0,-1.8-i*.23,1.63,.37+i*.055,.057,.032,.42);
      box(ink,0,-1.56,1.63,.33,.06,.033);
    },
    straw(){
      collar(gold,.05);
      drum(ink,0,-1.75,1.58,.42,.42,.12).rotation.x=PI/2;
      ring(gold,0,-1.75,1.66,.416,.05);
      for(const s of sides)panel(s>0?rose:ivory,[[-.095,-1.75],[.095,-1.75],[s*.14,-1.75+s*.31]],1.69,.035,.01);
      oval(gold,0,-1.75,1.74,.065);
    },
    party(){
      collar(silver,.047);ring(silver,0,-1.47,1.43,.132,.032);
      const gem=add(new T.OctahedronGeometry(.39),metal('#a365fc'),0,-1.94,1.6);
      gem.scale.y=1.44;gem.rotation.y=.4;
      ring(gold,0,-1.81,1.6,.33,.025,true);
    },
    headphones(){
      collar(ink,.135);
      for(const s of sides){
        const x=s*.61;
        drum(ink,x,-1.5,1.53,.39,.39,.35).rotation.x=PI/2;
        ring(silver,x,-1.5,1.72,.34,.032);
        ring(silver,x,-1.5,1.72,.24,.036);
        box(silver,x,-1.03,1.46,.17,.27,.11,-s*.25);
      }
    },
    locket(){
      collar(gold,.044);
      panel(metal('#de1843'),around(40,a=>[.028*16*sin(a)**3,-1.79+.028*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))]),1.54);
      star(ivory,-.2,-1.64,1.64,.077);
    },
    keychain(){
      collar(ink,.067);ring(gold,0,-1.64,1.55,.222,.063);
      box(gold,0,-2.14,1.55,.1,.66,.08);
      for(const y of [-2.2,-2.4])box(gold,.12,y,1.55,.27,.086,.092);
    },
    sailor(){
      collar(blue,.103);
      for(const s of sides){
        panel(blue,[[0,-1.44],[s*1.04,-1.12],[s*.92,-1.76],[s*.45,-1.94]],1.44);
        box(ivory,s*.68,-1.75,1.54,.48,.06,.04,s*.37);
      }
      bow(rose,0,-1.65,1.66,.69);
    }
  };
  const z=-1.64;
  function insect(thin){
    const fill=thin?glass('#44dfde',.74):paint('#9556ef');
    for(const s of sides)for(const upper of [true,false]){
      const points=upper?[[.12,-.94],[1.41,.84],[3.17,1.88],[3.56,1.72],[3.22,.58],[2.46,-.19]]:[[.15,-.88],[2.46,-.28],[2.92,-.92],[2.26,-1.92],[1.77,-2.16],[.88,-1.74]];
      const coords=points.map(([x,y])=>[s*x,thin?(y+.86)*.68-.86:y]);
      panel(fill,coords,z);
      for(const depth of [-.09,.09]){
      cord(thin?mint:ink,.052,coords.map(([x,y])=>[x,y,z+depth]),true);
      for(const i of [2,4])cord(thin?mint:ink,.03,[coords[0],coords[i]].map(([x,y])=>[x,y,z+depth]));
      if(!thin)star(ivory,s*(upper?2.54:2.06),upper?.75:-1.17,z+depth,.28);
      }
    }
    box(ink,0,-.86,z,.45,1.25,.39);
  }
  const back={
    wings(){
      const snow=paint('#fffaf0',{roughness:.64}),shade=paint('#b6c4ee');
      for(const s of sides){
        // The narrow root is fixed to the clasp. Each feather has a raised central vane.
        const feather=(x,y,u,v,w,d,m)=>{
          const len=Math.hypot(u-x,v-y);
          const point=(t,h)=>[s*(x+(u-x)*t-(v-y)*h/len),y+(v-y)*t+(u-x)*h/len];
          panel(m,[[0,0],[.22,w*.6],[.51,w],[.77,w*.81],[1,0],[.76,-w*.58],[.45,-w*.87],[.1,-w*.46]].map(p=>point(...p)),d,.084,.013);
          panel(ivory,[point(.14,0),point(.58,w*.24),point(.93,0),point(.56,-w*.08)],d-.058,.022,.005);
          panel(ivory,[point(.14,0),point(.58,w*.24),point(.93,0),point(.56,-w*.08)],d+.058,.022,.005);
        };
        for(let i=0;i<7;i++)feather(.2,-.92,4.38-.155*i-.027*i*i,2.52-i*.665,.4,z-.033*i,i%2?shade:snow);
        for(let i=0;i<5;i++)feather(.19,-.9,3.21-.21*i,2.02-i*.677,.33,z-.29-i*.04,snow);
        for(let i=0;i<4;i++)feather(.15,-.88,2.22-.21*i,1.08-i*.63,.29,z-.53-i*.044,i%2?snow:ivory);
        cord(gold,.047,[[s*.21,-.78,z-.78],[s*.96,.05,z-.73],[s*1.65,.91,z-.62]]);
      }
      // Sweep the feather tips backwards, leaving the central clasp on the back.
      for(const part of group.children){
        const p=part.geometry.attributes.position;
        for(let i=0;i<p.count;i++){
          const x=Math.max(0,Math.abs(p.getX(i))-1);
          p.setZ(i,p.getZ(i)-.107*x*x);
        }
        part.geometry.computeVertexNormals();
      }
      drum(gold,0,-.84,z-.48,.41,.41,.75).rotation.x=PI/2;
      star(ivory,0,-.84,z-.9,.308);
    },
    backpack(){
      box(mint,0,-1.47,-1.69,2.28,1.89,.81);
      box(blue,0,-1.99,-2.14,1.79,.61,.27);
      panel(blue,[[-1.12,-.57],[1.12,-.57],[1.08,-1.14],[0,-1.43],[-1.08,-1.14]],-2.15);
      cord(ink,.072,[[-.38,-.64,-1.69],[0,-.26,-1.62],[.38,-.64,-1.69]]);
      for(const s of sides){
        box(ink,.74*s,-1.48,-2.3,.17,1.56,.075);
        box(gold,.74*s,-1.48,-2.38,.29,.26,.09);
        cord(ink,.084,[[s*.77,-.7,-1.56],[s*1.62,-.54,-.84],[s*1.79,-.56,.06],[s*1.64,-1.32,.82],[s*1.57,-1.73,-.84],[s*.88,-1.9,-1.51]]);
      }
    },
    horns(){
      for(const s of sides){
        const points=[[.14,-1],[1.18,1.13],[2.12,2.05],[2.19,1.42],[3.25,.84],[3.9,-.73],[3.06,-.37],[2.33,-.83],[1.55,-.56],[1.09,-1.45]];
        panel(cloth('#aa2142'),points.map(([x,y])=>[s*x,y]),z);
        for(const depth of [-.13,.13])for(const i of [5,7,9])cord(ink,.08,[points[0],points[3],points[i]].map(([x,y])=>[s*x,y,z+depth]));
        drum(gold,s*2.15,1.92,z-.07,.01,.17,.65);
      }
    },
    propeller(){
      for(const s of sides){
        panel(silver,[[.13,-.98],[.46,-.24],[3.89,.73],[3.54,.02],[1.6,-1.06]].map(([x,y])=>[s*x,y]),z,.22);
        for(const i of [0,1])box(i?blue:rose,s*(3.28-i*.32),.15-i*.14,z-.15,.23,.73,.081,-s*.44);
      }
      box(blue,0,-.67,z-.05,1.12,1.18,.54);
    },
    astronaut(){
      box(silver,0,-1,z,1.63,1.72,.69);
      box(ink,0,-1,z-.4,1.23,.94,.18);
      for(const s of sides){
        box(silver,s*1.31,-.86,z,1.24,.17,.2);
        box(ink,s*2.49,-.86,z,1.89,1.36,.1);
        for(let i=0;i<3;i++)for(let j=0;j<2;j++)box(blue,s*(1.9+i*.59),-1.18+j*.64,z-.07,.53,.58,.059);
        ring(mint,s*.28,-1,z-.51,.145,.041);
      }
    },
    surfboard(){
      const shape=[[-1.26,.07],[0,.43],[1.26,.07],[1.11,-1.52],[0,-2.5],[-1.11,-1.52]];
      panel(gold,shape,z,.19);
      panel(blue,shape.map(([x,y])=>[x*.88,(y+1)*.88-1]),z-.13);
      star(gold,0,-.84,z-.23,.73);
    },
    balloon(){insect(false)},
    fairy(){insect(true)},
    katana(){
      const blade=box(ink,0,-.64,z-.13,.31,4.48,.21,.76);
      for(const i of [-1,1])box(gold,-i*1.5,-.64+i*1.58,z-.14,.39,.17,.27,blade.rotation.z);
      box(gold,-.95,.36,z-.14,1,.13,.32,.76);
      for(let i=0;i<4;i++)box(rose,-1.09-.106*i,.51+i*.112,z-.25,.29,.069,.055,1.09);
    },
    quiver(){
      for(const i of [-1,0,1]){
        const x=-1.24+i*.41,y=1.89-i*.18;
        box(gold,x+.62,y-1.04,z,.064,2.55,.077,.54);
        panel(rose,[[x,y],[x-.07,y+.56],[x+.26,y+.39],[x+.39,y-.23]],z-.04);
      }
      box(cloth('#935030'),.32,-.96,z-.15,1.39,2.39,.51,.54);
      for(const i of [-1,1])box(gold,.32-i*.51,-.96+i*.86,z-.15,1.46,.11,.56,.54);
    },
    scroll(){
      box(rose,0,-.86,z-.09,.86,4.22,.65,1.05);
      for(const i of [-1,1]){
        box(gold,-1.77*i,-.86+i*1.02,z-.09,1,.23,.78,1.05);
        box(ink,-.55*i,-.86+i*.32,z-.09,.91,.16,.71,1.05);
      }
      star(gold,0,-.86,z-.49,.27);
    },
    cape(){
      const hem=ride?-2.13:-2.76;
      panel(rose,[[-1.28,-.48],[1.28,-.48],[2.12,hem],[0,hem+.13],[-2.12,hem]],z,.16,.065);
      cord(gold,.047,[[-1.92,hem+.13,z-.13],[0,hem+.25,z-.14],[1.92,hem+.13,z-.13]]);
      star(gold,0,-1.23,z-.15,.52);
    },
    guitar(){
      const wood=paint('#dd542f');
      oval(wood,.48,-1.62,z-.18,.76,.82,.22);
      oval(wood,-.09,-1.06,z-.18,.63,.64,.22);
      oval(ink,.03,-1.23,z-.4,.26,.26,.03);
      ring(gold,.03,-1.23,z-.44,.27,.03);
      box(ink,-1.21,.2,z-.34,.32,3.01,.14,.71);
      box(wood,-2.31,1.5,z-.34,.45,.69,.19,.71);
      for(const i of [-1,0,1]){
        box(silver,-.94+i*.075,-.12+i*.064,z-.5,.017,4.04,.02,.71);
        for(const s of sides)oval(gold,-2.31-i*.13+s*.21,1.5+i*.15+s*.18,z-.34,.081);
      }
    },
    bat(){
      for(const s of sides){
        const edge=[[.24,-.72],[1.43,.57],[2.1,1.04],[2.25,.4],[3.1,-.38],[2.38,-.39],[2,-.91],[1.43,-.83],[1,-1.43],[.19,-1.2]];
        panel(cloth('#63388f'),edge.map(([x,y])=>[s*x,y]),z,.12,.052);
        for(const depth of [-.11,.11])for(const j of [4,6,8])cord(ink,.064,[edge[j],edge[2],edge[0]].map(([x,y])=>[s*x,y,z+depth]));
      }
    },
    jetpack(){
      box(ink,0,-1,z,1.96,1.21,.6);
      for(const s of sides){
        const x=s*.86;
        drum(silver,x,-.89,z,.41,.42,1.75);
        oval(blue,x,-.04,z,.405,.37,.405);
        drum(ink,x,-1.77,z,.3,.43,.36);
        ring(mint,x,-1.42,z,.421,.064,true);
        const fire=drum(light('#ff9623'),x,-2.24,z,.287,.01,.71);
        fire.userData.flame=true;
      }
    }
  };
  for(const slot of [head,face,neck,back])if(Object.hasOwn(slot,id)){slot[id]();break}
  if(Object.hasOwn(back,id)){
    if(ride && ['cape','guitar','surfboard','katana','quiver','backpack'].includes(id))group.position.y=.26;
    box(ink,0,-.94-group.position.y,z+.28,.77,.48,.78);
  }
  if(Object.hasOwn(face,id))group.position.z=-.105;
  return group;
}
