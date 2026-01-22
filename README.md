# Telegram Mini App (Змейка) + Bot (Render-ready)

Это один сервис:
- Express раздаёт Mini App (public/)
- Telegraf бот открывает Mini App кнопкой **Играть**
- Mini App отправляет результат в бота через `Telegram.WebApp.sendData()`

## Важно про токен
**Не публикуй BOT_TOKEN.** Храни его только в переменных окружения (Render → Environment).

## Локальный запуск
```bash
npm i
cp .env.example .env
# впиши BOT_TOKEN (и, если надо, WEBAPP_URL)
npm run dev
```

## Деплой на Render (dashboard.render.com)

### Вариант A (рекомендуется): один Web Service
1. Залей этот проект в GitHub (в корне должны быть package.json и server.js).
2. Render Dashboard → **New** → **Web Service**.
3. Подключи репозиторий.
4. Settings:
   - Environment: **Node**
   - Build Command: `npm install`
   - Start Command: `npm start`
5. Environment Variables:
   - `BOT_TOKEN` = твой токен бота (Secret)
   - (опционально) `WEBAPP_URL` = если хочешь кастомный домен для Mini App
6. Deploy.

### Как оно само настраивается на Render
Render автоматически выставляет `RENDER_EXTERNAL_URL` (полный https URL вида `https://myapp.onrender.com`). Мы используем его:
- как ссылку на Mini App (кнопка "Играть")
- как базу для webhook (бот сам вызывает setWebhook на старте)

## Free tier и "сон"
На free web services Render может **останавливать сервис после ~15 минут без входящего трафика**. Тогда:
- Mini App может открываться с задержкой (cold start)
- бот на webhook тоже может отвечать с задержкой на первое сообщение

Если тебе нужна 100% мгновенная реакция — бери платный инстанс или делай keep-alive ping на `/health`.
