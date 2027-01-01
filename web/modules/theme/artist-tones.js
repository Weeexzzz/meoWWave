'use strict';
// Цвета имён исполнителей. У каждой темы до десяти оттенков, у одного исполнителя цвет в пределах темы всегда один.
window.meowModules.artistTones = (() => {
  const COUNT = 10;
  const parse = rgb => rgb.split(',').map(Number);
  const hex = rgb => '#' + rgb.map(v => Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');

  function hsl(rgb) {
    const [r,g,b] = rgb.map(v => v/255), max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min, l = (max+min)/2;
    const h = !d ? 0 : max===r ? ((g-b)/d+6)%6 : max===g ? (b-r)/d+2 : (r-g)/d+4;
    return [h*60, d ? d/(1-Math.abs(2*l-1)) : 0, l];
  }
  function fromHsl(h,s,l) {
    const a = s*Math.min(l,1-l), f = n => { const k = (n+h/30)%12; return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))); };
    return [f(0),f(8),f(4)];
  }
  // Соседние оттенки акцента. Для нейтральной темы меняется только светлота.
  function derive(accent,light){
    const [h,s,l]=hsl(accent);
    const saturation=Math.min(.86,s);
    const level=light?Math.min(.37,Math.max(.26,l)):Math.max(.68,Math.min(.8,l));
    return [0,6,-6,12,-12,18,-18,9,-9,3].map((turn,i)=>{
      const offset=(i%2?1:-1)*Math.ceil(i/2)*.018;
      return hex(fromHsl((h+turn+360)%360,saturation*(1-(i%3)*.09),level+offset));
    });
  }
  // Подтягивает цвет к белому или чёрному, пока имя не читается на всех фонах темы.
  function readable(mw,color,grounds,ratio=4.5) {
    const base = parse(mw.colorToRgb(color));
    const worst = rgb => Math.min(...grounds.map(bg => mw.contrastRatio(rgb.join(','),bg)));
    let best = base;
    for (const target of [255,0]) for (let step=0; step<=20; step++) {
      const rgb = base.map(v => v+(target-v)*step/20);
      if (worst(rgb)>=ratio) return hex(rgb);
      if (worst(rgb)>worst(best)) best = rgb;
    }
    return hex(best);
  }
  function apply(mw,{accentRgb,grounds,light,playerRgb}){
    const accent=parse(accentRgb),root=document.documentElement.style;
    const publish=(prefix,base,backgrounds,ratio)=>base.map((value,i)=>{
      const color=readable(mw,value,backgrounds,ratio);
      root.setProperty(prefix+i,color);
      return color;
    });
    const base=derive(accent,light);
    const list=publish('--artist-',base,grounds,4.5);
    publish('--artist-player-',derive(accent,mw.relativeLuminance(playerRgb)>.32),[playerRgb],4.5);
    publish('--artist-dark-',derive(accent,false),['8, 7, 12'],7);
    return list;
  }

  function tone(name) {
    let hash = 2166136261;
    for (const char of String(name||'').trim().toLocaleLowerCase('ru')) hash = Math.imul(hash^char.codePointAt(0),16777619)>>>0;
    return ((hash^(hash>>>15))>>>0)%COUNT;
  }
  const attr = name => ' data-artist-tone="'+tone(name)+'"';
  const escape = text => String(text??'').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // names нужен для имён с запятой внутри: «Tyler, The Creator» это один исполнитель.
  function split(text,names) {
    const list = (Array.isArray(names)?names:[]).map(n => typeof n==='string'?n:n?.name).filter(Boolean);
    if (list.length && list.join(', ')===text) return list;
    return String(text??'').split(', ').filter(Boolean);
  }
  const html = (text,names) => split(text,names).map(n => '<span'+attr(n)+'>'+escape(n)+'</span>').join('<span class="artist-sep">, </span>');
  // Не трогает узел, если имя то же: вызывается на каждом обновлении плеера.
  function paint(node,text,names) {
    if (!node) return;
    const next = html(text,names);
    if (node.innerHTML!==next) node.innerHTML = next;
  }
  return { COUNT, apply, tone, attr, html, paint, split };
})();
