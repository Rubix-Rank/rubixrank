import {
  validateOrigin,
  enforceBodyLimit,
  sanitizeText,
  isValidEmail,
  isValidPhone,
  isValidUrl,
  checkRateLimit,
  checkDuplicateSubmission,
} from '../lib/security.js';
import { generateLeadId } from '../lib/lead.js';
import { formatAiLeadMessage, sendTelegramMessage } from '../lib/telegram.js';

export function createLeadHandler({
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

    const rl = await rateLimiter(req, 'lead', { limit: 10, windowSec: 60 });
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: 'Too many lead submissions. Please wait a minute before trying again.',
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.consent !== true) {
      return res.status(400).json({
        ok: false,
        error: 'Explicit customer consent is required before sending your enquiry to our team.',
      });
    }

    const name = sanitizeText(body.name, 120);
    const email = sanitizeText(body.email, 254);
    const phone = sanitizeText(body.phone, 32);
    const company = sanitizeText(body.company, 140);
    const website = sanitizeText(body.website, 300);
    const service = sanitizeText(body.service, 120);
    const budget = sanitizeText(body.budget, 100);
    const requirements = sanitizeText(body.requirements, 2000);
    const summary = sanitizeText(body.summary, 1500);
    const preferredContact = sanitizeText(body.preferredContact, 80);
    const submissionId = sanitizeText(body.submissionId, 80);

    if (name.length < 2) {
      return res.status(400).json({ ok: false, error: 'Please provide your full name.' });
    }
    if (!email && !phone) {
      return res.status(400).json({ ok: false, error: 'Please provide either an email address or phone number.' });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
    }
    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({ ok: false, error: 'Please provide a valid phone number with country code.' });
    }
    if (website && !isValidUrl(website)) {
      return res.status(400).json({ ok: false, error: 'Please provide a valid website URL starting with http:// or https://.' });
    }

    const dedupKey = submissionId ? `lead:${submissionId}` : `lead:${(email || phone).toLowerCase()}:${service}:${requirements.slice(0, 60)}`;
    const isDuplicate = await dedupChecker(dedupKey, 300);
    if (isDuplicate) {
      return res.status(409).json({
        ok: false,
        error: 'This enquiry has already been sent to the RubixRank team.',
      });
    }

    const leadId = generateLeadId();
    const formatted = formatAiLeadMessage({
      leadId,
      name,
      email,
      phone,
      company,
      website,
      service,
      budget,
      requirements,
      summary,
      preferredContact,
      source: 'RubixRank AI Chatbot',
    });

    const tgResult = await sendTelegram({ text: formatted, parseMode: 'HTML' });
    if (!tgResult.ok) {
      return res.status(502).json({
        ok: false,
        code: tgResult.code,
        error: 'Could not deliver your enquiry to Telegram right now. Please retry or use our Contact Us page.',
      });
    }

    return res.status(200).json({ ok: true, leadId });
  };
}

export default createLeadHandler();
