const {chromium}=require('../workers/rooms/node_modules/playwright-core');
const assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(require('node:path').resolve('web/index.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'msedge',args:['--allow-file-access-from-files']});
 try{
  const page=await browser.newPage(),errors=[],calls=[];
  page.setDefaultTimeout(7500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route(/^https?:/,r=>r.abort());
  await page.exposeFunction('record',s=>calls.push(s));
  await page.addInitScript(settings=>{
   window.__TAURI__={core:{invoke:async(_,{channel,payload})=>{
    if(channel==='volna:profile-view')return {ok:true,appearance:window.look=payload.appearance||window.look||{},path:payload.image};
    if(channel==='volna:account'){
     await record(payload.action);
     if(payload.listeningMs)await record(payload.action+':'+payload.listeningMs);
     if(payload.action==='listening')window.timePayload=payload;
     if(payload.action==='me'&&location.hash==='#resume'){
      const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const profile={display_name:'QA',theme:{privacy:{open:false,music:false,hours:true,visible:false}},photoSource:'local',bio:'preserved',avatar_key:'a',banner_key:'b',rewards:{outfit:{},done:{}}};
      if(payload.hydrate)Object.assign(profile,{avatar:image,banner:image});
      return {ok:true,id:'restored',login:'qa_test',role:'user',linked:true,yandexLinked:true,badges:[],items:[],profile,revision:7};
     }
     if(payload.action==='me'&&location.hash==='#pending-media'){
      const profile={display_name:'QA',photoSource:'local',avatar_key:'a',bio:'available',rewards:{outfit:{}}};
      if(!payload.localFirst){
        if(!payload.hydrate)throw Error('Missing media refresh');
        await new Promise(resolve=>window.releaseMedia=resolve);
        profile.avatar='data:image/png;base64,AA==';
      }
      return {ok:true,id:'pending',login:'qa_test',role:'user',linked:true,yandexLinked:true,badges:[],items:[],profile,revision:7,mediaPending:!!payload.localFirst};
     }
     if(payload.action==='me'&&location.hash==='#cached'){
      if(!payload.localFirst)return {ok:false,error:'NETWORK'};
      return {ok:true,cached:true,id:'restored',login:'qa_test',role:'user',linked:true,yandexLinked:true,badges:[],items:[],profile:{display_name:'QA',bio:'cached bio',rewards:{outfit:{}}},revision:7};
     }
     if(payload.action==='me'&&location.hash==='#update')return {ok:false,error:'UPDATE_REQUIRED',minimum:'3.6.1'};
     if(payload.action==='me'&&location.hash==='#outage'&&!window.retried){window.retried=true;await new Promise(r=>window.finishCheck=r);return {ok:false,error:'NETWORK'}}
     if(payload.action==='me')return {ok:false,error:'UNAUTHORIZED',registrationRequired:location.hash==='#upgrade'};
     if(payload.action==='profile'){
      if(window.updateOnWrite){
        sessionStorage.setItem('test-interrupted','true');
        return {ok:false,error:'UPDATE_REQUIRED',minimum:'3.8.4'};
      }
      window.savedProfile=payload.profile;
      return {ok:true,revision:payload.revision+1};
     }
     if(payload.action==='link')return {ok:true,id:'qa',linked:true,yandexLinked:true};
     if(payload.action==='ticket')return {ok:true,ticket:'mock'};
     if(payload.action==='retry'&&window.unblocked)return {ok:true,linked:false,id:'qa',login:'tester',role:'user',badges:[],items:[]};
     if(payload.action==='retry'||payload.action==='login')return {ok:false,error:'BANNED',reason:'QA',userId:'abc',banned_until:253402300799000};
     if(payload.action==='register'){
      if(!['privacy','terms','rules'].every(k=>payload.acceptance?.[k]===true))throw Error('Missing acceptance');
      if(!payload.passwordConfirm||payload.password!==payload.passwordConfirm)throw Error('Missing confirmation');
      return {ok:true,id:'qa',login:'tester',role:'user',linked:false,yandexLinked:false,badges:[],items:[]};
     }
     return {ok:true};
    }
    if(channel==='volna:device-login')return {ok:true,authed:true};
    if(channel==='volna:appeal')await record('appeal:'+payload.userId);
    if(channel==='volna:get-font'&&location.search==='?slow')return new Promise(resolve=>window.releaseFont=()=>resolve(null));
    if(channel==='volna:get-bootstrap'){await record('boot');return {settings,guest:true}}
    if(channel==='volna:get-settings')return location.hash==='#launch'?{...settings,winterMode:'on',winterIntro:true,uiTheme:location.search?'md3e':'liquid-glass',startupAnimation:true,startupSound:false}:settings;
    return {ok:true,value:[],tracks:[],items:[],playlists:[]};
   },convertFileSrc:s=>s},event:{listen:async(name,fn)=>{if(name==='volna:prepare-exit')window.prepareExit=fn;return ()=>{}}},webview:{getCurrentWebview:()=>({setZoom:async()=>{}})},window:{getCurrentWindow:()=>({})}};
  },{...require('../src/defaults.json'),startupAnimation:false,onboardingDone:true,winterMode:'off',winterSnow:false});
  await page.setViewportSize({width:800,height:560});
  await page.goto(url+'?theme=md3e#launch');
  await page.waitForSelector('html[data-ui-theme=md3e] body.season-intro #startup-splash:not(.splash-intro) .splash-present');
  assert.equal(await page.locator('.splash-meter svg').evaluate(el=>getComputedStyle(el).display),'block');
  await page.goto(url+'#launch');
  await page.waitForSelector('#startup-splash.splash-intro');
  await page.waitForSelector('.mw-signin[open]');
  assert.equal(await page.locator('#startup-splash').count(),0);
  assert(await page.locator('.auth-sky').isVisible());
  // Exercise the real WebView fetch wrapper without sending credentials to a server.
  assert.deepEqual(await page.evaluate(async()=>{
    const core=window.__TAURI__.core, invoke=core.invoke, original=window.fetch;
    const direct='https://test.invalid', proxy='https://proxy.invalid/rooms';
    const attempts=[];
    let selected;
    try{
      core.invoke=(command,args)=>{
        if(args.channel!=='volna:rooms-http')return invoke(command,args);
        if(args.payload.success)selected=args.payload.success;
        return selected===direct?[direct,proxy]:[proxy,direct];
      };
      window.fetch=async (url,options)=>{
        if(!url.includes('.invalid'))return original(url,options);
        attempts.push(url);
        if(url.startsWith(proxy))throw new TypeError('network');
        return Response.json({ok:true});
      };
      for(let i=0;i<2;i++)await window.mwAccount.profileFetch(direct+'/profiles/id?a=1');
      return attempts;
    }finally{core.invoke=invoke;window.fetch=original}
  }),['https://proxy.invalid/rooms/profiles/id?a=1','https://test.invalid/profiles/id?a=1','https://test.invalid/profiles/id?a=1']);
  assert.deepEqual(await page.locator('.auth-sky path').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).animationName)),['ribbon-front','ribbon-depth']);
  assert.equal(await page.locator('.mw-signin').evaluate(e=>getComputedStyle(e,'::backdrop').backgroundImage),'none');
  assert.equal(await page.evaluate(()=>document.documentElement.dataset.uiTheme),'liquid-glass');
  await page.getByText('Регистрация',{exact:true}).click();
  assert(await page.locator('.mw-signin nav').evaluate(nav=>{
    const button=nav.querySelector('[aria-pressed=true]');
    const radius=el=>parseFloat(getComputedStyle(el).borderTopLeftRadius);
    return radius(button)===button.offsetHeight/2 && radius(nav)===nav.offsetHeight/2 &&
      radius(nav)-radius(button)===parseFloat(getComputedStyle(nav).paddingTop);
  }));
  for(const width of [520,800,1366]){
    await page.setViewportSize({width,height:560});
    assert(await page.locator('.mw-signin').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.offsetHeight<=innerHeight));
  }
  await page.setViewportSize({width:1280,height:720});
  for(const [hash,title] of [['update','Обязательное обновление']]){
    await page.goto(url+'#'+hash);
    await page.reload();
    await page.getByText(title,{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.mw-gate[open]').count(),1);
    assert.equal(await page.locator('[name=login]').count(),0);
    assert(!calls.includes('boot'));
  }
  await page.goto(url+'#cached');
  await page.reload();
  await page.waitForFunction(()=>window.mwAccount?.isHydrated&&window.__volnaApp.state.booted);
  assert.equal(await page.evaluate(()=>window.mwAccount.user.cached),true);
  assert.equal(await page.locator('dialog.mw-access[open]').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('meoWWave:profile:restored')).bio),'cached bio');
  await page.goto(url+'?pending#pending-media');
  await page.waitForFunction(()=>window.mwAccount?.isHydrated&&window.__volnaApp.state.booted&&!!window.releaseMedia);
  assert.equal(await page.locator('dialog.mw-access[open]').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('meoWWave:profile:pending')).bio),'available');
  await page.evaluate(()=>window.releaseMedia());
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('meoWWave:profile:pending')).avatar?.startsWith('data:image/'));
  await page.goto(url+'?slow#resume');
  await page.waitForFunction(()=>!!window.releaseFont);
  await page.waitForTimeout(300);
  assert(await page.locator('#startup-splash').isVisible());
  await page.evaluate(()=>window.releaseFont());
  await page.waitForSelector('#startup-splash',{state:'detached'});
  await page.goto(url+'#resume');
  await page.waitForFunction(()=>window.mwAccount?.isHydrated);
  await page.evaluate(()=>{
    const rewards=JSON.parse(localStorage.getItem('meoWWave:rewards'));
    rewards.done.feed1=12345;
    localStorage.setItem('meoWWave:rewards',JSON.stringify(rewards));
  });
  await page.reload();
  await page.waitForFunction(()=>window.mwAccount?.isHydrated);
  const restored=await page.evaluate(()=>JSON.parse(localStorage.getItem('meoWWave:profile:restored')));
  assert.equal(restored.bio,'preserved');
  assert.equal(await page.evaluate(()=>meowStore.data.done.feed1),12345);
  assert.deepEqual(await page.evaluate(()=>mwAccount.privacy),{open:false,music:false,hours:true,visible:false});
  assert(restored.avatar.startsWith('data:image/')&&restored.banner===restored.avatar);
  await page.evaluate(()=>{
    const key='meoWWave:profile:restored';
    localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)),bio:'during update'}));
    window.updateOnWrite=true;
    window.mwAccount.changed();
  });
  await page.waitForEvent('load');
  await page.waitForFunction(()=>window.savedProfile?.bio==='during update');
  assert.equal(await page.evaluate(()=>window.savedProfile.avatar),restored.avatar);
  assert.equal(await page.evaluate(()=>window.savedProfile.banner),restored.banner);
  // Catalogue medals must be present in the opening task, without waiting for WebGL.
  assert.equal(await page.evaluate(()=>{
    mwAccount.user.role='creator';
    __volnaApp.state.hooks.openAccountModal();
    return document.querySelectorAll('.profile-dialog .profile-medals img[src]').length;
  }),5);
  await page.waitForSelector('.pv-pet canvas');
  for(const [width,height] of [[1920,1080],[1366,768],[800,560],[1280,720]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>{
      const avatar=document.querySelector('.pv-right .account-avatar').getBoundingClientRect();
      const last=document.querySelector('.pv-counts .pv-stat:last-child small').getBoundingClientRect();
      const stats=[...document.querySelectorAll('.pv-counts .pv-stat')].map(e=>e.getBoundingClientRect());
      const rows=['.pv-login','.pv-counts','.profile-bio','.profile-medals'].map(q=>document.querySelector('.pv '+q).getBoundingClientRect());
      const canvas=document.querySelector('.pv-pet canvas');
      const pet=canvas.getBoundingClientRect();
      const feet=pet.bottom-pet.height*parseFloat(canvas.style.getPropertyValue('--feet-offset'))/100;
      return Math.abs(feet-avatar.bottom)<1 && Math.abs(pet.width-avatar.width*.55)<1 &&
        pet.left<avatar.left && pet.right>avatar.left && stats.length===5&&stats.every(r=>Math.abs(r.width-stats[0].width)<1)&&
        rows.every((r,i)=>Math.abs(r.left-rows[0].left)<1&&(!i||Math.abs(r.top-rows[i-1].bottom-12)<1))&&
        Math.abs(avatar.bottom-last.bottom)<1 && (innerWidth<1900||avatar.width>180);
    });
  }
  const pet=await page.locator('.pv-pet canvas').elementHandle();
  await page.evaluate(()=>document.querySelector('[data-view=home]').click());
  await page.waitForSelector('.pv-pet',{state:'detached'});
  assert(await page.evaluate(first=>{
    __volnaApp.state.hooks.openAccountModal();
    return document.querySelector('.pv-pet canvas')===first;
  },pet));
  await page.evaluate(()=>{
    mwAccount.user.role='user';
    document.querySelector('[data-view=home]').click();
  });
  await page.evaluate(()=>window.mwNotify('🏆','Тест награды','QA','goals'));
  await page.locator('#mw-bell').click();
  await page.getByText('Тест награды',{exact:true}).waitFor();
  assert(await page.locator('.mw-alert-list').evaluate(panel=>{
    const root=document.documentElement,old=root.dataset.uiTheme;
    root.dataset.uiTheme='liquid-glass';
    const style=getComputedStyle(panel);
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.fillStyle='transparent';ctx.fillStyle=style.backgroundColor;
    ctx.fillRect(0,0,1,1);
    const ok=ctx.getImageData(0,0,1,1).data[3]===255 &&
      (style.boxShadow==='none'||style.boxShadow.includes('inset'));
    root.dataset.uiTheme=old;
    return ok;
  }));
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{localStorage.clear();sessionStorage.clear()});
  calls.length=0;
  await page.goto(url+'#upgrade');
  for(let attempt=0;attempt<2;attempt++){
    await page.reload();
    const upgrade=page.locator('dialog.mw-signin[open]');
    await upgrade.locator('[name=passwordConfirm]').waitFor();
    assert.equal(await upgrade.locator('nav, [value=login]').count(),0);
    assert.equal(await upgrade.locator('[value=register]').count(),1);
    assert.match(await upgrade.locator('[role=status]').innerText(),/Настройки приложения сохранены/);
    await page.keyboard.press('Escape');
    assert(await upgrade.isVisible());
  }
  assert(!calls.includes('login')&&!calls.includes('boot'));
  calls.length=0;
  await page.goto(url+'#outage');
  await page.reload();
  await page.waitForFunction(()=>!!window.finishCheck);
  assert.equal(await page.locator('.app-shell').evaluate(e=>getComputedStyle(e).opacity),'0');
  assert(await page.locator('#startup-splash').isVisible());
  assert.equal(await page.locator('dialog[open]').count(),0);
  await page.evaluate(()=>window.finishCheck());
  const retry=page.getByText('Повторить проверку',{exact:true});
  await retry.waitFor();
  assert.equal(await page.locator('[name=password]').count(),0);
  assert.notEqual(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)');
  assert(!calls.includes('clear'));
  await retry.click();
  const dialog=page.locator('dialog.mw-access[open]'),submit=dialog.locator('[type=submit]');
  await dialog.locator('[name=login]').waitFor();
  await page.evaluate(()=>history.replaceState(null,'',location.pathname));
  await page.keyboard.press('Escape');
  await dialog.getByText('Регистрация',{exact:true}).click();
  assert(!calls.includes('boot'));
  await dialog.locator('[name=login]').fill('tester');
  const password=dialog.locator('[name=password]'),confirm=dialog.locator('[name=passwordConfirm]');
  for(const [width,height] of [[320,480],[800,540],[960,600],[1440,900]]){
   await page.setViewportSize({width,height});
   if(width>=640){
    assert(await dialog.evaluate(el=>{
      const rect=selector=>el.querySelector(selector).getBoundingClientRect();
      return [['[name=login]','.signup-art'],['[name=password]','[data-nickname]'],['[name=passwordConfirm]','[data-bio]']].every(([a,b])=>Math.abs(rect(a).top-rect(b).top)<1&&Math.abs(rect(a).width-rect(b).width)<1);
    }));
    const bounds=await dialog.evaluate(el=>[el.clientHeight,el.scrollHeight,getComputedStyle(el.querySelector('textarea')).resize]);
    assert(bounds[1]<=bounds[0]+1&&bounds[2]==='none',JSON.stringify({width,bounds}));
   }
   assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().bottom<=innerHeight));
  }
  const checks=dialog.locator('.mw-consents input');
  assert.equal(await checks.count(),3);
  for(let i=0;i<3;i++){
    assert(await submit.isDisabled());
    await dialog.locator('.mw-consents button').nth(i).click();
    await dialog.locator('.mw-document button').click();
    await checks.nth(i).check();
  }
  assert(await submit.isEnabled());
  await dialog.locator('[data-nickname]').fill('Тестовый ник');
  await dialog.locator('[data-bio]').fill('Слушаю музыку');
  const picture=await page.evaluate(()=>document.createElement('canvas').toDataURL().split(',')[1]);
  for(const key of ['avatar','banner']){
    const chooser=page.waitForEvent('filechooser');
    await dialog.locator('[data-pick='+key+']').click();
    await (await chooser).setFiles({name:'sample.png',mimeType:'image/png',buffer:Buffer.from(picture,'base64')});
    await page.locator('.profile-crop .commit').click();
  }
  await password.fill('Test8542');await confirm.fill('no');
  assert.equal(await dialog.locator('.mw-rules .met').count(),2);
  const height=await dialog.evaluate(e=>e.offsetHeight);
  await submit.click();
  assert.equal(await confirm.inputValue(),'');
  assert.equal(await password.inputValue(),'');
  assert(!calls.includes('register'));
  assert.equal(await dialog.evaluate(e=>e.offsetHeight),height);
  await page.evaluate(()=>document.addEventListener('animationstart',e=>{if(e.animationName==='auth-depart')window.departed=true}));
  await password.fill('Test8542');await confirm.fill('Test8542');
  await submit.click();
  await page.waitForSelector('.mw-link-required[open]');
  assert(await page.evaluate(()=>window.departed));
  await page.keyboard.press('Escape');
  assert(!await page.evaluate(()=>window.__volnaApp.state.booted));
  await page.click('.mw-link-required .primary');
  await page.waitForFunction(()=>window.__volnaApp.state.booted);
  assert(calls.includes('boot'));
  assert.equal(await page.locator('.auth-sky,#startup-splash').count(),0);
  assert(!await page.evaluate(()=>document.documentElement.classList.contains('auth-pending')));
  await page.waitForFunction(()=>window.savedProfile?.display_name==='Тестовый ник' && window.savedProfile.bio==='Слушаю музыку' && window.savedProfile.avatar?.startsWith('data:image') && window.savedProfile.banner?.startsWith('data:image'));
  assert.deepEqual(await page.evaluate(()=>savedProfile.theme.privacy),{open:true,music:true,hours:true,visible:true});
  await page.click('.nav-item[data-view=settings]');
  await page.click('.prefs-card[data-category=privacy]');
  assert.equal(await page.locator('.prefs-detail [data-privacy]:checked').count(),4);
  await page.click('.prefs-detail [data-privacy=music]');
  await page.waitForFunction(()=>window.savedProfile?.theme?.privacy?.music===false);
  await page.click('.nav-item[data-view=home]');
  for(const area of ['.volume-wrap','.fs-volume']){
   assert.deepEqual(await page.evaluate(selector=>{
    const slider=document.querySelector('#volume');
    slider.value=50;
    return [[-100,false],[100,true],[-100,true],[100,false]].map(([deltaY,shiftKey])=>{
      document.querySelector(selector).dispatchEvent(new WheelEvent('wheel',{deltaY,shiftKey,cancelable:true}));
      return Number(slider.value);
    });
   },area),[55,54,55,50]);
  }
  await page.mouse.move(2,2);
  for(const on of [true,false]){
    await page.click('#rail-game');
    await page.waitForFunction(value=>document.body.classList.contains('game-mode')===value &&
      document.querySelector('#rail-game').getAttribute('aria-pressed')===String(value),on);
    await page.locator('#rail-toggle').hover();
    const frames=await page.evaluate(async()=>{
      const buttons=['#rail-game','.side-card','#rail-toggle','#mw-bell'].map(q=>document.querySelector(q+' svg'));
      const labels=['#rail-game span','.rail-history','#rail-toggle span','#mw-bell span'].map(q=>document.querySelector(q));
      const samples=[];
      const sample=()=>{
        const styles=labels.map(el=>getComputedStyle(el));
        for(const style of styles){
          if(style.textOverflow!=='ellipsis'||style.transform!==styles[1].transform||
              Math.abs(Number(style.opacity)-Number(styles[1].opacity))>.01||style.visibility!==styles[1].visibility)
            throw Error('Sidebar label transitions out of sync');
        }
        samples.push(buttons.map(svg=>{
          const r=svg.getBoundingClientRect();
          return r.left+r.width/2;
        }));
      };
      sample();
      document.querySelector('#rail-toggle').click();
      const start=performance.now();
      do {
        await new Promise(requestAnimationFrame);
        sample();
      } while(performance.now()-start<420);
      return samples;
    });
    for(const frame of frames) for(const x of frame) assert(Math.abs(x-frames[0][1])<=1,JSON.stringify(frame));
  }
  const transparent='rgba(0, 0, 0, 0)';
  const controls=page.locator('.titlebar .window-controls .win-btn');
  assert.deepEqual(await controls.evaluateAll(list=>list.map(b=>getComputedStyle(b).backgroundColor)),Array(3).fill(transparent));
  await page.evaluate(()=>window.__volnaApp.state.hooks.openAccountModal());
  assert.equal(await page.innerText('.pv-stat:first-child small'),'Прослушано');
  assert.match(await page.innerText('[data-hours]'),/^(?:[\d\s]+ ч )?\d+ мин$/);
  const theme=await page.evaluate(()=>document.documentElement.dataset.uiTheme);
  for(const name of ['liquid-glass','md3e']){
    await page.evaluate(v=>document.documentElement.dataset.uiTheme=v,name);
    assert(await page.locator('#go-back,#go-forward').evaluateAll(nodes=>nodes.length===2 &&
      nodes.every(el=>getComputedStyle(el).backgroundColor===getComputedStyle(document.querySelector('.titlebar .profile-edit')).backgroundColor)));
    for(const wallpaper of [true,false]){
      await page.evaluate(on=>document.documentElement.toggleAttribute('data-wallpaper',on),wallpaper);
      for(const action of ['min','max','close']){
      const control=page.locator('.titlebar [data-win='+action+']');
      const colors=()=>control.evaluate(el=>{
        const style=getComputedStyle(el);
        return [style.backgroundColor,getComputedStyle(el.querySelector('svg')).color];
      });
      await page.mouse.move(2,2);
      const idle=await colors();
      assert(await control.evaluate(el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        const cx=x+width/2,cy=y+height/2;
        const banner=document.querySelector('.profile-dialog .profile-banner');
        const rect=banner.getBoundingClientRect();
        return rect.top<=cy && cy<rect.bottom && rect.left<=cx && cx<rect.right &&
          document.elementFromPoint(cx,cy)===el &&
          [banner,el.closest('.titlebar'),el].every(n=>getComputedStyle(n).webkitAppRegion!=='drag');
      }), 'Profile artwork must not own window button hit regions');
      await control.hover();
      await page.waitForFunction(key=>{
        const el=document.querySelector('.titlebar [data-win='+key+']');
        const style=getComputedStyle(el),signal=style.getPropertyValue('--signal').trim();
        const swatch=document.createElement('span');swatch.style.color=signal;
        return signal&&style.backgroundColor===swatch.style.color&&style.color!==style.backgroundColor&&style.opacity==='1';
      },action);
      const [signal]=await colors();
      assert.notEqual(idle[0],transparent);
      assert.equal(signal,{min:'rgb(255, 189, 46)',max:'rgb(40, 200, 64)',close:'rgb(255, 95, 87)'}[action]);
      assert(!idle.includes(signal));
      await page.mouse.move(2,2);
      assert.deepEqual(await colors(),idle);
      }
    }
  }
  await page.evaluate(v=>document.documentElement.dataset.uiTheme=v,theme);
  assert.equal(await page.innerText('.pv-stat:nth-child(2) small'),'Друзья');
  for(const [role,name,selector,count] of [['admin','Достижения','.pv-earned',127],['tester','Достижения','.pv-earned',127],['creator','Награды','.pv-awards',80]]){
    await page.evaluate(role=>{mwAccount.user.role=role;mwAccount.user.nameplate='Мой бейдж';__volnaApp.state.hooks.openAccountModal()},role);
    assert.equal(await page.innerText('.pv-pill'),'Мой бейдж');
    const sizes=await page.evaluate(()=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect();
      const pill=rect('.pv-pill'),nick=rect('.profile-name .account-name');
      const live=document.querySelector('.pv-live');
      live.refresh({title:'Длинное название трека '.repeat(5),artist:'Артист'},false);
      const width=live.getBoundingClientRect().width;
      live.refresh(__volnaApp.state.current,false);
      return {offset:Math.abs(pill.y+pill.height/2-nick.y-nick.height/2),height:pill.height,width};
    });
    assert(sizes.offset<=1&&sizes.height<=26&&sizes.width>0&&sizes.width<=280,JSON.stringify(sizes));
    await page.locator('.pv-stat').filter({hasText:name}).click();
    await page.waitForTimeout(450);
    assert(await page.locator('.pv-rewards-scroll').evaluate((e,[selector,count])=>{
      const list=e.querySelector(selector);
      e.scrollTop=e.scrollHeight;
      return list.children.length===count&&e.clientHeight>e.parentElement.clientHeight*.8&&list.lastElementChild.getBoundingClientRect().bottom<=e.getBoundingClientRect().bottom+1;
    },[selector,count]));
    await page.locator('.pv-drawer header button').first().click();
    await page.waitForTimeout(400);
  }
  await page.evaluate(()=>{mwAccount.user.role='user';mwAccount.user.nameplate='Модератор';__volnaApp.state.hooks.openAccountModal()});
  await page.click('.pv-name-edit');
  const appearance=page.locator('.pv-look');
  assert.equal(await appearance.locator('.primary').count(),0);
  assert(await appearance.evaluate(el=>Array.from(el.querySelectorAll('[name=plateColor]+div button')).every(o=>!o.value||meowStore.owns('gradient',o.value))));
  assert.equal(await appearance.locator('[name=appFont]').count(),0);
  assert.equal(await page.locator('.profile-identity>.account-login').count(),0);
  assert.equal(await page.getAttribute('#desk-queue','aria-expanded'),'false');
  const nick=page.locator('.profile-name .account-name');
  const before=await nick.getAttribute('data-fx');
  await appearance.locator('[name=effect]').click();
  const hover=appearance.locator('[name=effect]+div [value=shine]');
  await hover.hover();
  assert.equal(await nick.getAttribute('data-fx'),'shine');
  assert.equal(await page.evaluate(()=>meowStore.data.effect),before);
  await appearance.locator('header').hover();
  assert.equal(await nick.getAttribute('data-fx'),before);
  await hover.click();
  assert.equal(await page.evaluate(()=>meowStore.data.effect),'shine');
  for(const [key,value] of Object.entries({plateColor:'ruby','plate-icon':'ruby','plate-background':'ruby','plate-font':'lobster','plate-effect':'pulse'})){
    await appearance.locator('[name='+key+']').click();
    const item=appearance.locator('[name='+key+']+div [value='+value+']');
    await item.hover();
    if(key==='plate-effect')assert.equal(await page.locator('.pv-left .pv-plate-text').getAttribute('data-fx'),'pulse');
    await item.click();
  }

  assert.equal(await page.evaluate(()=>meowStore.data.plateStyle.background),'ruby');
  for(const theme of ['liquid-glass','md3e']){
    const fill=await page.locator('.pv-pill').evaluate((el,theme)=>{
      const root=document.documentElement,old=root.dataset.uiTheme;
      root.dataset.uiTheme=theme;
      const result=getComputedStyle(el).backgroundImage;
      root.dataset.uiTheme=old;
      return result;
    },theme);
    assert(fill.includes('linear-gradient'),theme+' '+fill);
  }
  if(process.env.MW_PREVIEW)await appearance.screenshot({path:'meowwave-build/look385.png'});
  assert(await appearance.evaluate(panel=>{
    const rects=[...panel.querySelectorAll('.look-trigger')].map(e=>e.getBoundingClientRect());
    return rects.every(r=>Math.abs(r.left-rects[0].left)<1&&Math.abs(r.right-rects[0].right)<1);
  }));
  assert.equal(await page.evaluate(()=>meowStore.data.plateStyle.effect),'pulse');
  await appearance.locator('header button').click();
  await page.waitForTimeout(400);
  await page.click('.profile-edit');
  const editor=page.locator('.profile-editor');
  assert.equal(await editor.getByText('Текст бейджа').count(),0);
  assert.equal(await editor.locator('[name=petName]').count(),0);
  assert.equal(await editor.locator('.pv-poster,.pv-pins').count(),0);
  assert.equal(await editor.locator('.pv-colors,.edit-style,[data-reset],.profile-wizard,.profile-friends').count(),0);
  assert.equal(await editor.locator('[data-remote],.pv-preview').count(),0);
  assert.deepEqual(await editor.locator('.edit-identity [name]').evaluateAll(nodes=>nodes.map(el=>el.name)),['nickname','handle','thought','bio']);
  await editor.locator('.edit-background input').setInputFiles({name:'bg.png',mimeType:'image/png',buffer:Buffer.from(picture,'base64')});
  await editor.locator('[data-remove-background]').waitFor();
  await page.evaluate(()=>{
    const state=__volnaApp.state;
    window.previousLikes=state.likes;
    state.likes=Array.from({length:101},(_,i)=>({id:String(30000+i),title:'QAtrack'+i}));
  });
  await editor.locator('.pv-create').click();
  await page.fill('.pv-pop input.text-input','Большая подборка');
  assert.equal(await page.locator('.pv-pop select').evaluate(sel=>{
    const choose=i=>{
      sel.value=[...sel.options].find(o=>o.text==='QAtrack'+i).value;
      sel.dispatchEvent(new Event('change'));
    };
    for(let i=0;i<101;i++)choose(i);
    return document.querySelectorAll('.pv-song').length;
  }),100);
  await page.click('.pv-pop button[type=submit]');
  await editor.getByLabel('Мысль').fill('Новая музыка');
  await editor.locator('[name=bannerBlur]').fill('14');
  await editor.locator('[name=bannerDim]').fill('30');
  await page.waitForFunction(()=>{
   const art=document.querySelector('.edit-banner');
   return getComputedStyle(art,'::after').filter==='blur(14px)'&&getComputedStyle(art).filter==='brightness(0.7)';
  });
  assert(await editor.evaluate(e=>getComputedStyle(e.querySelector('.edit-banner'),'::after').filter==='blur(14px)'&&getComputedStyle(e.querySelector('.edit-avatar')).filter==='none'));
  await editor.locator('.commit').click();
  await page.waitForFunction(()=>window.savedProfile?.bannerBlur===14&&window.savedProfile.bannerDim===30);
  assert.equal(await page.evaluate(()=>meowStore.data.plateColor),'ruby');
  assert.equal(await page.evaluate(()=>meowStore.data.plateStyle.background),'ruby');
  assert.equal(await page.evaluate(()=>meowStore.data.plateStyle.effect),'pulse');
  await page.click('.pv-highlight');
  await page.waitForSelector('.pv-listen .pv-selection button');
  assert.equal(await page.locator('.pv-listen .pv-selection button').count(),100);
  assert.equal(await page.evaluate(()=>ProfileView.publicData(true).highlights[0].track_ids.length),100);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{__volnaApp.state.likes=window.previousLikes});
  await page.click('.pv-pet button');
  await page.fill('.rw-pet-name input','Мур');
  await page.click('.rw-pet-name button');
  await page.waitForFunction(()=>window.savedProfile?.petName==='Мур');
  await page.click('#go-back');
  assert.equal(await page.innerText('.pv-pet h2'),'Мур');
  assert.equal(await page.evaluate(()=>window.savedProfile.petName),'Мур');
  assert.equal(await page.innerText('.pv-note'),'Новая музыка');
  assert(await page.locator('.profile-dialog .profile-banner').evaluate(e=>getComputedStyle(e,'::after').filter==='blur(14px)'&&getComputedStyle(e).filter==='brightness(0.7)'));
  await page.click('.profile-edit');
  const clearMedia=async()=>{
    for(const key of ['avatar','banner','background'])await editor.locator('[data-remove-'+key+']').click();
    assert.equal(await editor.locator('.edit-uploads [aria-label]:visible').count(),0);
  };
  await clearMedia();
  await editor.locator('[data-cancel]').click();
  await page.click('.profile-edit');
  await clearMedia();
  await editor.locator('.commit').click();
  await page.waitForFunction(()=>window.savedProfile?.theme?.hideBanner&&window.savedProfile?.theme?.hideAvatar);
  assert(await page.evaluate(()=>!window.look.background_path&&!window.look.avatar_path&&!window.look.banner_path));
  assert.equal(await page.locator('.account-avatar img,#side-avatar img').count(),0);
  assert(!calls.includes('listening'));
  await page.evaluate(()=>window.prepareExit());
  assert(!calls.includes('listening'));
  await page.evaluate(async()=>{
    localStorage.setItem('volna:stats',JSON.stringify({'2026-01-02':{seconds:125.5,songs:{track:'local only'}}}));
    await window.prepareExit();
  });
  assert.deepEqual(await page.evaluate(()=>window.timePayload),{owner:'qa',action:'listening',listeningMs:125500});
  await page.evaluate(()=>{
   localStorage.setItem('meoWWave:photo:42','dummy');
   window.mwAccount.logout();
  });
  await dialog.locator('[name=login]').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('meoWWave:photo:42')),null);
  await dialog.locator('[name=login]').fill('tester');
  await password.fill('Test8542');await submit.click();
  await dialog.getByText('Навсегда').waitFor();
  assert.equal(await dialog.getByText(/Скопировать/).count(),0);
  await dialog.getByText('Повторить попытку').click();
  await dialog.getByText('Блокировка ещё действует').waitFor();
  await dialog.getByText('Подать апелляцию в Telegram').click();
  await dialog.getByText('Выйти из аккаунта').click();
  await dialog.locator('[name=login]').waitFor();
  assert(calls.includes('logout:125500'));
  assert(calls.includes('appeal:abc')&&calls.includes('clear')&&calls.includes('logout'));
  await dialog.getByText('Регистрация',{exact:true}).click();
  assert(await submit.isDisabled());
  for(const check of await checks.all())await check.check();
  await dialog.locator('[name=login]').fill('tester');
  await password.fill('Test8542');await confirm.fill('Test8542');
  await submit.click();
  await dialog.getByText('Введите публичный ник').waitFor();
  await dialog.locator('[data-nickname]').fill('Публичный ник');
  await password.fill('Test8542');await confirm.fill('Test8542');
  await submit.click();
  await page.waitForSelector('.mw-link-required[open]');
  await page.keyboard.press('Escape');
  assert(!await page.evaluate(()=>window.__volnaApp.state.booted));
  await page.click('.mw-link-required .primary');
  await page.waitForFunction(()=>window.__volnaApp.state.booted);
  await page.evaluate(()=>{
   window.WebSocket=class {
    constructor(){window.mockSocket=this}
    close(){this.closed=true}
   };
   window.mwAccount.socket('wss://local.invalid');
  });
  await page.waitForFunction(()=>window.mockSocket?.onmessage!==undefined);
  await page.evaluate(()=>window.mockSocket.onmessage({data:JSON.stringify({type:'account-block',banned_until:Date.now()+3600000,reason:'Room ban',bannedBy:'Векса',userId:'abc'})}));
  await dialog.getByText('Room ban',{exact:true}).waitFor();
  await page.evaluate(()=>sessionStorage.clear());
  await page.reload();
  await dialog.getByText('Room ban',{exact:true}).waitFor();
  assert.equal(await dialog.locator('[data-ban-actor]').innerText(),'Администратор: Векса');
  assert.equal(await page.locator('[name=login]').count(),0);
  for(const width of [320,960]){
    await page.setViewportSize({width,height:600});
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight));
  }
  await page.evaluate(()=>window.unblocked=true);
  await dialog.getByText('Повторить попытку').click();
  await dialog.getByText('Привязать Яндекс',{exact:true}).click();
  await page.waitForFunction(()=>window.__volnaApp.state.booted&&window.mwAccount.user.linked&&!document.querySelector('.mw-link-required'));
  assert.equal(await page.evaluate(()=>new Set(Array.from({length:10},(_,i)=>document.documentElement.style.getPropertyValue('--artist-'+i)).filter(Boolean)).size),10);
  assert.equal(await page.evaluate(()=>localStorage.getItem('mw:restriction')),null);
  assert.deepEqual(errors,[]);
  console.log('Auth gate, confirm, banner preview and save, cleanup, ban, appeal and exit OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

