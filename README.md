# Telegram → Obsidian pipeline

## Install

```bash
npm install node-telegram-bot-api fs-extra
```

## Configure

Set your bot token:

- **PowerShell**

```powershell
$env:TELEGRAM_BOT_TOKEN="YOUR_TOKEN_HERE"
node bot.js
```

Optional: point at an existing Obsidian vault:

```powershell
$env:OBSIDIAN_VAULT_PATH="C:\path\to\your\vault"
node bot.js
```

## Output

- Notes are written to `vault/telegram/` (or `$env:OBSIDIAN_VAULT_PATH/telegram/`)
- Master file: `vault/telegram/all-notes.md` (newest transclusion at top)
- Deduplication: `storage.json` in the project root

