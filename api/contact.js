import {
  validateOrigin,
  enforceBodyLimit,
  sanitizeText,
  isValidEmail,
  isValidPhone,
  isValidUrl,
  isHoneypotTriggered,
  checkRateLimit,
  checkDuplicateSubmission,
} from '../lib/security.js';
import { generateLeadId } from '../lib/lead.js';
import { formatContactMessage, sendTelegramMessage } from '../lib/telegram.js';

export function createContactHandler({
  sendTelegram = sendTelegramMessage,
  rateLimiter = checkRateLimit,
  dedupChecker = checkDuplicateSubmission,
} = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, error: 'Method not allowed.' });
    }
    if (!validateOrigin(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden origin.' });
    }

    const sizeCheck = enforceBodyLimit(req, 64 * 1024);
    if (!sizeCheck.ok) {
      return res.status(413).json({ ok: false, error: sizeCheck.error });
    }

    const rl = await rateLimiter(req, 'contact', { limit: 10, windowSec: 60 });
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: 'Too many submissions. Please wait a minute before trying again.',
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};

    // Silent drop for honeypot spam
    if (isHoneypotTriggered(body)) {
      return res.status(200).json({ ok: true, leadId: 'RR-FILTERED' });
    }

    const name = sanitizeText(body.name, 120);
    const email = sanitizeText(body.email, 254);
    const phone = sanitizeText(body.phone, 32);
    const company = sanitizeText(body.company, 140);
    const url = sanitizeText(body.url, 300);
    const service = sanitizeText(body.service, 100);
    const budget = sanitizeText(body.budget, 100);
    const msg = sanitizeText(body.msg, 2500);
    const pageUrl = sanitizeText(body.pageUrl, 300);
    const submissionId = sanitizeText(body.submissionId, 80);

    if (name.length < 2) {
      return res.status(400).json({ ok: false, error: 'Please enter your full name.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid phone number.' });
    }
    if (!isValidUrl(url)) {
      return res.status(400).json({ ok: false, error: 'Please enter a valid website URL (http:// or https://).' });
    }
    if (msg.length < 10) {
      return res.status(400).json({ ok: false, error: 'Please share a few details about your goals (at least 10 characters).' });
    }

    const dedupKey = submissionId ? `contact:${submissionId}` : `contact:${email.toLowerCase()}:${service}:${msg.slice(0, 80)}`;
    const isDuplicate = await dedupChecker(dedupKey, 300);
    if (isDuplicate) {
      return res.status(409).json({
        ok: false,
        error: 'This enquiry was already submitted. Our team will be in touch soon.',
      });
    }

    const leadId = generateLeadId();
    const formatted = formatContactMessage({
      leadId,
      name,
      email,
      phone,
      company,
      url,
      service,
      budget,
      msg,
      pageUrl,
      source: 'Website Contact Form',
    });

    const tgResult = await sendTelegram({ text: formatted, parseMode: 'HTML' });
    if (!tgResult.ok) {
      return res.status(502).json({
        ok: false,
        code: tgResult.code,
        error: 'We could not deliver your enquiry right now. Your details are preserved—please retry or reach us via LinkedIn or Telegram.',
      });
    }

    return res.status(200).json({ ok: true, leadId });
  };
}

export default createContactHandler();
