const path = require('path');
const fs = require('fs-extra');

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatTimestampForFilename(date) {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  return `${yyyy}-${mm}-${dd}-${hh}${min}`;
}

function sanitizeForYaml(value) {
  if (value == null) return '';
  return String(value).replace(/\r?\n/g, ' ').trim();
}

function getMessageText(msg) {
  const text = msg?.text ?? msg?.caption ?? '';
  if (typeof text !== 'string') return '';
  return text.trim();
}

function isEmbeddableInObsidian(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  return ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.pdf', '.mp3', '.wav', '.ogg', '.m4a', '.mp4', '.mov', '.webm'].includes(ext);
}

function buildAttachmentSection(attachments) {
  if (!attachments?.length) return '';

  const lines = [];
  lines.push('## Attachments');
  lines.push('');

  for (const a of attachments) {
    if (!a?.vaultLink) continue;
    const link = a.vaultLink;
    if (a.kind === 'photo' || a.kind === 'pdf' || isEmbeddableInObsidian(link)) {
      lines.push(`![[${link}]]`);
    } else {
      lines.push(`[[${link}]]`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

function buildNoteMarkdown({ msg, text, attachments }) {
  const date = msg?.date ? new Date(msg.date * 1000) : new Date();
  const from = msg?.from;
  const chat = msg?.chat;
  const forwardFrom = msg?.forward_from;
  const forwardChat = msg?.forward_from_chat;
  const forwardDate = msg?.forward_date ? new Date(msg.forward_date * 1000) : null;

  const lines = [];
  lines.push('---');
  lines.push(`source: telegram`);
  lines.push(`created: ${date.toISOString()}`);
  lines.push(`chat_id: ${sanitizeForYaml(chat?.id)}`);
  lines.push(`chat_type: ${sanitizeForYaml(chat?.type)}`);
  lines.push(`chat_title: ${sanitizeForYaml(chat?.title || chat?.username || '')}`);
  lines.push(`message_id: ${sanitizeForYaml(msg?.message_id)}`);
  lines.push(`from_id: ${sanitizeForYaml(from?.id)}`);
  lines.push(`from_name: ${sanitizeForYaml([from?.first_name, from?.last_name].filter(Boolean).join(' '))}`);
  lines.push(`from_username: ${sanitizeForYaml(from?.username)}`);
  if (forwardFrom || forwardChat) {
    lines.push(`forwarded: true`);
    lines.push(`forward_from_id: ${sanitizeForYaml(forwardFrom?.id || forwardChat?.id)}`);
    lines.push(`forward_from_name: ${sanitizeForYaml(forwardFrom?.first_name || forwardChat?.title || '')}`);
    lines.push(`forward_from_username: ${sanitizeForYaml(forwardFrom?.username || forwardChat?.username || '')}`);
    if (forwardDate) lines.push(`forward_date: ${forwardDate.toISOString()}`);
  }
  if (attachments?.length) {
    lines.push(`has_attachments: true`);
    lines.push(`attachments_count: ${attachments.length}`);
  }
  lines.push('---');
  lines.push('');
  if (text) lines.push(text);
  lines.push('');

  const attachmentSection = buildAttachmentSection(attachments);
  if (attachmentSection) lines.push(attachmentSection);

  return lines.join('\n');
}

async function ensureMasterFile(masterFilePath) {
  await fs.ensureDir(path.dirname(masterFilePath));
  const exists = await fs.pathExists(masterFilePath);
  if (!exists) {
    await fs.writeFile(masterFilePath, '# Telegram notes\n\n', 'utf8');
  }
}

async function prependTransclusion(masterFilePath, noteFilename) {
  await ensureMasterFile(masterFilePath);
  const existing = await fs.readFile(masterFilePath, 'utf8');

  const headerMatch = existing.match(/^# .*\r?\n\r?\n/);
  const header = headerMatch ? headerMatch[0] : '# Telegram notes\n\n';
  const rest = headerMatch ? existing.slice(header.length) : existing;

  const line = `![[${noteFilename}]]\n`;

  // Avoid duplicating the transclusion line if it already exists.
  if (rest.includes(line) || existing.includes(line)) return;

  const updated = header + line + rest;
  await fs.writeFile(masterFilePath, updated, 'utf8');
}

async function writeTelegramNote({ telegramDir, masterFilePath, msg, text, attachments }) {
  await fs.ensureDir(telegramDir);

  const date = msg?.date ? new Date(msg.date * 1000) : new Date();
  const base = formatTimestampForFilename(date);

  let filename = `${base}.md`;
  let fullPath = path.join(telegramDir, filename);

  // Handle collisions (multiple messages within same minute).
  if (await fs.pathExists(fullPath)) {
    for (let i = 2; i < 1000; i++) {
      filename = `${base}-${i}.md`;
      fullPath = path.join(telegramDir, filename);
      if (!(await fs.pathExists(fullPath))) break;
    }
  }

  const md = buildNoteMarkdown({ msg, text, attachments });
  await fs.writeFile(fullPath, md, 'utf8');

  await prependTransclusion(masterFilePath, filename);

  return { filename, fullPath };
}

module.exports = {
  getMessageText,
  writeTelegramNote,
};

