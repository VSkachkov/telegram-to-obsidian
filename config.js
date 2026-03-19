const path = require('path');

// Required: set TELEGRAM_BOT_TOKEN in your environment.
// Optional: set OBSIDIAN_VAULT_PATH; defaults to ./vault (within this project).

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const VAULT_PATH = process.env.OBSIDIAN_VAULT_PATH
  ? path.resolve(process.env.OBSIDIAN_VAULT_PATH)
  : path.resolve(__dirname, 'vault');

const TELEGRAM_FOLDER = 'telegram';
const TELEGRAM_DIR = path.join(VAULT_PATH, TELEGRAM_FOLDER);
const ATTACHMENTS_FOLDER = '_attachments';
const ATTACHMENTS_DIR = path.join(TELEGRAM_DIR, ATTACHMENTS_FOLDER);
const MASTER_FILE = path.join(TELEGRAM_DIR, 'all-notes.md');
const STORAGE_FILE = path.resolve(__dirname, 'storage.json');

module.exports = {
  BOT_TOKEN,
  VAULT_PATH,
  TELEGRAM_FOLDER,
  TELEGRAM_DIR,
  ATTACHMENTS_FOLDER,
  ATTACHMENTS_DIR,
  MASTER_FILE,
  STORAGE_FILE,
};

