import { formatTimestamp, generateLeadId, classifyPriority } from './lead.js';

export function escapeTelegramHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function valOrDefault(value, fallback = 'Not provided') {
  const s = String(value ?? '').trim();
  return s ? escapeTelegramHtml(s) : fallback;
}

export function formatContactMessage(data) {
  const leadId = data.leadId || generateLeadId();
  const { date, time } = formatTimestamp();

  return `🚀 <b>NEW WEBSITE ENQUIRY</b>

━━━━━━━━━━━━━━━━━━━━

🏢 <b>RUBIXRANK</b>

👤 <b>Name:</b> ${valOrDefault(data.name)}
📧 <b>Email:</b> ${valOrDefault(data.email)}
📱 <b>Phone:</b> ${valOrDefault(data.phone)}
🏢 <b>Company:</b> ${valOrDefault(data.company)}
🌐 <b>Website:</b> ${valOrDefault(data.url)}

🎯 <b>Interested Service:</b>
${valOrDefault(data.service)}

💰 <b>Estimated Budget:</b>
${valOrDefault(data.budget)}

📝 <b>Customer Message:</b>
${valOrDefault(data.msg)}

━━━━━━━━━━━━━━━━━━━━

📍 <b>Source:</b> ${valOrDefault(data.source, 'Website Contact Form')}
🔗 <b>Page:</b> ${valOrDefault(data.pageUrl)}
📅 <b>Date:</b> ${escapeTelegramHtml(date)}
⏰ <b>Time:</b> ${escapeTelegramHtml(time)}
🆔 <b>Lead ID:</b> <code>${escapeTelegramHtml(leadId)}</code>

━━━━━━━━━━━━━━━━━━━━

⚡ New potential client for RubixRank`;
}

export function formatAiLeadMessage(data) {
  const leadId = data.leadId || generateLeadId();
  const { date, time } = formatTimestamp();
  const priority = classifyPriority(data);

  return `🤖 <b>NEW AI CHATBOT LEAD</b>

━━━━━━━━━━━━━━━━━━━━

🏢 <b>RUBIXRANK AI ASSISTANT</b>

👤 <b>Name:</b> ${valOrDefault(data.name)}
📧 <b>Email:</b> ${valOrDefault(data.email)}
📱 <b>Phone:</b> ${valOrDefault(data.phone)}
🏢 <b>Business:</b> ${valOrDefault(data.company)}
🌐 <b>Website:</b> ${valOrDefault(data.website)}

🎯 <b>Interested Service:</b>
${valOrDefault(data.service)}

💰 <b>Budget:</b>
${valOrDefault(data.budget)}

📋 <b>Project Requirements:</b>
${valOrDefault(data.requirements)}

🧠 <b>AI Conversation Summary:</b>
${valOrDefault(data.summary)}

📞 <b>Preferred Contact Method:</b>
${valOrDefault(data.preferredContact)}

🔥 <b>Lead Priority:</b>
${escapeTelegramHtml(priority)}

━━━━━━━━━━━━━━━━━━━━

📍 <b>Source:</b> ${valOrDefault(data.source, 'RubixRank AI Chatbot')}
📅 <b>Date:</b> ${escapeTelegramHtml(date)}
⏰ <b>Time:</b> ${escapeTelegramHtml(time)}
🆔 <b>Lead ID:</b> <code>${escapeTelegramHtml(leadId)}</code>

━━━━━━━━━━━━━━━━━━━━

⚡ Follow up with this customer`;
}

export async function sendTelegramMessage({
  text,
  chatId = process.env.TELEGRAM_CHAT_ID,
  parseMode = 'HTML',
  fetchImpl = fetch,
}) {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const targetChatId = String(chatId || '').trim();

  if (!token) {
    return { ok: false, code: 'TELEGRAM_NOT_CONFIGURED', error: 'Telegram bot token is not configured.' };
  }
  if (!targetChatId) {
    return { ok: false, code: 'TELEGRAM_CHAT_NOT_CONFIGURED', error: 'Telegram chat ID is not configured.' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: targetChatId,
        text,
        parse_mode: parseMode,
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const desc = data.description || `HTTP ${res.status}`;
      const isBlocked = /blocked|chat not found|user is deactivated/i.test(desc);
      return {
        ok: false,
        code: isBlocked ? 'TELEGRAM_BOT_BLOCKED' : 'TELEGRAM_API_ERROR',
        error: `Telegram delivery failed: ${desc}`,
      };
    }

    return { ok: true, messageId: data.result?.message_id || null };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      code: isTimeout ? 'TELEGRAM_TIMEOUT' : 'TELEGRAM_NETWORK_ERROR',
      error: isTimeout ? 'Telegram API request timed out.' : 'Unable to reach Telegram API.',
    };
  } finally {
    clearTimeout(timeout);
  }
}
