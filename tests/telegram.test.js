import test from 'node:test';
import assert from 'node:assert/strict';
import { escapeTelegramHtml, formatContactMessage, formatAiLeadMessage, sendTelegramMessage } from '../lib/telegram.js';

test('escapeTelegramHtml prevents HTML injection', () => {
  assert.equal(escapeTelegramHtml('<script>alert("x")</script> & more'), '&lt;script&gt;alert("x")&lt;/script&gt; &amp; more');
});

test('formatContactMessage includes all required sections and escapes user fields', () => {
  const msg = formatContactMessage({
    leadId: 'RR-TEST-001',
    name: 'Aarav <CEO>',
    email: 'aarav@example.com',
    phone: '+91 9876543210',
    company: 'Acme Corp',
    url: 'https://acme.example',
    service: 'SEO',
    budget: '$1,500',
    msg: 'Looking for technical SEO & local SEO.',
    pageUrl: 'https://www.rubixrank.com/contact.html',
  });
  assert.match(msg, /NEW WEBSITE ENQUIRY/);
  assert.match(msg, /Aarav &lt;CEO&gt;/);
  assert.match(msg, /RR-TEST-001/);
  assert.match(msg, /Website Contact Form/);
});

test('formatAiLeadMessage includes priority, summary, and handles missing optional fields', () => {
  const msg = formatAiLeadMessage({
    leadId: 'RR-AI-002',
    name: 'Priya',
    email: 'priya@example.com',
    service: 'Website Development',
    requirements: 'Urgent quote for a WordPress redesign',
    summary: 'Customer asked about WordPress redesign and requested a quote.',
    preferredContact: 'Email',
    budget: '$1,000',
  });
  assert.match(msg, /NEW AI CHATBOT LEAD/);
  assert.match(msg, /Not provided/);
  assert.match(msg, /High/);
  assert.match(msg, /RR-AI-002/);
});

test('sendTelegramMessage handles missing credentials and mocked API failures gracefully', async () => {
  const prevToken = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;

  const missing = await sendTelegramMessage({ text: 'hello' });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, 'TELEGRAM_NOT_CONFIGURED');

  process.env.TELEGRAM_BOT_TOKEN = 'mock-token';
  process.env.TELEGRAM_CHAT_ID = '12345';

  const blocked = await sendTelegramMessage({
    text: 'hello',
    fetchImpl: async () => ({
      ok: false,
      status: 403,
      json: async () => ({ ok: false, description: 'Forbidden: bot was blocked by the user' }),
    }),
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'TELEGRAM_BOT_BLOCKED');

  const okRes = await sendTelegramMessage({
    text: 'hello',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, result: { message_id: 99 } }),
    }),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.messageId, 99);

  if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
  else process.env.TELEGRAM_BOT_TOKEN = prevToken;
  if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
  else process.env.TELEGRAM_CHAT_ID = prevChat;
});
