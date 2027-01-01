'use strict';
  // One non-interactive canvas spans the main window and fullscreen player.
  window.meowModules.createSnowfall = function createSnowfall(state,mini=false){
    const root=document.body, hooks=state.hooks;
    const player=document.getElementById(mini?'mini':'player');
    const canvas=document.createElement('canvas');
    canvas.id='winter-snow';
    canvas.setAttribute('aria-hidden','true');
    const c=canvas.getContext('2d');
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,last=0,clock=0,w=0,h=0,ratio=0,active=false,moving=false,full=false;
    let ice=[];
    let ledgeScale=1,left=0,span=1,floor=0,step=1,depth=[],limits=[],flakes=[],spray=[];
    const pointer={x:-999,y:-999,vx:0,vy:0,at:-Infinity};
    const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
    const cover=document.getElementById(mini?'mini-art':'fs-cover');
    const artwork=document.getElementById(mini?'cover':'fs-artwork');
    const fullscreen=document.getElementById('fullscreen-player');
    const snowSpeed=()=>clamp(Number(state.settings.winterSnowSpeed)||100,25,175)/100;
    const banks=[{depth:[]},{depth:[]}];
    let rim=null;
    // Keep snow mass in cover coordinates. Only the upper silhouette catches flakes.
    function moveRim(dt){
      if(!state.settings.winterCover || !full || (!mini && !root.classList.contains('fullscreen-player-open')) || !state.current || fullscreen?.classList.contains('vinyl-mode')){
        rim=null;return;
      }
      const box=cover.getBoundingClientRect();
      if(!box.width){rim=null;return}
      const points=hooks.coverOutline().points;
      const fresh=rim?.points!==points || rim.track!==state.current.id;
      if(fresh){
        rim={slides:[],points,track:state.current.id,edge:points.map(()=>({snow:0})),bins:[]};
      }
      const {edge,bins}=rim, n=edge.length;
      const turn=el=>parseFloat(getComputedStyle(el).rotate)||0;
      const a=(turn(artwork)+turn(cover))*Math.PI/180;
      const cos=Math.cos(a),sin=Math.sin(a);
      const scale=box.width/(200*(Math.abs(cos)+Math.abs(sin)));
      const cx=box.left+box.width/2,cy=box.top+box.height/2;
      for(let i=0;i<n;i++){
        const p=points[i],v=edge[i];
        v.x=cx+scale*(p.x*cos-p.y*sin);
        v.y=cy+scale*(p.x*sin+p.y*cos);
      }
      bins.length=Math.ceil(box.width)+6;bins.fill(-1);
      rim.origin=box.left-3;
      for(let i=0;i<n;i++){
        const v=edge[i],next=edge[(i+1)%n],prev=edge[(i+n-1)%n];
        const dx=next.x-prev.x,dy=next.y-prev.y;
        const ds=Math.max(.001,Math.hypot(dx,dy));
        v.up=dx/ds;v.slope=dy/ds;v.ds=ds*.5;
        if(next.x<=v.x)continue;
        for(let x=Math.ceil(v.x-rim.origin);x<next.x-rim.origin;x++){
          if(bins[x]<0 || edge[bins[x]].y>v.y)bins[x]=i;
        }
      }
      // Powder starts creeping at shallow angles. Release it a grain at a time,
      // with different friction and release phases along the rotating contour.
      const rate=snowSpeed();
      const depthScale=mini?clamp(box.width/180,.22,1):1;
      for(let i=0;i<n;i++){
        const v=edge[i],j=bins[Math.round(v.x-rim.origin)];
        const exposed=j>=0 && v.y<=edge[j].y+4;
        if(fresh){
          v.grip=.12+.08*Math.sin(i*.18)+.12*Math.random();
          v.flow=0;v.delta=0;
          v.loose=Math.random();
          if(exposed && v.up>.62)v.snow=depthScale*(6.6+1.55*Math.sin(i*.31)+.55*Math.cos(i*.8))*v.up;
        }
        const slope=Math.abs(v.slope);
        const slip=clamp((slope-v.grip+.06)*3.1,0,1);
        if(exposed && v.up>.6){
          const limit=depthScale*clamp(scale*6.7,5,12)*(.87+.11*Math.cos(i*.41)+.09*Math.sin(i*.88));
          v.snow=Math.min(limit,v.snow+dt*rate*1.8*v.up*(1-slip));
        }
        if(v.snow<=0)continue;
        const next=edge[(i+n+Math.sign(v.slope))%n];
        // Move settled powder downhill before releasing individual grains.
        v.flow+=(slip*(6+42*slope)-v.flow)*(1-Math.exp(-dt*6));
        if(v.up>.18 && next.up>.12){
          const flux=Math.min(v.snow*.45,v.snow*v.flow*dt/Math.max(1,v.ds),Math.max(0,9-next.snow));
          v.delta-=flux;next.delta+=flux;
        }
        const loss=Math.min(v.snow*.48,dt*(v.up<=.18 ? 23 : slip*(1.4+5*slope)+Math.max(0,v.snow-7.5)*1.5));
        v.snow-=loss;
        v.loose+=loss*1.35;
        if(v.loose>=1){
          startSlide(i,.36+Math.random()*.56);
          v.loose-=1;
        }
      }
      for(const v of edge){v.snow=Math.max(0,v.snow+v.delta);v.delta=0}
      moveSlides(dt);
    }
    function startSlide(i,r){
      const {edge,slides}=rim,v=edge[i];
      if(slides.length>=420)return;
      slides.push({t:i+Math.random()*.65,r,speed:v.slope*(24+Math.random()*55),x:v.x,y:v.y,
        drag:.64+Math.random()*.82,offset:Math.random()*2,release:.12+.40*Math.random()});
    }
    function moveSlides(dt){
      const {edge,slides}=rim,n=edge.length;
      for(let k=slides.length-1;k>=0;k--){
        const p=slides[k];
        let time=dt;
        do{
          const i=Math.floor(p.t),v=edge[i],next=edge[(i+1)%n],f=p.t-i;
          const tx=v.up+(next.up-v.up)*f, ty=v.slope+(next.slope-v.slope)*f;
          const lift=p.r+p.offset+v.snow*.6;
          p.x=v.x+(next.x-v.x)*f+ty*lift;
          p.y=v.y+(next.y-v.y)*f-tx*lift;
          if(tx<p.release){
            if(spray.length<540)spray.push({x:p.x,y:p.y,r:p.r,
              vx:clamp(tx*p.speed+Math.sign(ty)*(8+Math.random()*30),-85,85),
              vy:Math.max(32,ty*p.speed),fall:true,drag:p.drag});
            slides.splice(k,1);break;
          }
          // Limit each integration step to a fraction of an outline segment.
          const sub=Math.min(time,.009,.8*v.ds/(Math.abs(p.speed)+7));
          p.speed+=(ty*390-p.speed*p.drag*2.15)*sub;
          if(Math.abs(p.speed)<9 && Math.abs(ty)<v.grip){
            v.snow=Math.min(10,v.snow+p.r*.55);slides.splice(k,1);break;
          }
          p.t=(p.t+n+p.speed*sub/v.ds)%n;
          time-=sub;
        }while(time>0);
      }
    }
    function landOnRim(f,prev){
      if(!rim || f.vy<=0)return false;
      const i=rim.bins[Math.floor(f.x-rim.origin)];
      if(!(i>=0))return false;
      const edge=rim.edge,v=edge[i],top=v.y-v.snow;
      if(prev-f.r>top+1 || f.y+f.r<top)return false;
      if(Math.abs(v.slope)>v.grip)startSlide(i,.52+f.r*.39);
      else for(let d=-2;d<=2;d++){
        const p=edge[(i+d+edge.length)%edge.length];
        if(p.up>.7)p.snow=Math.min(10,p.snow+f.r*.58*(1-Math.abs(d)/3));
      }
      return true;
    }

    function paintRim(){
      if(!rim)return;
      const edge=rim.edge;
      c.save();c.lineCap='round';c.globalAlpha=1;
      for(let k=0;k<2;k++){
        c.strokeStyle=k?'#f8fdff':'#abd3ec';
        for(let i=0;i<edge.length;i++){
          const v=edge[i],p=edge[(i+1)%edge.length];
          if(v.snow<.25)continue;
          const q=p.snow>.25?p:v;
          c.lineWidth=Math.max(.6,(v.snow+q.snow)*.5*(k ? .79:1)+.7);
          c.beginPath();
          c.moveTo(v.x,v.y-v.snow*(k ? .48:.31));
          c.lineTo(q.x,q.y-q.snow*(k ? .48:.31));
          c.stroke();
        }
      }
      for(const p of rim.slides){
        c.fillStyle='#cee8fa';c.beginPath();c.arc(p.x,p.y,p.r,0,Math.PI*2);c.fill();
        c.fillStyle='#ffffff';c.beginPath();c.arc(p.x,p.y-p.r*.25,p.r*.86,0,Math.PI*2);c.fill();
      }
      c.restore();
    }


    let flakeScale=1;
    function seed(f,initial){
      const size=Math.random()**1.5;
      f.x=Math.random()*w;f.y=initial?Math.random()*h:-6;
      f.size=size;f.r=(.65+size*1.65)*flakeScale;f.speed=29+size*48;f.vx=0;f.vy=f.speed*snowSpeed();
      f.phase=Math.random()*Math.PI*2;f.alpha=.27+size*.5;
      f.crystal=size>.86 && Math.random()<.54;
      return f;
    }
    function layout(redraw=true){
      if(!active)return;
      const scale=Math.min(devicePixelRatio,mini?2:1.25,Math.sqrt(1550000/(innerWidth*innerHeight)));
      if(w!==innerWidth||h!==innerHeight||ratio!==scale){
        if (mini) {
          flakeScale=clamp(Math.sqrt(innerWidth*innerHeight/220000),.68,1);
          for (const f of flakes) {
            f.x*=innerWidth/w;f.y*=innerHeight/h;
            f.r=(.65+f.size*1.65)*flakeScale;
          }
        }
        w=innerWidth;h=innerHeight;ratio=scale;
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
        c.setTransform(ratio,0,0,ratio,0,0);
        const count=mini?clamp(Math.round(w*h/2350),14,196):clamp(Math.round(w*h/6900),62,320);
        flakes=flakes.filter(f=>f.x<w&&f.y<h).slice(0,count);
        while(flakes.length<count)flakes.push(seed({},true));
      }
      const box=player.getBoundingClientRect();
      // Keep the ledge and fullscreen ground independent, including across resizes.
      const wasFull=full;
      full=mini||root.classList.contains('fullscreen-player-open')||!box.width||!box.height;
      if(full!==wasFull){spray=[];rim=null}
      // Only the horizontal part of the player can support a drift.
      const style=full?null:getComputedStyle(player);
      const inset=r=>Math.min(box.width/2,box.height/2,parseFloat(r)||0);
      const start=full?0:inset(style.borderTopLeftRadius);
      const end=full?0:inset(style.borderTopRightRadius);
      left=full?0:box.left+start;
      span=full?w:Math.max(1,box.width-start-end);
      if(!full && !ice.length){
        ice=makeIce();
      }
      floor=full?h:box.top;
      if(mini){
        if(redraw)paint();
        return;
      }
      // Fit the powder into the existing gutter at every interface scale.
      if(!full){
        const gap=box.top-document.querySelector('.app-shell .main').getBoundingClientRect().bottom;
        ledgeScale=clamp((gap+3)/20,.42,1);
      }
      // Preserve the same snow samples as the rail changes width.
      const n=Math.max(2,Math.round(w/4));
      step=span/n;
      const bank=banks[Number(full)];
      if(bank.depth.length!==n+1){
        const prev=bank.depth;
        const hash=i=>{const x=Math.sin(88.71*i+5.28)*43758;return x-Math.floor(x)};
        const noise=(x,size,offset)=>{
          const u=x/size,i=Math.floor(u),t=u-i;
          return hash(i+offset)+(hash(i+offset+1)-hash(i+offset))*t*t*(3-2*t);
        };
        bank.limits=Array.from({length:n+1},(_,i)=>{
          const x=i*step;
          return 5+10*noise(x,68,0)+4*noise(x,28,100)+1.5*noise(x,12,330);
        });
        bank.depth=bank.limits.map((limit,i)=>{
          if(!prev.length)return limit*(full ? .32 : .87);
          const x=i*(prev.length-1)/n,j=Math.floor(x);
          return prev[j]+((prev[j+1]??prev[j])-prev[j])*(x-j);
        });
      }
      depth=bank.depth;limits=bank.limits;


      if(!moving)moveRim(0);
      if(redraw)paint();
    }
    // ResizeObserver can report the final box before its animated corners settle.
    function settleLedge(event){
      if(event.target===player && /radius|transform|margin|padding/.test(event.propertyName))scheduleLayout();
    }
    // Coalesce resize, theme and class notifications into the next snow frame.
    let pendingLayout=false;
    function scheduleLayout(){
      if(!active)return;
      if(moving)pendingLayout=true;
      else layout();
    }
    const observer=new ResizeObserver(scheduleLayout);
    const modeObserver=new MutationObserver(()=>{
      if (!mini) syncLayer();
      scheduleLayout();
    });
    function height(i){
      if(full)return depth[i];
      const distance=Math.min(i*step,span-i*step);
      const shoulder=clamp(distance/6,0,1);
      return depth[i]*ledgeScale*shoulder*shoulder*(3-2*shoulder);
    }
    // Icicles only change geometry while growing or after a swipe.
    let iceShape, iceLight, iceKey='', iceDirty=true, nextGrowth=Infinity;
    function paintBank(){
      if(mini || (full && !state.settings.winterFloor))return;
      const snow=c.createLinearGradient(0,floor-(full?23:Math.max(3,12*ledgeScale)),0,floor+1);
      snow.addColorStop(0,'#fff');snow.addColorStop(.64,'#e1f4ff');snow.addColorStop(1,'#a4d4ec');
      c.fillStyle=snow;
      c.beginPath();
      c.moveTo(left,floor-height(0));
      for(let i=1;i<depth.length;i++){
        const x=left+(i-1)*step,mid=x+step*.5;
        c.quadraticCurveTo(x,floor-height(i-1),mid,floor-(height(i-1)+height(i))*.5);
      }
      const right=left+span;
      c.lineTo(right,floor-height(depth.length-1));
      c.lineTo(right,floor);
      c.lineTo(left,floor);
      c.closePath();if(full || state.settings.winterBank)c.fill();
      if(full || !state.settings.winterIce)return;
      const key=[left,span,floor,ice.length].join(':');
      if(iceDirty || iceKey!==key || clock>=nextGrowth){
        nextGrowth=Infinity;
        iceKey=key;
        iceShape=new Path2D();iceLight=new Path2D();iceDirty=false;
        for(const ic of ice){
        if(clock<ic.regrow){nextGrowth=Math.min(nextGrowth,ic.regrow);continue}
        if(clock-ic.regrow<5)iceDirty=true;
        const x=left+ic.u*span,y=floor-.8;
        if(x<left+10 || x>left+span-10)continue;
        const size=iceSize(ic);
        if(size<.6)continue;
        const r=ic.width*Math.min(1,size/4);
        iceShape.moveTo(x-r*1.6,y);iceShape.quadraticCurveTo(x-r*.65,y+1,x-r*.6,y+size*.43);
        iceShape.lineTo(x+.3,y+size);iceShape.quadraticCurveTo(x+r*.76,y+1,x+r*1.5,y);iceShape.closePath();
        iceLight.moveTo(x-r,y);iceLight.lineTo(x,y+size*.88);iceLight.lineTo(x+r*.25,y);iceLight.closePath();
        }
      }
      c.fillStyle='#92c6e8';c.fill(iceShape);
      c.fillStyle='#effcff';c.fill(iceLight);
    }
    const iceSize=ic=>ic.length*clamp((clock-ic.regrow)/5,0,1);
    function makeIce(){
      iceDirty=true;
      const result=[];
      for(let x=12;x<span-12;x+=16+Math.random()*32){
        const count=1+Math.floor(Math.random()*3);
        for(let i=0;i<count && x<span-10;i++,x+=5+Math.random()*5){
          result.push({u:x/span,length:i===0?12+Math.random()*9:5+Math.random()*7,
            width:1.9+Math.random()*1.35,regrow:-6});
        }
      }
      return result;
    }
    function knockIce(x,y,fromX,fromY,sweptCells){
      if(!state.settings.winterIce)return;
      if(full || (!sweptCells && (Math.min(y,fromY)>floor+21 || Math.max(y,fromY)<floor-28)))return;
      // Sweep the pointer segment so quick swipes cannot skip narrow tips.
      const minX=Math.min(x,fromX)-32,maxX=Math.max(x,fromX)+32;
      for(const ic of ice){
        const px=left+ic.u*span;
        if(px>maxX)break;
        if(px<minX || clock<ic.regrow)continue;
        const py=floor,length=iceSize(ic);
        if(length<1 || px<left+10 || px>left+span-10)continue;
        const cell=clamp(Math.round((px-left)/step),0,depth.length-1);
        if(!sweptCells?.has(cell)){
        const t=x===fromX ? 1:clamp((px-fromX)/(x-fromX),0,1);
        if(Math.abs(fromX+(x-fromX)*t-px)>ic.width+3)continue;
        const yy=fromY+(y-fromY)*t;
        const base=py-height(clamp(Math.round((px-left)/step),0,depth.length-1))-6;
        if(Math.max(y,fromY)<base||Math.min(y,fromY)>py+length+4)continue;
        if(Math.abs(x-fromX)>ic.width+3 && (yy<base || yy>py+length+4))continue;
        }
        iceDirty=true;ic.regrow=clock+5+Math.random()*6;
        if(spray.length<540)spray.push({x:px,y:py,ice:length,r:ic.width,angle:0,
          spin:pointer.vx*.008+Math.random()*4-2,vx:pointer.vx*.13,vy:Math.max(-15,pointer.vy*.12),life:1.55});
        for(let j=0;j<1 && spray.length<56;j++){
          spray.push({x:px,y:py+length*j/4,r:.7+Math.random()*1.2,
            vx:pointer.vx*.12+Math.random()*60-30,vy:-15+Math.random()*52,life:.27+Math.random()*.22});
        }
      }
    }

    function paint(){
      c.clearRect(0,0,w,h);
      c.fillStyle='#f5fbff';
      for(const f of flakes){
        c.globalAlpha=f.alpha*(f.y>floor ? .45 : 1);
        c.beginPath();
        if(f.crystal){
          c.strokeStyle='#e6f7ff';c.lineWidth=1.1;
          for(let i=0;i<6;i++){
            const angle=f.phase+clock*.45+i*Math.PI/3;
            const x=Math.cos(angle)*flakeScale,y=Math.sin(angle)*flakeScale;
            c.moveTo(f.x,f.y);c.lineTo(f.x+5*x,f.y+5*y);
            c.moveTo(f.x+4*x-y,f.y+4*y+x);
            c.lineTo(f.x+2.6*x,f.y+2.6*y);c.lineTo(f.x+4*x+y,f.y+4*y-x);
          }
          c.stroke();
        }else{c.arc(f.x,f.y,f.r,0,Math.PI*2);c.fill()}
      }
      if (overDialog) { c.globalAlpha=1; return; }
      paintRim();
      for(const p of spray){
        c.globalAlpha=p.fall?1:Math.min(1,p.life*3);
        if(p.ice){
          c.save();c.translate(p.x,p.y);c.rotate(p.angle);
          c.fillStyle='#92c6e8';c.beginPath();c.moveTo(-p.r,0);c.lineTo(p.r,0);c.lineTo(0,p.ice);c.fill();
          c.fillStyle='#effcff';c.beginPath();c.moveTo(-p.r,0);c.lineTo(0,0);c.lineTo(0,p.ice*.9);c.fill();
          c.restore();continue;
        }
        c.beginPath();c.arc(p.x,p.y,p.r,0,Math.PI*2);c.fill();
      }
      c.globalAlpha=1;
      paintBank();
    }
    const overlayHost=document.getElementById('overlay-host');
    let overDialog=false, topDialog=null;
    function syncLayer(){
      if(!active)return;
      const dialogs=document.querySelectorAll('dialog[open]:not(#queue-drawer *)');
      const top=dialogs[dialogs.length-1] || null;
      const covered=!!top || !!overlayHost?.querySelector('.modal-backdrop:not(.is-closing),:scope > .modal,:scope > [role="dialog"]:not(.is-closing)');
      // Keep the ledge, ice and falling particles in the same viewport layer.
      const obscurePlayer=covered && !top?.closest('#rooms');
      if(top!==topDialog && canvas.showPopover){
        if(canvas.matches(':popover-open'))canvas.hidePopover();
        if(top&&!top.matches('#rm-person,.pv-drawer,.profile-qr,.shared-profile,.profile-editor,.profile-crop,.friends-modal')){
          canvas.popover='manual';
          canvas.showPopover();
        }else canvas.removeAttribute('popover');
      }
      topDialog=top;
      if(overDialog!==obscurePlayer){overDialog=obscurePlayer;paint()}
    }
    const layers=new MutationObserver(changes=>{
      if(changes.some(e=>e.type==='attributes' || e.target===root || e.target===overlayHost || (topDialog && !topDialog.isConnected)))syncLayer();
    });
    let swept=0;
    if (!mini) setInterval(()=>{if(swept){window.dispatchEvent(new CustomEvent('plus:snow',{detail:swept}));swept=0}},1000);
    function brush(e){
      if(overDialog)return;
      if(!active || e.pointerType==='touch' && e.type!=='pointerdown')return;
      const now=performance.now(), elapsed=now-pointer.at;
      const dt=Math.max(.012,elapsed/1000);
      pointer.vx=elapsed<140?clamp((e.clientX-pointer.x)/dt,-850,850):0;
      pointer.vy=elapsed<140?clamp((e.clientY-pointer.y)/dt,-500,500):0;
      const sweep=e.type==='pointermove' && elapsed<100;

      if(!moving && !(Math.abs(e.clientY-floor)<46 && kick()))return;
      const oldX=sweep?pointer.x:e.clientX, oldY=sweep?pointer.y:e.clientY;
      pointer.x=e.clientX;pointer.y=e.clientY;pointer.at=now;
      if(mini)return;
      // Reject motion away from the ledge before walking snow cells or icicles.
      if(Math.min(oldY,pointer.y)>floor+26 || Math.max(oldY,pointer.y)<floor-(full?100:52))return;
      const dx=pointer.x-oldX,dy=pointer.y-oldY,length=dx*dx+dy*dy;
      const sweptCells=new Set();
      const from=Math.round((oldX-left)/step), to=Math.round((pointer.x-left)/step);
      for(let i=Math.max(0,Math.min(from,to)-6);i<=Math.min(depth.length-1,Math.max(from,to)+6);i++){
        const x=left+i*step;
        const t=length?clamp(((x-oldX)*dx+(floor-3-oldY)*dy)/length,0,1):0;
        const y=oldY+t*dy, distance=Math.abs(x-oldX-t*dx)/step;
        if(y>floor+(full?5:16)||y<floor-height(i)-(full?6:16))continue;
        const removed=depth[i]*Math.max(0,1-distance/7);
        if(removed>0)sweptCells.add(i);
        depth[i]-=removed;
        if(removed<=.9)continue;
        swept+=removed;
        if(spray.length<88 && (i%2===0 || removed>6))spray.push({x:x+Math.random()*step*2-step,y:floor-height(i)*Math.random()-2,r:1+Math.random()*2.5,
          vx:pointer.vx*(.05+Math.random()*.16)+Math.random()*50-25,vy:-35+Math.random()*80,life:.45+Math.random()*.35});
      }
      knockIce(pointer.x,pointer.y,oldX,oldY,sweptCells);
    }
    // Снег осыпается с панели, даже если анимации выключены в настройках.
    let kickUntil=0,kickTimer=0;
    function kick(){
      if(moving || document.hidden || state.settings.lowSpecMode)return moving;
      kickUntil=performance.now()+3500;clearTimeout(kickTimer);kickTimer=setTimeout(sync,3600);sync();
      return moving;
    }
    let nextSnow=0;
    function tick(now){
      // Pointer events must not double the cost of repainting the full window.
      const interval=Math.max(state.hooks.frameInterval(),1000/30);

      if(pendingLayout){pendingLayout=false;layout(false)}
      nextSnow=(interval && now-nextSnow<interval ? nextSnow : now)+interval;
      frame=window.meowFrames.request(tick,nextSnow);
      const dt=Math.min(.12,(now-last)/1000);
      last=now;clock+=dt;
      moveRim(dt);
      const speed=snowSpeed();
      const wind=12*Math.sin(clock*.51)+6*Math.sin(clock*1.27);
      const impulse=Math.max(0,1-(now-pointer.at)/350);
      for(const f of flakes){
        const dx=f.x-pointer.x,dy=f.y-pointer.y;
        const push=impulse*Math.max(0,1-(dx*dx+dy*dy)/8100)**2;
        f.vx+=(wind+16*Math.sin(clock+f.phase)-f.vx)*dt*2.7+push*(dx*16+pointer.vx)*dt;
        f.vy+=(f.speed*speed-f.vy)*dt*3+push*(dy*14+pointer.vy)*dt;
        const prev=f.y;
        f.x=(f.x+f.vx*dt+w)%w;f.y+=f.vy*dt;
        if(landOnRim(f,prev)){seed(f,false);continue}
        const idx=Math.round((f.x-left)/step);
        if(!mini && !overDialog && idx>=0 && idx<depth.length && f.vy>0){
          const top=floor-height(idx);
          if(prev-f.r<=top && f.y+f.r>=top){
            for(let j=Math.max(0,idx-2);j<=Math.min(depth.length-1,idx+2);j++)
              if(depth[j]<limits[j]*(full ? .55:1))
                depth[j]+=f.r*(full ? .15 : .65)*(1-Math.abs(j-idx)/3);
            seed(f,false);continue;
          }
        }
        if(f.y>h+6)seed(f,false);
      }
      if(mini){paint();return}
      // Loose snow settles under its angle of repose. Preserve shallow irregular drifts.
      const ceiling=Math.min(23,h*.031);
      for(let i=0;i<depth.length-1;i++){
        const diff=depth[i]-depth[i+1];
        const flow=Math.sign(diff)*Math.max(0,Math.abs(diff)-step*(full ? .29 : .52))*Math.min(.48,dt*11);
        depth[i]-=flow;depth[i+1]+=flow;
        const base=limits[i]*(full ? .35 : 1);
        depth[i]+=(base-depth[i])*dt*(depth[i]>base ? .024:.093)*speed;
        if(full)depth[i]=Math.min(depth[i],ceiling);
      }
      for(let i=spray.length-1;i>=0;i--){
        const p=spray[i];
        if(p.fall){
          p.vx+=(wind+9*Math.sin(clock*2+p.drag*12)-p.vx)*dt*1.25;
          p.vy+=(320-p.vy*p.drag*1.85)*dt;
        }else if(p.ice){p.vy+=dt*620;p.angle+=p.spin*dt}
        else p.vy+=dt*370;
        p.x+=p.vx*dt;p.y+=p.vy*dt;
        if(!p.fall){
          p.life-=dt;
          if(p.life<=0 || p.y-p.r>h || p.x< -24 || p.x>w+24){spray[i]=spray[spray.length-1];spray.pop()}
          continue;
        }
        const j=Math.round((p.x-left)/step);
        if(j<0 || j>=depth.length){spray.splice(i,1);continue}
        if(p.y+p.r<floor-height(j))continue;
        // Transfer each grain to the impact site, spreading over a wider base as it builds up.
        const radius=Math.ceil((11+p.r*3+depth[j]*.7)/step);
        // A wider footprint spreads the same grain over more cells.
        const mass=.48*p.r*p.r/(step*radius*16/15);
        for(let d=-radius;d<=radius;d++){
          const idx=j+d;
          if(idx<0 || idx>=depth.length)continue;
          const weight=1-(d/radius)**2;
          depth[idx]=Math.min(ceiling,depth[idx]+mass*weight*weight*Math.max(0,1-depth[idx]/ceiling));
        }
        spray.splice(i,1);
      }


      paint();
    }
    function sync(){
      root.style.setProperty('--snow-speed',String(snowSpeed()));
      const show=root.classList.contains('winter-flakes');
      const animate=show && !document.hidden && !state.settings.lowSpecMode && (state.settings.animations!==false || performance.now()<kickUntil);
      if(active===show && moving===animate){
        if (mini && active && !moving) layout();
        return;
      }
      if(frame)window.meowFrames.cancel(frame);
      frame=0;moving=animate;
      if(show!==active){
        active=show;
        if(show){
          (mini?player:root).append(canvas);observer.observe(player);
          layers.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
          if(overlayHost)layers.observe(overlayHost,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
          syncLayer();
          modeObserver.observe(root,{attributes:true,attributeFilter:['class']});
          modeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-ui-theme','data-wallpaper']});
          player.addEventListener('transitionend',settleLedge);
          player.addEventListener('transitioncancel',settleLedge);
          window.addEventListener('resize',scheduleLayout);
          window.addEventListener('pointermove',brush,{passive:true});
          window.addEventListener('pointerdown',brush,{passive:true,capture:true});
        }else{
          layers.disconnect();topDialog=null;overDialog=false;
          canvas.removeAttribute('popover');
          observer.disconnect();modeObserver.disconnect();
          player.removeEventListener('transitionend',settleLedge);
          player.removeEventListener('transitioncancel',settleLedge);
          window.removeEventListener('resize',scheduleLayout);window.removeEventListener('pointermove',brush);
          window.removeEventListener('pointerdown',brush,true);ice=[];
          canvas.remove();canvas.width=canvas.height=0;w=h=0;rim=null;flakes=[];depth=[];spray=[];banks.forEach(bank=>bank.depth=[]);
        }
      }
      if(!active)return;
      layout();
      if(moving){last=performance.now()-32;frame=window.meowFrames.request(tick)}
    }

    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
    if (mini) window.addEventListener('pagehide',()=>{
      root.classList.remove('winter-flakes');
      sync();
      clearTimeout(kickTimer);
      document.removeEventListener('visibilitychange',sync);
      reduced.removeEventListener('change',sync);
    },{once:true});
    return sync;
  };
