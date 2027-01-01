"use strict";
window.meowModules.createThemeConfigurator = function(t) {
  const b = [["Окно", [["background", "Фон окна", "Самый дальний слой"], ["backgroundAlt", "Фон страницы", "Область с контентом"], ["surface", "Карточки", "Блоки настроек и списки"], ["surfaceAlt", "Всплывающие окна", "Меню и диалоги"], ["border", "Рамки", "Тонкие линии вокруг блоков"]]], ["Текст и кнопки", [["text", "Главный текст", "Заголовки и названия"], ["textMuted", "Серый текст", "Подписи и пояснения"], ["accent", "Цвет акцента", "Кнопка Play, ползунки, переключатели"]]], ["Левое меню", [["sidebar", "Фон меню", "Полоса слева"], ["sidebarButton", "Кнопки меню", "Обычное состояние"], ["sidebarButtonHover", "Кнопка под курсором", "Когда наводишь мышь"], ["sidebarButtonActive", "Выбранный раздел", "Где ты сейчас"]]], ["Плеер и слова песни", [["player", "Фон плеера", "Панель снизу"], ["playerText", "Текст в плеере", "Название трека и время"], ["lyricsBg", "Фон строк песни", "Страница с текстом"], ["lyricsText", "Обычные строки", "Ещё не спетые"], ["lyricsActive", "Текущая строка", "Та, что поётся сейчас"]]]], f = [["background", "Фон", "Окно, карточки и плеер", ["background", "backgroundAlt", "surface", "surfaceAlt", "sidebar", "player"]], ["text", "Текст", "Все надписи", ["text", "textMuted", "playerText", "lyricsText"]], ["accent", "Акцент", "Кнопки и выделение", ["accent", "sidebarButtonActive", "lyricsActive", "border"]]], k = { backgroundAlt: 0.04, surface: 0.08, surfaceAlt: 0.08, player: 0.05, sidebar: 0.03, textMuted: 0.3, lyricsText: 0.35 };
  let g = null;
  function x() {
    const a = t.$('[data-extra-action="open-theme-config"]', t.view), l = t.coverModeValue(t.state.settings.coverTheme) !== "off";
    if (a) {
      a.disabled = l;
      const r = t.$("#theme-config-hint", t.view);
      r && (r.textContent = l ? "Выключите тему по обложке, чтобы изменить цвета." : "Свои цвета фона, текста и кнопок.");
    }
    l && t.$(".theme-config", t.overlay) && v();
  }
  const h = (a) => t.rgbaToHexAlpha(a === "accent" ? getComputedStyle(document.documentElement).getPropertyValue("--accent") : t.state.settings.themeColors?.[a] ?? (getComputedStyle(document.documentElement).getPropertyValue("--palette-" + a.replace(/[A-Z]/g, (l) => "-" + l.toLowerCase())).trim() || "#ffffff"));
  function A([a, l, r]) {
    const s = h(a), u = a !== "accent";
    return '<div class="theme-config-row" data-row="' + a + '"><label for="palette-' + a + '"><b>' + l + "</b><small>" + r + '</small></label><input id="palette-' + a + '" type="color" class="color-picker" data-color-key="' + a + '" value="' + s.hex + '">' + (u ? '<span class="tc-alpha"><small>Плотность</small><input type="range" class="color-alpha" min="0" max="100" value="' + s.alpha + '" data-color-alpha="' + a + '" aria-label="Плотность: ' + l + '"></span>' : "<span></span>") + '<span class="color-hex" data-color-hex="' + a + '" hidden></span></div>';
  }
  const c = (a, l, r) => '<div class="' + l + '" data-part="' + a + '">' + (r || "") + "</div>";
  function S() {
    return '<div class="theme-config-preview">' + c("sidebar", "tp-side", c("sidebarButtonActive", "tp-item tp-on", "Главная") + c("sidebarButtonHover", "tp-item tp-hover", "Поиск") + c("sidebarButton", "tp-item tp-btn", "Коллекция")) + c("backgroundAlt", "tp-page", c("text", "tp-title", "Любимое") + c("textMuted", "tp-muted", "12 треков") + c("surface", "tp-card", c("lyricsText", "tp-line", "Обычная строка песни") + c("lyricsActive", "tp-line tp-now", "Сейчас поётся эта") + c("lyricsBg", "tp-line tp-lbg", "Строка с фоном"))) + c("player", "tp-player", c("playerText", "tp-track", "Название трека") + c("accent", "tp-play", t.icon("play"))) + "</div>";
  }
  function y(a, l) {
    if (t.coverModeValue(t.state.settings.coverTheme) !== "off") return;
    t.closeSelectMenu(), t.themeConfigReturnFocus = a, l || (g = JSON.stringify([t.state.settings.themeColors || {}, t.state.settings.manualThemeKeys || []]));
    const r = f.map(([e, o, n]) => '<label class="tc-quick"><input type="color" class="color-picker" data-quick="' + e + '" value="' + h(e).hex + '"><b>' + o + "</b><small>" + n + "</small></label>").join("");
    t.overlay.innerHTML = '<div class="modal-backdrop" data-extra-action="close-theme-config"><section class="modal theme-config" role="dialog" aria-modal="true" aria-labelledby="theme-config-title"><header class="modal-head"><div><h2 id="theme-config-title">Свои цвета</h2><p class="sound-head-sub">Всё сохраняется сразу.</p></div><button type="button" class="mini-button" data-extra-action="close-theme-config" aria-label="Закрыть">' + t.icon("close") + '</button></header><div class="theme-config-layout"><div class="tc-left">' + S() + '<p class="tc-tip">Нажми на любую часть картинки, чтобы изменить её цвет.</p><button type="button" class="small-button" data-reset>Вернуть как было</button></div><div class="theme-config-options"><h3>1. Главные цвета</h3><div class="tc-quick-grid">' + r + "</div><h3>2. Подробно (если нужно)</h3>" + b.map(([e, o]) => '<details class="theme-config-group"><summary>' + e + "</summary>" + o.map(A).join("") + "</details>").join("") + "</div></div></section></div>";
    const s = t.$(".theme-config", t.overlay);
    s.querySelector("button").focus(), t.app.paintRanges(s), s.addEventListener("toggle", () => t.app.paintRanges(s), true);
    const u = (e) => s.querySelector('[data-row="' + e + '"]');
    function T(e) {
      const o = u(e);
      if (o) {
        for (const n of s.querySelectorAll("details")) n.open = n.contains(o);
        for (const n of s.querySelectorAll(".is-picked")) n.classList.remove("is-picked");
        o.classList.add("is-picked"), s.querySelector('[data-part="' + e + '"]')?.classList.add("is-picked"), o.scrollIntoView({ block: "nearest" }), o.querySelector("[data-color-key]").focus({ preventScroll: true });
      }
    }
    s.querySelector(".theme-config-preview").addEventListener("click", (e) => {
      const o = e.target.closest("[data-part]");
      o && T(o.dataset.part);
    }), s.querySelector("[data-reset]").addEventListener("click", () => {
      const [e, o] = JSON.parse(g);
      Object.assign(t.state.settings, { themeColors: e, manualThemeKeys: o }), t.applyAppearance(), t.scheduleSettingsSave(), y(a, true);
    });
    let p = 0;
    const m = /* @__PURE__ */ new Map();
    function q(e, o) {
      const n = [1, 3, 5].map((d) => parseInt(e.slice(d, d + 2), 16)), i = (n[0] * 299 + n[1] * 587 + n[2] * 114) / 1e3 > 140 ? 0 : 255;
      return "#" + n.map((d) => Math.round(d + (i - d) * o).toString(16).padStart(2, "0")).join("");
    }
    function w() {
      p = 0;
      for (const [e, o] of m) for (const n of f.find((i) => i[0] === e)[3]) {
        const i = u(n)?.querySelector("[data-color-key]");
        i && (i.value = q(o, k[n] || 0), i.dispatchEvent(new Event("input", { bubbles: true })));
      }
      m.clear();
    }
    for (const e of s.querySelectorAll("[data-quick]")) e.addEventListener("input", () => {
      m.set(e.dataset.quick, e.value), p || (p = requestAnimationFrame(w));
    });
  }
  function v() {
    t.fadeOutOverlay(), t.themeConfigReturnFocus?.focus(), t.themeConfigReturnFocus = null;
  }
  return { updateThemeConfigurator: x, openThemeConfigurator: y, closeThemeConfigurator: v };
};
