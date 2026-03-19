const fs = require('fs-extra');

async function loadStorage(storagePath) {
  try {
    const exists = await fs.pathExists(storagePath);
    if (!exists) return { processed: {} };
    const data = await fs.readJson(storagePath);
    if (!data || typeof data !== 'object') return { processed: {} };
    if (!data.processed || typeof data.processed !== 'object') return { processed: {} };
    return data;
  } catch {
    return { processed: {} };
  }
}

async function saveStorage(storagePath, data) {
  await fs.writeJson(storagePath, data, { spaces: 2 });
}

function makeMessageKey(msg) {
  const chatId = msg?.chat?.id;
  const messageId = msg?.message_id;
  if (chatId == null || messageId == null) return null;
  return `${chatId}:${messageId}`;
}

async function hasProcessed(storagePath, msg) {
  const key = makeMessageKey(msg);
  if (!key) return false;
  const data = await loadStorage(storagePath);
  return Boolean(data.processed[key]);
}

async function markProcessed(storagePath, msg) {
  const key = makeMessageKey(msg);
  if (!key) return;
  const data = await loadStorage(storagePath);
  data.processed[key] = {
    at: new Date().toISOString(),
  };
  await saveStorage(storagePath, data);
}

module.exports = {
  hasProcessed,
  markProcessed,
  makeMessageKey,
};

