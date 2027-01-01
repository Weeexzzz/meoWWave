'use strict';
// Windows с выключенными «эффектами анимации» останавливала снег, гирлянду и переливы ника.
// Движением управляет переключатель «Плавные анимации» в настройках meoWWave и режим игры.
(() => {
  const native = window.matchMedia.bind(window);
  window.matchMedia = query => native(String(query).replace(/\(prefers-reduced-motion:\s*no-preference\)/g,'(min-width:0px)').replace(/\(prefers-reduced-motion:\s*reduce\)/g,'(max-width:0px)'));
})();
