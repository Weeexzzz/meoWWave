'use strict';

// Both WebViews mount the same controls before the renderer binds its events.
(() => {
  const row=document.querySelector('#player .player-controls');
  row.innerHTML=`
          <span class="player-actions" id="player-actions-left"></span>
          <button type="button" class="mini-button action-dislike" id="dislike-button" data-player-action="dislike" aria-label="Не нравится" title="Не нравится">
            <svg data-icon="dislike" viewBox="0 0 24 24"></svg>
          </button>
          <button type="button" class="mini-button toggle-button" id="shuffle-button" aria-label="Перемешать" title="Перемешивание">
            <svg data-icon="shuffle" viewBox="0 0 24 24"></svg>
          </button>
          <button type="button" class="mini-button" id="prev-button" aria-label="Предыдущий">
            <svg data-icon="prev" viewBox="0 0 24 24"></svg>
          </button>
          <button type="button" class="play-button" id="play-button" aria-label="Играть">
            <svg data-icon="play" class="icon-play" viewBox="0 0 24 24"></svg>
            <svg data-icon="pause" class="icon-pause" viewBox="0 0 24 24"></svg>
          </button>
          <button type="button" class="mini-button" id="next-button" aria-label="Следующий">
            <svg data-icon="next" viewBox="0 0 24 24"></svg>
          </button>
          <button type="button" class="mini-button repeat-button" id="repeat-button" aria-label="Повтор" title="Повтор">
            <svg data-icon="repeat" viewBox="0 0 24 24"></svg>
            <span id="repeat-badge"></span>
          </button>
          <button type="button" class="mini-button action-like" data-player-action="like" aria-label="В любимое" title="В любимое">
            <svg data-icon="heartFill" viewBox="0 0 24 24"></svg>
          </button>
          <span class="player-actions" id="player-actions-controls"></span>
  `;
  window.meowModules.volumeWheel = (event,input,change) => {
    // Chromium can translate Shift + vertical wheel into horizontal scrolling.
    const delta=event.deltaY||(event.shiftKey && event.deltaX);
    if(!delta||event.defaultPrevented)return;
    event.preventDefault();
    const next=Number(input.value)-Math.sign(delta)*(event.shiftKey?1:5);
    change(Math.max(0,Math.min(100,next)));
  };
  window.meowModules.muteButton = speaker => {
    const button=document.createElement('button');
    button.type='button';
    button.className='mute-control';
    button.title='Включить или выключить звук';
    button.setAttribute('aria-label',button.title);
    speaker.before(button);
    button.append(speaker);
    return button;
  };
})();
