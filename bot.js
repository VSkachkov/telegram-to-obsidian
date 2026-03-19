const TelegramBot = require('node-telegram-bot-api');
const path = require('path');
const fs = require('fs-extra');

const { BOT_TOKEN, TELEGRAM_DIR, ATTACHMENTS_DIR, TELEGRAM_FOLDER, ATTACHMENTS_FOLDER, MASTER_FILE, STORAGE_FILE } = require('./config');
const { hasProcessed, markProcessed } = require('./storage');
const { getMessageText, writeTelegramNote } = require('./writer');

function canReply(msg) {
  return Boolean(msg?.chat?.id);
}

function safeBasename(name) {
  return String(name || 'file')
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180) || 'file';
}

function inferExtension({ fileName, mimeType, fallback }) {
  const extFromName = path.extname(fileName || '');
  if (extFromName) return extFromName.toLowerCase();
  if (mimeType === 'application/pdf') return '.pdf';
  if (mimeType?.startsWith('image/')) return `.${mimeType.split('/')[1] || 'jpg'}`.toLowerCase();
  if (mimeType?.startsWith('video/')) return `.${mimeType.split('/')[1] || 'mp4'}`.toLowerCase();
  if (mimeType?.startsWith('audio/')) return `.${mimeType.split('/')[1] || 'ogg'}`.toLowerCase();
  return fallback || '';
}

function selectBestPhoto(msg) {
  const photos = msg?.photo;
  if (!Array.isArray(photos) || photos.length === 0) return null;
  // Telegram usually orders by size; pick the last (largest).
  return photos[photos.length - 1];
}

function collectFileCandidates(msg) {
  const out = [];

  const bestPhoto = selectBestPhoto(msg);
  if (bestPhoto?.file_id) {
    out.push({
      kind: 'photo',
      fileId: bestPhoto.file_id,
      originalName: `photo${inferExtension({ mimeType: 'image/jpeg', fallback: '.jpg' })}`,
      mimeType: 'image/jpeg',
    });
  }

  if (msg?.document?.file_id) {
    out.push({
      kind: msg.document?.mime_type === 'application/pdf' ? 'pdf' : 'document',
      fileId: msg.document.file_id,
      originalName: msg.document.file_name,
      mimeType: msg.document.mime_type,
    });
  }

  if (msg?.video?.file_id) {
    out.push({
      kind: 'video',
      fileId: msg.video.file_id,
      originalName: 'video',
      mimeType: msg.video.mime_type,
    });
  }

  if (msg?.audio?.file_id) {
    out.push({
      kind: 'audio',
      fileId: msg.audio.file_id,
      originalName: msg.audio.file_name || 'audio',
      mimeType: msg.audio.mime_type,
    });
  }

  if (msg?.voice?.file_id) {
    out.push({
      kind: 'voice',
      fileId: msg.voice.file_id,
      originalName: 'voice',
      mimeType: msg.voice.mime_type || 'audio/ogg',
    });
  }

  return out;
}

async function downloadToVault(bot, { msg, candidate }) {
  await fs.ensureDir(ATTACHMENTS_DIR);

  const date = msg?.date ? new Date(msg.date * 1000) : new Date();
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const baseTs = `${yyyy}-${mm}-${dd}-${hh}${min}`;

  const ext = inferExtension({
    fileName: candidate.originalName,
    mimeType: candidate.mimeType,
    fallback: candidate.kind === 'photo' ? '.jpg' : '',
  });

  const baseName = safeBasename(path.basename(candidate.originalName || candidate.kind || 'file', path.extname(candidate.originalName || '')));
  let fileName = `${baseTs}-${candidate.kind}-${baseName}${ext || ''}`;
  let absPath = path.join(ATTACHMENTS_DIR, fileName);

  // Avoid collisions.
  if (await fs.pathExists(absPath)) {
    for (let i = 2; i < 1000; i++) {
      fileName = `${baseTs}-${candidate.kind}-${baseName}-${i}${ext || ''}`;
      absPath = path.join(ATTACHMENTS_DIR, fileName);
      if (!(await fs.pathExists(absPath))) break;
    }
  }

  // Download to temp dir using library helper, then move/rename.
  const tmpDir = path.join(ATTACHMENTS_DIR, '.tmp');
  await fs.ensureDir(tmpDir);
  const downloadedPath = await bot.downloadFile(candidate.fileId, tmpDir);
  await fs.move(downloadedPath, absPath, { overwrite: false });

  // Clean up tmp dir best-effort.
  try {
    const remaining = await fs.readdir(tmpDir);
    if (remaining.length === 0) await fs.remove(tmpDir);
  } catch {
    // ignore
  }

  // Obsidian vault link path (from vault root).
  const vaultLink = `${TELEGRAM_FOLDER}/${ATTACHMENTS_FOLDER}/${fileName}`.replace(/\\/g, '/');
  return { kind: candidate.kind, vaultLink, absPath };
}

async function handleMessage(bot, msg) {
  const chatId = msg?.chat?.id;

  try {
    const text = getMessageText(msg);
    const candidates = collectFileCandidates(msg);
    const hasAnyContent = Boolean(text) || candidates.length > 0;

    if (!hasAnyContent) {
      if (canReply(msg)) {
        await bot.sendMessage(chatId, '⚠️ Nothing to save (empty or unsupported message).');
      }
      return;
    }

    if (await hasProcessed(STORAGE_FILE, msg)) {
      if (canReply(msg)) await bot.sendMessage(chatId, '✅ Saved');
      return;
    }

    const attachments = [];
    for (const candidate of candidates) {
      try {
        const a = await downloadToVault(bot, { msg, candidate });
        attachments.push(a);
      } catch (e) {
        // Keep saving the note even if attachment download fails.
        // eslint-disable-next-line no-console
        console.error('Failed to download attachment:', candidate?.kind, e);
      }
    }

    await writeTelegramNote({
      telegramDir: TELEGRAM_DIR,
      masterFilePath: MASTER_FILE,
      msg,
      text,
      attachments,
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

