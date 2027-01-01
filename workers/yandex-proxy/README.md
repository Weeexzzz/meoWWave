# Зеркало meoWWave для Yandex Cloud Functions

Готовый обработчик находится в `index.mjs`, внешних пакетов нет. Загрузите `index.mjs` и `entry.js` в корень архива функции Node.js 22 или новее. Точка входа — `entry.handler`. Используйте стандартный HTTP-вызов с JSON-событием, публичный доступ и таймаут функции от 15 секунд. Не включайте запись тел и заголовков запросов в журнал.

Проверка после развёртывания — GET `https://functions.yandexcloud.net/<ID>?route=rooms&path=account/me` без сессии вернёт 401, а `?route=rooms&path=account/access` проверяет доступность. Маршрут `?route=media&url=<закодированный HTTPS URL>` принимает только разрешённые изображения. Через HTTP-шлюз также можно передавать `/stats/...`, `/rooms/...` и `/media` в поле path.

Для клиента 3.9.7 добавьте реальный URL функции первым элементом в оба массива корневого endpoints.json и опубликуйте конфигурацию. Оставьте существующие адреса резервными. Пример после замены ID:

```json
{
  "stats": [
    "https://functions.yandexcloud.net/<ID>",
    "https://vercel-proxy-zeta-dun.vercel.app/stats",
    "https://meowwave-stats.a63468366.workers.dev"
  ],
  "rooms": [
    "https://functions.yandexcloud.net/<ID>",
    "https://vercel-proxy-zeta-dun.vercel.app/rooms",
    "https://meowwave.a63468366.workers.dev"
  ]
}
```

Клиент сам переводит путь в route/path и передаёт авторизацию через X-Meow-Authorization, поскольку [Cloud Functions фильтрует Authorization](https://yandex.cloud/ru/docs/functions/concepts/function-invoke). Авторизация не передаётся на публичный CDN. Используйте только свою функцию. Это HTTP-зеркало. Публичные ссылки и WebSocket не переключаются на URL вызова функции.

После изменения общей логики прокси выполните из корня репозитория `node workers/yandex-proxy/build.mjs`, затем `node --test workers/vercel-proxy/proxy.test.js`. Сборщик объединяет адаптер и код прокси в один автономный модуль.
