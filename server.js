import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import { Telegraf, Markup } from 'telegraf';

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error('❌ BOT_TOKEN is missing in environment (.env / Render env vars)');
  process.exit(1);
}

const PORT = Number(process.env.PORT || 3000);

// Render sets these automatically for web services. See docs.
const IS_RENDER = String(process.env.RENDER || '').toLowerCase() === 'true';
const RENDER_EXTERNAL_URL = process.env.RENDER_EXTERNAL_URL; // e.g. https://myapp.onrender.com

// Public URL for the Mini App button & webhook base.
// Priority: explicit WEBAPP_URL > Render external URL.
const PUBLIC_BASE_URL_RAW = process.env.WEBAPP_URL || RENDER_EXTERNAL_URL;

// Normalize base URL to end with '/'
function normalizeBaseUrl(url) {
  if (!url) return '';
  return url.endsWith('/') ? url : (url + '/');
}
const PUBLIC_BASE_URL = normalizeBaseUrl(PUBLIC_BASE_URL_RAW);

// Decide webhook vs long polling.
// On Render it's better to use webhook because free web services can spin down without inbound traffic.
const USE_WEBHOOK = String(process.env.USE_WEBHOOK || (IS_RENDER ? 'true' : 'false')).toLowerCase() === 'true';

// Webhook path: if not set — derive a stable secret path from the bot token hash (doesn't leak token).
const defaultHook = (() => {
  const h = crypto.createHash('sha256').update(BOT_TOKEN).digest('hex').slice(0, 24);
  return `/telegraf/${h}`;
})();
const WEBHOOK_PATH = process.env.WEBHOOK_PATH || defaultHook;

// --- Express app (serves the Mini App + health) ---
const app = express();

// Health check endpoint (useful for Render)
app.get('/health', (_, res) => res.status(200).send('ok'));

// --- Telegram Bot ---
const bot = new Telegraf(BOT_TOKEN);

const miniAppUrl = PUBLIC_BASE_URL || ''; // used for the "Play" button

const playKeyboard = () => {
  if (!miniAppUrl) {
    return Markup.inlineKeyboard([
      Markup.button.url('⚠️ Нужен URL Mini App', 'https://render.com/docs/free')
    ]);
  }
  return Markup.inlineKeyboard([
    Markup.button.webApp('▶️ Играть в змейку', miniAppUrl)
  ]);
};

bot.telegram.setMyCommands([
  { command: 'start', description: 'Запуск' },
  { command: 'play', description: 'Играть в змейку' },
  { command: 'help', description: 'Помощь' }
]).catch(() => { /* not critical */ });

async function sendWelcome(ctx) {
  if (!miniAppUrl) {
    await ctx.reply(
      'Я запустился, но не знаю публичный URL мини‑приложения.\n' +
      'Если ты на Render — проверь, что это Web Service (тогда RENDER_EXTERNAL_URL появится автоматически).\n' +
      'Или задай WEBAPP_URL в переменных окружения.',
    );
    return;
  }

  await ctx.reply(
    '🐍 Змейка готова!\nНажми кнопку ниже, чтобы открыть мини‑приложение.',
    playKeyboard()
  );
}

bot.start(sendWelcome);

bot.command('play', async (ctx) => {
  if (!miniAppUrl) return sendWelcome(ctx);
  await ctx.reply('Поехали 😄', playKeyboard());
});

bot.command('help', async (ctx) => {
  await ctx.reply(
    'Команды:\n' +
    '/play — открыть игру\n\n' +
    'После игры можно отправить счёт обратно в бота.'
  );
});

// Получаем данные из Mini App (Telegram.WebApp.sendData)
bot.on('message', async (ctx) => {
  const wad = ctx.message?.web_app_data;
  if (!wad?.data) return;

  let payload;
  try {
    payload = JSON.parse(wad.data);
  } catch {
    await ctx.reply('Получил данные, но не смог разобрать формат 😅');
    return;
  }

  const score = Number(payload?.score);
  const best = Number(payload?.best);

  if (!Number.isFinite(score)) {
    await ctx.reply('Получил результат, но score не число 🙃');
    return;
  }

  const bestText = Number.isFinite(best) ? `\n🏆 Лучший: ${best}` : '';
  await ctx.reply(`✅ Результат принят!\n🎯 Счёт: ${score}${bestText}`);
});

// Webhook wiring (must be registered BEFORE any body parsers; Telegraf parses body itself)
if (USE_WEBHOOK) {
  if (!PUBLIC_BASE_URL) {
    console.error('❌ USE_WEBHOOK=true but no PUBLIC_BASE_URL (set WEBAPP_URL or use Render web service with RENDER_EXTERNAL_URL)');
    process.exit(1);
  }
  const webhookUrl = new URL(WEBHOOK_PATH.replace(/^\//, ''), PUBLIC_BASE_URL).toString(); // base already ends with /
  // Mount webhook route
  app.use(WEBHOOK_PATH, bot.webhookCallback(WEBHOOK_PATH));

  // Also serve static assets
  app.use(express.static('public'));

  app.listen(PORT, async () => {
    console.log(`🌐 Web server running on port ${PORT}`);
    console.log(`🤖 Using WEBHOOK mode`);
    console.log(`🔗 Webhook path: ${WEBHOOK_PATH}`);
    try {
      await bot.telegram.setWebhook(webhookUrl);
      console.log(`✅ Webhook set to: ${webhookUrl}`);
    } catch (e) {
      console.error('❌ Failed to set webhook:', e);
      process.exit(1);
    }
  });

  // Graceful shutdown
  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));
} else {
  // Long polling mode
  app.use(express.static('public'));

  app.listen(PORT, () => {
    console.log(`🌐 Web server running on port ${PORT}`);
  });

  bot.launch()
    .then(() => console.log('🤖 Bot launched (long polling)'))
    .catch((e) => console.error('❌ Bot launch error:', e));

  process.once('SIGINT', () => bot.stop('SIGINT'));
  process.once('SIGTERM', () => bot.stop('SIGTERM'));
}
