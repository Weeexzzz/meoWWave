# HTTP-прокси meoWWave

При импорте в Vercel выберите **Root Directory → workers/vercel-proxy**, Framework Preset → Other. Сборка и npm-зависимости не нужны. Проверка локально — `node --test`.

После деплоя проверьте публичный GET `https://<VERCEL_DOMAIN>/rooms/account/access`. Замените оба вхождения `<VERCEL_DOMAIN>` в корневом `endpoints.json` на подконтрольный вам стабильный хост проекта вида `my-project.vercel.app`. Сохраните прямые адреса вторыми. Опубликуйте файл в ветке main репозитория Weeexzzz/meoWWave. При запуске клиент использует дисковый кэш и обновляет его в фоне. Пока домен пуст, используется прямой адрес.

Прокси обрабатывает данные авторизации. Ограничьте запись в main и доступ к Vercel, не логируйте заголовки, тела запросов и URL с идентификаторами. Ограничения Worker по IP за прокси могут применяться к общему исходящему адресу. Проверьте лимиты перед массовым запуском.

Лобби, друзья и комнаты работают по прямому WSS через Durable Object. Vercel Function обслуживает только HTTP. Для HTTP-режима потребуются отдельные маршруты отправки команд и получения событий с курсором, дедупликация команд, восстановление состояния и учёт присутствия. Опрос активного экрана — раз в 5 секунд, в фоне — гораздо реже. Сейчас такого опроса нет.

## Маршруты клиента

- `src/endpoints.rs`, `src/account.rs`, `src/stats.rs` — `vercel-proxy-zeta-dun.vercel.app`, затем `meowwave.a63468366.workers.dev` и `meowwave-stats.a63468366.workers.dev`. Настройки приходят с raw.githubusercontent.com. Резервный DNS для запросов аккаунта при сетевой ошибке — dns.google. Туда передаётся только имя прокси.
- `web/modules/server-account.js`, `rooms.js`, `friends.js` — профили через HTTP, прямой WebSocket для лобби, участников и друзей. `web/modules/proxy-urls.js` и `lib/urls.js` должны совпадать. Файлы дублируются из-за изолированного корня Vercel. При смене домена обновите также базовый адрес для публичных ссылок.
- Личные файлы `/rooms/media/<uuid>` требуют Bearer и не кэшируются публично. Worker сам читает R2 или D1. Публичных адресов R2 нет. Не разрешайте произвольные поддомены workers.dev или r2.dev. Добавляйте только проверенные хосты в белый список.
- Публичные картинки `/media?url=...` — только HTTPS на avatars.yandex.net, avatars.mds.yandex.net и их вариантах .ru. Кэш 24 часа, без пересылки авторизации или редиректов.
- Отдельные сервисы — api.music.yandex.net, music.yandex.ru, login.yandex.ru, oauth.yandex.ru, api.spotify.com, i.scdn.co, api.audius.co, lrclib.net, api.genius.com, genius.com, slopless.art, api.github.com, github.com. Потоки и обложки также получают динамические CDN-адреса поставщиков. Ссылки поддержки — t.me и discord.gg. api.telegram.org используется на стороне Worker.
- Живая проверка личной аватарки запускается вручную из тестового бинарника с `--ignored live_ethernet_profile --nocapture` и переменной `MEOW_TEST_LOCAL_IP` с адресом Ethernet. Нужна активная сессия с загруженной аватаркой. Проверка не печатает токены и содержимое профиля.
