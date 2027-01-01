"use strict";
(() => {
  const { core: $, event: lt } = window.__TAURI__, e = (t) => document.getElementById(t), w = window.meowModules, x = w.createUiIcons({ ICON_PATHS: w.iconPaths, $$: window.meowUtils.$$ });
  x.hydrateIcons();
  const h = w.muteButton(document.querySelector("#volume-row svg"));
  h.id = "volume-toggle";
  const d = { toggle: e("play-button"), prev: e("prev-button"), next: e("next-button"), shuffle: e("shuffle-button"), repeat: e("repeat-button"), like: document.querySelector(".action-like"), dislike: e("dislike-button"), mute: h };
  for (const [t, n] of Object.entries(d)) n.dataset.command = t;
  e("controls").append(d.shuffle, d.dislike, d.prev, d.toggle, d.next, d.like, d.repeat);
  const I = { settings: {}, hooks: { frameInterval: () => 0 } }, ct = w.createSnowfall(I, true), c = (t, n) => $.invoke("mini_command", { command: { name: t, value: n } }).catch(console.error);
  let U = "", C = 0, V;
  const m = e("places"), b = e("pin");
  for (const [t, n, i] of [["top-left", "↖", "Слева сверху"], ["top", "↑", "Сверху"], ["top-right", "↗", "Справа сверху"], ["left", "←", "Слева"], ["pin", "", "Закрепить"], ["right", "→", "Справа"], ["bottom-left", "↙", "Слева снизу"], ["bottom", "↓", "Снизу"], ["bottom-right", "↘", "Справа снизу"]]) {
    if (t === "pin") {
      e("directions").append(document.createElement("span")), b.onclick = () => c("pin");
      continue;
    }
    const a = document.createElement("button");
    a.type = "button", a.title = i, a.setAttribute("aria-label", i), a.textContent = n, a.dataset.place = t, a.onclick = () => {
      k(false, false);
      c("place", t);
    }, e("directions").append(a);
  }
  for (const [t, n, i] of [["gameMode", "FPS Boost", "Общий режим для двух окон. Упрощает визуализатор и отключает снег."], ["lyrics", "Текст песни", "Текущая строка под исполнителем"], ["miniAuto", "При сворачивании", "Открывать вместе со сворачиванием основного окна"], ["miniNoActivate", "Без перехвата фокуса", "Оставлять активной игру или другое окно"]]) {
    const a = document.createElement("label");
    a.innerHTML = "<span>" + n + "<small>" + i + '</small></span><input type="checkbox" class="switch">';
    const l = a.querySelector("input");
    l.dataset.option = t, l.checked = t !== "gameMode", l.onchange = () => c("option", { key: t, on: l.checked }), e("features").append(a);
  }
  function k(t, notify = true) {
    if (r.wide && notify) c("panel", t);
    if (t && j) { cancelAnimationFrame(j); j = 0; }
    m.hidden = !t;
    e("mini").classList.toggle("wide", !!r.wide && !t);
    if (!t) B();
    for (const n of e("player").children) n !== m && (n.inert = t);
    if (t) {
      m.scrollTop = 0;
      for (const n of m.querySelectorAll("[data-place]")) n.setAttribute("aria-pressed", String(n.dataset.place === U));
      e("back").focus({ preventScroll: true });
    } else e("place").focus({ preventScroll: true });
  }
  e("back").innerHTML = x.icon("close"), e("back").onclick = () => k(false), e("opacity").oninput = (t) => {
    const n = Number(t.target.value);
    N(t.target, n), e("percent").value = n + "%", e("mini").style.opacity = n / 100, c("opacity", n);
  };
  const Y = Array.from({ length: 48 }, () => e("bars").appendChild(document.createElement("i"))), g = new Float32Array(96), z = new Float32Array(Y.length).fill(-1), S = e("inward"), v = { state: { settings: {} }, ringCanvas: S, ringContext: S.getContext("2d"), ranges: [0, 19, 36, 55, 76, 96], ringCenters: [9, 27, 45, 65, 86], average: new Float32Array(5), pulse: new Float32Array(5), smoothBins: new Float32Array(96), ringEnergy: new Float32Array(320), ringX: new Float32Array(320), ringY: new Float32Array(320), lastBeat: 0, ringDrift: 0, ringColors: [] };
  v.ringGradient = w.createVisualizer3dSpectrum(v).ringGradient;
  const { drawRing: dt } = w.createVisualizer3dContour(v), D = m.querySelectorAll("[data-format]");
  for (const t of D) t.onclick = () => {
    const changed = (t.dataset.format === "wide") !== !!r.wide;
    k(false, !changed);
    if (changed) c("format", t.dataset.format);
  };
  v.outlineCache = new Map();
  const G = m.querySelectorAll("[data-mode]");
  for (const t of G) t.onclick = () => c("visualizer", t.dataset.mode);
  function Z(t = r.options?.gameMode, state = r) {
    if (state.wide) {
      v.state.settings.coverShape = state.cap?.shape || "rounded";
      v.inwardOutline = null;
      const pixels = Math.ceil(64 * Math.min(devicePixelRatio, t ? 1 : 3));
      if (S.width !== pixels) S.width = S.height = pixels;
      return;
    }
    const n = innerWidth, i = innerHeight, a = Math.round(t ? Math.min(n, 384) : Math.min(n * devicePixelRatio, 900));
    S.width !== a && (S.width = S.height = a);
    const l = q.getTotalLength(), o = Array.from({ length: 320 }, (y, p) => {
      const M = q.getPointAtLength(l * p / 320), rt = M.x * 200 / n - 100, st = M.y * 200 / i - 100;
      return { x: rt, y: st, radius: Math.hypot(rt, st), arc: p * Math.PI / 160, room: 20 };
    }), s = new Path2D();
    s.addPath(new Path2D(q.getAttribute("d")), new DOMMatrix([200 / n, 0, 0, 200 / i, -100, -100])), v.inwardOutline = { points: o, inner: s };
  }
  const K = 1e3 / 30;
  let E = 0, j = 0, Q = 0, P = 0;
  const T = new Float32Array(96);
  function tt(t) {
    if (j = 0, document.hidden || !m.hidden || !r.playing || r.visualizer === "off") return;
    const n = Math.max(1, Math.min(90, t - Q));
    if (t + 0.5 >= E) {
      E = (t - E < K ? E : t) + K, Q = t;
      const i = 1 - Math.exp(-n / 28), a = 1 - Math.exp(-n / 88), l = t - P > 260;
      for (let o = 0; o < g.length; o++) {
        const s = l ? 0 : T[o];
        g[o] += (s - g[o]) * (s > g[o] ? i : a);
      }
      r.visualizer === "inward" || r.visualizer === "ring" ? dt(g) : Y.forEach((o, s) => {
        const y = r.options?.gameMode;
        if (y && s % 2) return;
        const p = 2 * s, M = Math.round(Math.max(g[p], g[p + 1], y ? g[p + 2] : 0, y ? g[p + 3] : 0) * 100);
        z[s] !== M && (z[s] = M, o.style.transform = "scaleY(" + M / 100 + ")");
      });
    }
    t - P < 800 && (j = requestAnimationFrame(tt));
  }
  function mt(t) {
    if (!m.hidden || document.hidden || !r.playing || r.visualizer === "off") return;
    const n = r.visualizer !== "bottom" ? 0.69 : 0.82;
    for (let i = 0; i < T.length; i++) {
      const a = r.volume ? (t[i] || 0) / 255 : 0;
      T[i] = a < 0.012 ? 0 : Math.pow(a, n);
    }
    P = performance.now(), j || tt(P);
  }
  function pt(t) {
    const n = t.visualizer || "bottom";
    const mode = e("contour-mode");
    mode.dataset.mode = t.wide ? "ring" : "inward";
    mode.textContent = t.wide ? "Вокруг" : "Внутрь";
    e("visual-mode").querySelector("small").textContent = t.wide
      ? "Полосы снизу или пульсация вокруг обложки."
      : "Полосы снизу или пульсация от краёв к центру.";
    e("mini").dataset.visual = n;
    for (const i of G) i.setAttribute("aria-pressed", String(i.dataset.mode === n));
    g.fill(0), z.fill(-1), v.state.settings.animations = !t.calm && !t.options?.gameMode, T.fill(0), v.ringColors = t.lights || [[60, 60, 60], [88, 88, 88], [127, 127, 127]], v.ringColors.forEach((i, a) => e("mini").style.setProperty("--polar-" + a, "rgb(" + i.join(",") + ")")), v.ringPaint = null, (n === "inward" || n === "ring") && Z(!!t.options?.gameMode, t);
  }
  let r = {}, A = false;
  const u = document.documentElement, et = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
  function N(t, n) {
    t.value = n;
    const i = (t.value - t.min) / (t.max - t.min) * 100 + "%";
    t.style.setProperty("--at", i), t.style.setProperty("--range-fill", i);
  }
  function nt(t) {
    h.innerHTML = x.volumeIcon(t), h.setAttribute("aria-pressed", String(!t)), h.title = t ? "Громкость " + t + "%" : "Включить звук", N(e("volume"), t), e("level").value = Math.round(t) + "%";
  }
  e("mini-art").onerror = () => {
    e("mini-art").removeAttribute("src");
  };
  const f = e("mini-seek"), R = document.createElement("span");
  R.id = "cap-time", e("info").append(R);
  const ot = ["square", "rounded", "squircle", "circle", "cookie", "clover", "flower", "wave", "heart", "pentagon", "hex", "diamond", "arch"], gt = ["cover", "title", "artist", "progress", "volume", "like", "dislike", "shuffle", "repeat"];
  function ft(t) {
    const n = e("mini");
    for (const i of ot) document.body.classList.toggle("cover-" + i, !!t && (ot.includes(t.shape) ? t.shape : "rounded") === i);
    for (const i of gt) n.classList.toggle("h-" + i, !!t?.hide?.includes(i));
    n.style.setProperty("--cap-scale", t?.scale || 1), n.style.setProperty("--cap-weight", t?.weight || 600), n.style.setProperty("--cap-font", t?.font || "inherit");
  }
  const q = document.createElementNS("http://www.w3.org/2000/svg", "path");
  function B() {
    const t = innerWidth, n = innerHeight;
    e("mini").classList.toggle("tall", n > t);
    const i = Math.min(t / 2, n / 2, parseFloat(getComputedStyle(e("mini")).borderTopLeftRadius) || 0);
    function a(l) {
      const o = Math.max(0, i - l), s = t - l, y = n - l, p = "A " + o + " " + o + " 0 0 1 ";
      return ["M", t / 2, l, "H", s - o, p, s, l + o, "V", y - o, p, s - o, y, "H", l + o, p, l, y - o, "V", l + o, p, l + o, l, "Z"].join(" ");
    }
    // Reserve room for the glow inside the rounded window clip.
    const inset = Math.min(7, Math.max(4, Math.min(t,n) * .026));
    q.setAttribute("d", a(inset));
    if (r.visualizer === "inward" || r.visualizer === "ring") Z();
  }
  B(), new ResizeObserver(B).observe(e("mini"));
  function F(t, n = r) {
    t = Math.min(1, Math.max(0, t || 0)), N(f, Math.round(t * 1e3)), f.setAttribute("aria-valuetext", et(t * n.duration || 0) + " / " + et(n.duration || 0)), e("timing").textContent = f.getAttribute("aria-valuetext"), R.textContent = n.duration ? e("timing").textContent : "";
  }
  f.oninput = () => {
    A = true, F(f.valueAsNumber / 1e3);
  }, f.onchange = () => {
    A && c("seek", f.valueAsNumber), A = false;
  }, f.onpointercancel = () => {
    A = false, F(r.position / r.duration);
  }, f.onkeydown = (t) => {
    if (!r.duration) return;
    const n = { Home: 0, End: r.duration, ArrowLeft: r.position - 5, ArrowDown: r.position - 5, ArrowUp: r.position + 5, ArrowRight: r.position + 5 }[t.key];
    if (!Number.isFinite(n)) return;
    t.preventDefault();
    const i = Math.max(0, Math.min(1, n / r.duration));
    F(i), c("seek", Math.round(i * 1e3));
  }, document.addEventListener("visibilitychange", () => {
    document.hidden || c("ready");
  });
  function ht(t) {
    if (t.spectrum) {
      mt(t.spectrum);
      return;
    }
    if (t.wide !== r.wide && !m.hidden) k(false, false);
    e("mini").classList.toggle("wide", !!t.wide && m.hidden);
    ft(t.wide ? t.cap : null);
    for (const o of D) o.setAttribute("aria-pressed", String(o.dataset.format === (t.wide ? "wide" : "square")));
    if (t.options) for (const o of m.querySelectorAll("[data-option]")) {
      const s = o.dataset.option;
      o.checked = t.options[s], e("mini").classList.toggle("no-" + s, !o.checked);
    }
    const n = !!t.options?.gameMode, i = n !== !!r.options?.gameMode;
    document.body.classList.toggle("game-mode", n), t.edgeColor !== r.edgeColor && e("mini").style.setProperty("--mini-edge", t.edgeColor || "var(--desk-accent,var(--accent))"), t.lyric !== r.lyric && (e("lyric").textContent = t.lyric || "");
    const a = (...o) => o.some((s) => t[s] !== r[s]);
    if (JSON.stringify(t.tokens) !== JSON.stringify(r.tokens)) {
      for (const o of Object.keys(r.tokens || {})) Object.hasOwn(t.tokens || {}, o) || u.style.removeProperty(o);
      for (const [o, s] of Object.entries(t.tokens || {})) u.style.setProperty(o, s);
    }
    if (a("theme", "skin", "artwork", "uiTheme", "tone") && (u.dataset.theme = t.theme || "dark", u.dataset.skin = t.skin || "", u.dataset.surfaceTone = t.tone || "dark", u.dataset.uiTheme = t.uiTheme || "liquid-glass", u.toggleAttribute("data-artwork-theme", !!t.artwork)), e("mini").classList.toggle("is-live", !!t.playing), document.body.classList.toggle("no-animations", !!t.calm), JSON.stringify(t.disabled) !== JSON.stringify(r.disabled)) for (const [o, s] of Object.entries(d)) s.disabled = !!t.disabled?.includes(o);
    if (a("tone", "uiTheme", "accent", "bg", "ink", "font")) {
      for (const [o, s] of [["accent", t.accent], ["bg", t.bg], ["fg", t.ink]]) CSS.supports("color", s || "") ? u.style.setProperty("--" + o, s) : u.style.removeProperty("--" + o);
      /^[a-z0-9]+$/.test(t.font || "") ? u.style.setProperty("--font", '"mw-' + t.font + '"') : u.style.removeProperty("--font");
    }
    if(a("title")||a("explicit")){
      const title=e("title");
      title.textContent=title.title=t.title||"";
      if(t.explicit){
        const mark=document.createElement('span');
        mark.className='explicit-mark';
        mark.setAttribute('role','img');
        mark.title='Ненормативная лексика';
        mark.setAttribute('aria-label',mark.title);
        title.append(mark);
      }
    }
    if(a("artist","trackId")){
      const artist=e("artist");
      artist.title=t.artist||"";
      if(t.trackId)window.meowModules.artistTones.paint(artist,artist.title);
      else artist.textContent=artist.title;
    }
    a("uiTheme", "skin", "theme") && B();
    for (const [o, s] of Object.entries({ like: t.liked, dislike: t.disliked, shuffle: t.shuffle, repeat: !!t.repeat && t.repeat !== "off" })) d[o].classList.toggle("is-active", !!s), d[o].setAttribute("aria-pressed", String(!!s));
    a("liked") && (d.like.innerHTML = x.icon(t.liked ? "heartFill" : "heart")), e("repeat-badge").textContent = t.repeat === "one" ? "1" : "", d.repeat.classList.toggle("is-one", t.repeat === "one"), a("pinned") && (u.toggleAttribute("data-pinned", t.pinned), b.textContent = t.pinned ? "Открепить" : "Закрепить", b.setAttribute("aria-label", b.textContent), b.title = b.textContent, b.setAttribute("aria-pressed", String(t.pinned))), a("opacity") && !e("opacity").matches(":active") && (e("mini").style.opacity = (t.opacity ?? 100) / 100, N(e("opacity"), t.opacity ?? 100), e("percent").value = (t.opacity ?? 100) + "%");
    const l = e("mini-art");
    a("cover") && (t.cover ? l.src = t.cover : l.removeAttribute("src")), a("playing", "cover") && (l.toggleAttribute("data-playing", !!(t.playing && t.cover)), document.body.classList.toggle("is-playing", !!t.playing), document.body.classList.toggle("is-paused", !t.playing), d.toggle.title = t.playing ? "Пауза" : "Играть", d.toggle.setAttribute("aria-label", d.toggle.title)), (Date.now() > C && Number(e("volume").value) !== t.volume || !e("level").value) && nt(t.volume), a("trackId") && (A = false), !A && a("duration", "position", "playing", "rate", "trackId", "calm") && (f.disabled = !t.duration, F(t.position / t.duration, t)), (i || a("snow", "winterSnowSpeed", "trackId", "calm")) && (I.current = t.trackId ? { id: t.trackId } : null, I.settings = { winterCover: false, winterFloor: false, winterSnowSpeed: t.winterSnowSpeed, animations: !t.calm }, document.body.classList.toggle("winter-flakes", !!t.snow && !n), ct()), (i || !r.uiTheme || JSON.stringify(r.lights) !== JSON.stringify(t.lights) || t.cap?.shape !== r.cap?.shape || a("wide", "visualizer", "accent", "uiTheme", "calm", "trackId", "playing")) && pt(t), U = t.side, r = t;
  }
  lt.listen("mini:state", ({ payload: t }) => ht(t)).then(() => c("ready")), h.addEventListener("click", () => {
    C = 0;
  }), document.addEventListener("pointerdown", (t) => {
    t.pointerType === "touch" && !t.target.closest("button,input,#places,.edge") && e("mini").classList.toggle("touch");
  });
  let _ = 0;
  const it = (t) => {
    C = Date.now() + 300, clearTimeout(V), V = setTimeout(() => {
      C = 0, c("ready");
    }, 310), nt(Math.max(0, Math.min(100, t))), _ || (_ = requestAnimationFrame(() => {
      _ = 0, c("volume", Number(e("volume").value));
    }));
  };
  e("volume").addEventListener("input", (t) => it(Number(t.target.value)));
  document.addEventListener("wheel", (t) => {
    e("places").hidden && w.volumeWheel(t, e("volume"), it);
  }, { passive: false }), document.querySelectorAll("[data-command]").forEach((t) => t.onclick = () => c(t.dataset.command)), e("info").onclick = event => { if (!event.detail || !dragged) c("open-main"); }, e("close").onclick = () => $.invoke("mini_close"), e("place").onclick = () => k(true), document.addEventListener("pointerdown", () => delete u.dataset.keyNav, true), document.addEventListener("keydown", (t) => {
    t.key === "Tab" && (u.dataset.keyNav = "true"), t.key === "Escape" && !m.hidden && k(false);
  });
  for (const t of ["n", "s", "w", "e", "nw", "ne", "sw", "se"]) {
    const n = document.createElement("div");
    n.className = "edge edge-" + t, n.addEventListener("mousedown", async (i) => {
      i.button === 0 && (i.preventDefault(), c("resize", t));
    }), document.body.append(n);
  }
  document.addEventListener("contextmenu", (t) => t.preventDefault());
  let origin = null, dragged = false;
  document.addEventListener("pointerdown", event => {
    dragged = false;
    origin = null;
    if (event.button !== 0 || !event.isPrimary || !m.hidden || u.hasAttribute("data-pinned")) return;
    if (event.target.closest("button:not(#info),input,label,#places,#volume-row,.edge")) return;
    origin = { id:event.pointerId, x:event.clientX, y:event.clientY };
    if (event.target.hasPointerCapture?.(event.pointerId) === false) event.target.setPointerCapture(event.pointerId);
  });
  document.addEventListener("pointermove", event => {
    if (event.pointerId !== origin?.id || !(event.buttons & 1)) return;
    if (Math.hypot(event.clientX-origin.x,event.clientY-origin.y) < 4) return;
    origin = null;
    dragged = true;
    c("drag");
  });
  for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
    document.addEventListener(type, event => { if (event.pointerId === origin?.id) origin = null; });
  }
})();
