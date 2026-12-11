import { buildSystemPrompt } from '../../lib/knowledge.js';
import { generateChatReply } from '../../lib/groq.js';
import {
  sanitizeText,
  detectPromptInjection,
  verifyTelegramWebhookSecret,
  checkDuplicateSubmission,
} from '../../lib/security.js';
import { escapeTelegramHtml, formatAiLeadMessage, sendTelegramMessage } from '../../lib/telegram.js';
import { generateLeadId } from '../../lib/lead.js';

const COMMAND_RESPONSES = {
  '/start': `👋 <b>Welcome to RubixRank!</b>

I'm the official RubixRank AI Assistant. We help businesses in the USA, India, and worldwide with:
• Search Engine Optimization (SEO)
• Digital Marketing (Google &amp; Meta Ads)
• Website &amp; App Development
• White-Label Agency Partnerships

Ask me anything about our services, or use:
/services — Explore what we offer
/quote — Request a personalized quotation
/contact — Reach the RubixRank team
/help — Show commands`,

  '/help': `ℹ️ <b>RubixRank Bot Commands</b>

/start — Welcome &amp; overview
/services — List RubixRank services
/quote — Request a quotation or consultation
/contact — Contact details &amp; website links
/help — Show this help menu

You can also just type your question in English, Hindi, or Gujarati!`,

  '/services': `🚀 <b>RubixRank Services</b>

1. <b>SEO Services</b> — Technical SEO, On-Page, Off-Page, Local SEO &amp; eCommerce SEO
2. <b>Digital Marketing</b> — Google Ads, Meta Ads, Social Media &amp; Content Marketing
3. <b>Website Development</b> — Business websites, WordPress, eCommerce, Redesigns &amp; Custom Dev
4. <b>App Development</b> — Custom web &amp; mobile application experiences
5. <b>White-Label Partnerships</b> — Fulfillment for agencies, freelancers &amp; consultants

Use /quote to request a tailored plan or visit https://www.rubixrank.com/services.html`,

  '/contact': `📬 <b>Connect with RubixRank</b>

• Website Contact Form: https://www.rubixrank.com/contact.html
• Founder LinkedIn: https://www.linkedin.com/in/parth-saraiya-seo-expert
• Markets Served: United States &amp; India (and global enquiries)

Or send /quote followed by your name, email/phone, website, and goals right here!`,
};

export function createTelegramWebhookHandler({
  chatFn = generateChatReply,
  sendTelegram = sendTelegramMessage,
  verifySecret = verifyTelegramWebhookSecret,
  dedupChecker = checkDuplicateSubmission,
} = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, error: 'Method not allowed.' });
    }

    const secretCheck = verifySecret(req);
    if (!secretCheck.ok) {
      return res.status(401).json({ ok: false, error: 'Unauthorized webhook request.' });
    }

    const update = req.body && typeof req.body === 'object' ? req.body : {};
    if (update.update_id !== undefined) {
      const isDup = await dedupChecker(`tg_update:${update.update_id}`, 600);
      if (isDup) {
        return res.status(200).json({ ok: true, duplicate: true });
      }
    }

    const message = update.message || update.edited_message;
    if (!message || !message.chat || !message.text) {
      return res.status(200).json({ ok: true, ignored: true });
    }

    // Prevent bot-to-bot loops
    if (message.from?.is_bot) {
      return res.status(200).json({ ok: true, ignored: 'bot_message' });
    }

    const customerChatId = String(message.chat.id);
    const adminChatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
    const rawText = sanitizeText(message.text, 2000);
    const cmd = rawText.split(/\s+/)[0].toLowerCase().split('@')[0];

    // Keep customer conversations separate from private admin notification chat
    if (adminChatId && customerChatId === adminChatId && !COMMAND_RESPONSES[cmd]) {
      return res.status(200).json({ ok: true, ignored: 'admin_chat' });
    }

    if (COMMAND_RESPONSES[cmd]) {
      await sendTelegram({ chatId: customerChatId, text: COMMAND_RESPONSES[cmd], parseMode: 'HTML' });
      return res.status(200).json({ ok: true, command: cmd });
    }

    if (cmd === '/quote') {
      const details = rawText.slice(6).trim();
      if (!details) {
        const promptText = `📋 <b>Request a RubixRank Quotation</b>

To send your project enquiry directly to our team, reply with:
<code>/quote Name | Email or Phone | Website | Service | Your Goals</code>

Or visit: https://www.rubixrank.com/contact.html`;
        await sendTelegram({ chatId: customerChatId, text: promptText, parseMode: 'HTML' });
        return res.status(200).json({ ok: true, command: '/quote' });
      }

      const parts = details.split('|').map((p) => p.trim());
      const senderName = parts[0] || [message.from?.first_name, message.from?.last_name].filter(Boolean).join(' ') || 'Telegram User';
      const contactInfo = parts[1] || (message.from?.username ? `@${message.from.username}` : 'Via Telegram');
      const website = parts[2] || '';
      const service = parts[3] || 'General Enquiry';
      const requirements = parts.slice(4).join(' | ') || details;

      const leadId = generateLeadId();
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactInfo);
      const adminMsg = formatAiLeadMessage({
        leadId,
        name: senderName,
        email: isEmail ? contactInfo : '',
        phone: !isEmail ? contactInfo : '',
        website,
        service,
        requirements,
        summary: `Customer submitted /quote via RubixRank Telegram Bot (@${message.from?.username || 'unknown'}).`,
        preferredContact: 'Telegram',
        source: 'RubixRank Telegram Bot',
      });

      const delivered = await sendTelegram({ text: adminMsg, parseMode: 'HTML' });
      const replyText = delivered.ok
        ? `✅ Thank you! Your enquiry (Ref: <code>${escapeTelegramHtml(leadId)}</code>) has been forwarded to the RubixRank team.`
        : `⚠️ Sorry, we could not forward your enquiry right now. Please submit it at https://www.rubixrank.com/contact.html`;

      await sendTelegram({ chatId: customerChatId, text: replyText, parseMode: 'HTML' });
      return res.status(200).json({ ok: true, leadSubmitted: delivered.ok });
    }

    if (detectPromptInjection(rawText)) {
      await sendTelegram({
        chatId: customerChatId,
        text: escapeTelegramHtml(
          "I'm here to help with RubixRank's SEO, digital marketing, web/app development, and white-label services. How can I assist your business today?"
        ),
        parseMode: 'HTML',
      });
      return res.status(200).json({ ok: true, guarded: true });
    }

    const aiRes = await chatFn({
      messages: [
        { role: 'system', content: buildSystemPrompt({ channel: 'telegram' }) },
        { role: 'user', content: rawText },
      ],
    });

    const reply = aiRes.ok
      ? escapeTelegramHtml(aiRes.content)
      : escapeTelegramHtml('Our AI assistant is temporarily busy. Please use /contact or visit https://www.rubixrank.com/contact.html to reach our team.');

    await sendTelegram({ chatId: customerChatId, text: reply, parseMode: 'HTML' });
    return res.status(200).json({ ok: true });
  };
}

export default createTelegramWebhookHandler();
