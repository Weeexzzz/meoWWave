'use strict';

window.meowModules.createUiSettings = function createUiSettings(mw) {
  function settingsExtra() {
    const s = mw.state.settings;
    const toggle = (name, key, hint) => '<div class="setting-row"><div class="setting-copy"><div class="setting-name">' + name +
      '</div><div class="setting-hint">' + hint + '</div></div><input type="checkbox" class="switch" data-setting="' + key + '"' +
      (s[key] ? ' checked' : '') + '></div>';
    const select = (name, key, options, hint) => '<div class="setting-row"><div class="setting-copy"><div class="setting-name">' + name +
      '</div>' + (hint ? '<div class="setting-hint">' + hint + '</div>' : '') + '</div><select class="select" data-setting="' + key + '">' + options + '</select></div>';
    const slider = (name, key, min, max, value, label) => '<div class="setting-row"><div class="setting-copy"><div class="setting-name">' + name +
      '</div></div><div class="setting-control"><input class="slider" type="range" min="' + min + '" max="' + max +
      '" value="' + value + '" data-setting="' + key + '"><span class="setting-value" data-value-for="' + key + '">' + label + '</span></div></div>';
    const options = (values, labels, current) => values.map((value) =>
      '<option value="' + mw.escapeAttr(value) + '"' + (current === value ? ' selected' : '') + '>' +
      mw.escapeHtml(labels[value] || value) + '</option>').join('');

    const uiStyleCurrent = s.uiTheme === 'liquid-glass' ? 'liquid-glass' : 'md3e';
    const uiStyleCards = [
      ['liquid-glass', 'Apple Liquid Glass', 'Полупрозрачное стекло, блики и SF-типографика Apple'],
      ['md3e', 'MD3E (Material 3)', 'Тональные карточки и выразительные формы Material 3'],
    ].map(([id, title, sub]) =>
      '<button type="button" class="ui-style-card' + (uiStyleCurrent === id ? ' is-on' : '') +
      '" data-extra-action="set-ui-theme" data-ui-theme="' + id + '">' +
      '<span class="ui-style-preview ui-style-preview-' + id + '"><i></i><i></i></span>' +
      '<span class="ui-style-name">' + title + '</span>' +
      '<span class="ui-style-sub">' + sub + '</span></button>').join('');

    return mw.panel('Темы и стиль интерфейса',
      '<p class="panel-text">Стиль меняет форму кнопок и панелей. Цвета настраиваются отдельно.</p>' +
      '<div class="ui-style-grid">' + uiStyleCards + '</div>' +
      select('Тема по обложке', 'coverTheme',
        '<option value="off"' + (mw.coverModeValue(s.coverTheme) === 'off' ? ' selected' : '') + '>Выключено</option>' +
        '<option value="light"' + (mw.coverModeValue(s.coverTheme) === 'light' ? ' selected' : '') + '>Светлая</option>' +
        '<option value="dark"' + (mw.coverModeValue(s.coverTheme) === 'dark' ? ' selected' : '') + '>Тёмная</option>',
        'Светлая берёт светлые яркие цвета обложки, тёмная — тёмные яркие') +
      '<div class="setting-row"><div class="setting-copy"><div class="setting-name">Ручная палитра</div>' +
      '<div id="theme-config-hint" class="setting-hint">' + (mw.coverModeValue(s.coverTheme) === 'off'
        ? 'Цвет и прозрачность каждого элемента в отдельном окне.' : 'Выключите тему по обложке, чтобы изменить цвета.') +
      '</div></div>' + mw.smallButton('open-theme-config', 'Открыть конфигуратор', mw.coverModeValue(s.coverTheme) !== 'off' ? ' disabled' : '') +
      '</div>', true, 'appearance') +

      mw.panel('Готовые темы',
      '<p class="panel-text">Выберите палитру для текущего стиля интерфейса.</p><div class="plus-skins">' + mw.state.hooks.plusSkins().map(k =>
        '<button type="button" class="plus-skin" data-plus="skin" data-skin-id="' + k.id + '" aria-pressed="' + k.on + '" style="--a:' + k.a + ';--b:' + k.b + ';--c:' + k.c + '"><i></i><span>' + mw.escapeHtml(k.name) + '</span></button>').join('') + '</div>', true, 'appearance') +

      mw.panel('При запуске',
        toggle('Анимация запуска', 'startupAnimation', 'Котик прыгает к логотипу и открывает окно волной') +
        toggle('Звук запуска', 'startupSound', 'Мягкий звук в момент приземления котика'), true, 'desktop') +
      mw.panel('Сворачивание окна',
        (() => {
          let wide=false;
          try {wide=JSON.parse(localStorage.getItem('meoWWave:mini'))?.wide===true} catch {}
          return '<div class="setting-row"><div class="setting-copy"><div class="setting-name">Формат мини-плеера</div><div class="setting-hint">Перетаскивайте плеер за обложку или название. Положение каждого формата сохраняется отдельно.</div></div><select class="select" data-mini-format>' +
            options(['square','wide'],{square:'Квадрат',wide:'Капсула'},wide?'wide':'square')+'</select></div>';
        })() +
        toggle('Мини-плеер без перехвата фокуса','miniNoActivate','Поверх других окон. Управление музыкой не отвлекает от игры в оконном режиме без рамки.') +
        toggle('Сворачивать в трей', 'minimizeToTray', 'Кнопка закрытия скрывает окно') +
        toggle('Мини-плеер при сворачивании', 'miniAuto', 'Появляется, когда окно свёрнуто, и пропадает, когда открываешь приложение'), true, 'desktop') +
      mw.panel('Аккаунт',
        '<button class="small-button" data-account-edit>Открыть профиль</button> <button type="button" class="small-button" data-mw-user>Аккаунт meoWWave</button>',true,'profile') +
      mw.panel('Совместное прослушивание',
        '<button class="small-button" data-open-rooms>Открыть комнаты</button>' +
        '<label class="setting-row"><span class="setting-name">Звуки комнат, чата и заявок в друзья</span><input type="checkbox" class="switch" data-room-chime></label>',true,'rooms') +
      mw.panel('Видимость профиля',
        '<div data-room-privacy>'+
        '<label class="setting-row">Разрешить просмотр профиля в комнате<input class="switch" type="checkbox" data-privacy="open"></label>'+
        '<label class="setting-row">Показывать лайки и коллекцию в профиле<input class="switch" type="checkbox" data-privacy="music"></label>'+
        '<label class="setting-row">Показывать часы прослушивания<input class="switch" type="checkbox" data-privacy="hours"></label>'+
        '<label class="setting-row">Показывать статистику комнат<input class="switch" type="checkbox" data-privacy="visible"></label>'+
        '<p role="status" data-feedback></p></div>',true,'privacy') +
      mw.panel('Активность в Discord',
        toggle('Показывать, что я слушаю','discordActivity','Показывать текущий трек в профиле Discord'),true,'privacy') +
      mw.panel('Уведомления',
        toggle('Звуки уведомлений', 'uiSounds', 'Награды, заявки и события комнат') +
        toggle('Звуки кнопок', 'buttonSounds', 'Отклик при кликах и переключениях'), true, 'keys') +
      mw.panel('Воспроизведение',
        toggle('Нормализация громкости','normalizeVolume','Сглаживает разницу между тихими и громкими записями') +
        '<div class="action-row">' + mw.smallButton('open-sound', 'Устройство вывода и эквалайзер') + '</div>', true, 'sound') +

      mw.panel('Сообщество и поддержка',
      '<p class="panel-text">Поддержка отвечает в Telegram.</p>' +
      '<div class="action-row"><button type="button" class="small-button" data-plus="support">Поддержка</button><button type="button" class="small-button" data-action="open-url" data-url="https://discord.gg/jtHEPJNVbv">Наш Discord</button><button type="button" class="small-button" data-action="open-url" data-url="https://t.me/meoWWave_music">Telegram-канал</button></div>', true, 'support') +

      mw.panel('Сезонное оформление',
      '<div class="winter-sample" aria-hidden="true"></div>' +
      select('Зимнее оформление', 'winterMode', options(['auto', 'on', 'off'],
        { auto: 'Авто · декабрь — февраль', on: 'Круглый год', off: 'Выключено' }, s.winterMode || 'auto'),
        'Автоматически с 1 декабря до конца февраля') +
      '<details class="season-group" open><summary>Главная и зимние миксы</summary>' +
      toggle('Зимний баннер', 'winterBanner', '') +
      toggle('Шары в ритме музыки', 'winterOrnaments', '') +
      toggle('Свечение шаров', 'winterAurora', '') +
      toggle('Цвета баннера по обложке', 'winterPalette', '') +
      toggle('Обратный отсчёт', 'winterCountdown', '') +
      toggle('Зимние миксы и подарок', 'winterMixes', '') +
      '</details><details class="season-group" open><summary>Заставка и фейерверк</summary>' +
      toggle('Зимняя заставка и шапка кота', 'winterIntro', '') +
      toggle('Фейерверк в новогоднюю полночь', 'winterFireworks', '') +
      '</details><details class="season-group" open><summary>Снег и сосульки</summary>' +
      toggle('Снегопад', 'winterSnow', 'Включает снег и его физику во всём приложении') +
      toggle('Сугробы на плеере', 'winterBank', '') +
      toggle('Сосульки на плеере', 'winterIce', '') +
      toggle('Снег на обложке', 'winterCover', '') +
      toggle('Сугробы в полноэкранном режиме', 'winterFloor', '') +
      slider('Скорость снегопада', 'winterSnowSpeed', 25, 175, s.winterSnowSpeed ?? 100, (s.winterSnowSpeed ?? 100) + '%') + '</details>', true, 'winter') +


      mw.panel('Мяу Клуб',
      '<div class="action-row"><button type="button" class="small-button" data-plus="club">Мяу Клуб</button></div>' +
      '<div class="action-row"><input type="text" class="text-input" id="promo-code" maxlength="40" placeholder="Введи промокод" autocomplete="off"><button type="button" class="small-button" data-plus="promo">Активировать</button></div>', true, 'profile') +
      mw.panel('Главная страница',
        toggle('Премьера', 'homePremiere', 'Новые треки для вас в Яндекс Музыке') +
        toggle('Новые релизы', 'homeReleases', 'Свежие альбомы и синглы Яндекс Музыки'), true, 'interface') +
      mw.panel('Интерфейс',
      slider('Масштаб интерфейса', 'uiScale', 80, 150, s.uiScale || 100, (s.uiScale || 100) + '%') +
      toggle('Плавные анимации', 'animations', 'Отключите для максимальной отзывчивости') +
      select('Плотность списков', 'listDensity', options(['comfortable', 'compact'],
        { comfortable: 'Свободно', compact: 'Компактно' }, s.listDensity === 'compact' ? 'compact' : 'comfortable')) +
      toggle('Показывать обложки', 'showCovers', 'В списках треков'), true, 'interface') +
      mw.panel('Обложки',
      select('Форма обложки', 'coverShape', mw.app.coverShapeGroups.map(group =>
        '<optgroup label="' + mw.escapeAttr(group.label) + '">' +
        group.shapes.map(([id, label]) => '<option value="' + id + '"' + ((s.coverShape || 'rounded') === id ? ' selected' : '') +
          '>' + label + '</option>').join('') + '</optgroup>').join(''),
        'Применяется к плееру и спискам') +
      select('Вращение обложек', 'coverMotion', options(['playing', 'hover', 'off'],
        { playing: 'При воспроизведении', hover: 'При наведении', off: 'Выключено' }, s.coverMotion || 'playing'),
        'В главном, нижнем и полноэкранном плеере'), true, 'player') +
      mw.panel('Элементы плеера',
        toggle('Визуализатор', 'showWave', 'Движение в такт музыке на фоне плеера') +
        select('Полноэкранный визуализатор', 'fullscreenVisualizer', options(['background','ring','off'], {background:'На фоне',ring:'По форме обложки',off:'Выключен'},s.fullscreenVisualizer), 'Бас снизу, средние частоты по бокам, высокие сверху. Для 3D-плееров используется фон.') +
        select('Вид фонового визуализатора', 'visualizerMode', options(['bars','wave'],
          {bars:'Спектр частот',wave:'Звуковая волна'},s.visualizerMode || 'bars')) +
        '<div class="action-row">' + mw.smallButton('player-layout-edit', 'Настроить раскладку') + '</div>', true, 'player') +

      (mw.panel('Цензура и ИИ-музыка',
        toggle('Скрывать треки с ненормативной лексикой', 'hideExplicit', 'В Моей волне, подборках и коллекции. По метке E музыкального сервиса.') +
        (mw.state.authed ? toggle('Обход цензуры', 'censorBypass', 'Использовать версии без цензуры и отмечать такие треки меткой csr') : '') +
        toggle('Проверять метки ИИ', 'checkAiBadges', 'Проверять видимые и играющие треки по ID через Slopless') +
        toggle('Скрывать ИИ-музыку', 'hideAiMusic', 'Скрывать треки с меткой slopless') +
        toggle('Автодизлайк ИИ', 'aiAutoDislike', 'Ставить дизлайк и переключать'), false, 'filters')) +

      mw.panel('Тексты и Genius',
        select('Источник текста', 'lyricsSource', options(['auto', 'yandex', 'lrclib', 'genius'],
          { auto: 'Авто', yandex: 'Яндекс', lrclib: 'LRCLIB', genius: 'Genius' }, s.lyricsSource || 'auto')) +
        '<div class="setting-row"><div class="setting-copy"><div class="setting-name">Genius token</div><div class="setting-hint">Client access token</div></div>' +
        '<input class="text-input" type="password" data-setting="geniusToken" value="' + mw.escapeAttr(s.geniusToken || '') + '"></div>' +
        '<div class="action-row">' + mw.smallButton('genius-check', 'Проверить токен') + '</div>', true, 'lyrics') +

      mw.panel('Автоматические обновления',
        toggle('Проверять обновления', 'autoCheckUpdates', 'Раз в сутки, при запуске'), true, 'system') +
      mw.panel('Нагрузка и частота кадров',
        toggle('Режим высокой производительности (FPS Boost) <span class="boost-state"></span>', 'gameMode', 'Отключает тяжелые анимации интерфейса, размытие фона (блюр) и фоновые визуальные эффекты. Снижает нагрузку на процессор и видеокарту, обеспечивая максимальную плавность работы даже на слабых устройствах.') +
        select('Лимит FPS', 'effectsFps', options(['24','30','45','60','75','90','120','144','165','180','200','240','0'],{'0':'По частоте экрана'},String(s.effectsFps??60)), 'Для снегопада и визуализатора. Не выше частоты экрана'), true, 'performance');
  }

  return { settingsExtra };
};
