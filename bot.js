const TelegramBot = require('node-telegram-bot-api');

const { BOT_TOKEN, TELEGRAM_DIR, MASTER_FILE, STORAGE_FILE } = require('./config');
const { hasProcessed, markProcessed } = require('./storage');
const { getMessageText, writeTelegramNote } = require('./writer');

function canReply(msg) {
  return Boolean(msg?.chat?.id);
}

async function handleMessage(bot, msg) {
  const chatId = msg?.chat?.id;

  try {
    const text = getMessageText(msg);
    if (!text) {
      if (canReply(msg)) {
        await bot.sendMessage(chatId, '⚠️ Nothing to save (empty or unsupported message).');
      }
      return;
    }

    if (await hasProcessed(STORAGE_FILE, msg)) {
      if (canReply(msg)) await bot.sendMessage(chatId, '✅ Saved');
      return;
    }

    await writeTelegramNote({
      telegramDir: TELEGRAM_DIR,
      masterFilePath: MASTER_FILE,
      msg,
      text,
    });

    await markProcessed(STORAGE_FILE, msg);

    if (canReply(msg)) await bot.sendMessage(chatId, '✅ Saved');
  } catch (err) {
    if (canReply(msg)) {
      await bot.sendMessage(chatId, '⚠️ Failed to save. Please try again.');
    }
    // Keep the bot alive; log for debugging.
    // eslint-disable-next-line no-console
    console.error('Error handling message:', err);
  }
}

async function main() {
  if (!BOT_TOKEN) {
    // eslint-disable-next-line no-console
    console.error('Missing TELEGRAM_BOT_TOKEN. Set it in your environment and re-run.');
    process.exit(1);
  }

  const bot = new TelegramBot(BOT_TOKEN, { polling: true });

  bot.on('message', (msg) => {
    handleMessage(bot, msg);
  });

  // eslint-disable-next-line no-console
  console.log('Telegram → Obsidian bot is running (polling).');
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('Fatal startup error:', err);
  process.exit(1);
});

