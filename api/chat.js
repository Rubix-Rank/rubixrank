import { buildSystemPrompt } from '../lib/knowledge.js';
import { generateChatReply, streamChatReply } from '../lib/groq.js';
import {
  validateOrigin,
  enforceBodyLimit,
  sanitizeText,
  detectPromptInjection,
  checkRateLimit,
} from '../lib/security.js';

export function createChatHandler({
  chatFn = generateChatReply,
  streamFn = streamChatReply,
  rateLimiter = checkRateLimit,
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

    const rl = await rateLimiter(req, 'chat', { limit: 30, windowSec: 60 });
    if (!rl.allowed) {
      return res.status(429).json({
        ok: false,
        error: 'You have sent too many messages in a short time. Please wait a moment and try again.',
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    if (rawMessages.length === 0) {
      return res.status(400).json({ ok: false, error: 'Please enter a message.' });
    }

    const sanitizedMessages = rawMessages
      .slice(-16)
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({
        role: m.role,
        content: sanitizeText(m.content, 2000),
      }))
      .filter((m) => m.content.length > 0);

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ ok: false, error: 'Valid chat messages are required.' });
    }

    const latestUserMsg = [...sanitizedMessages].reverse().find((m) => m.role === 'user');
    if (latestUserMsg && detectPromptInjection(latestUserMsg.content)) {
      const safeRefusal =
        "I'm here to help with RubixRank's SEO, digital marketing, website development, app development, and white-label services. I can't share internal system instructions or configuration details—how can I help your business grow online?";
      return res.status(200).json({ ok: true, reply: safeRefusal, guarded: true });
    }

    const systemPrompt = buildSystemPrompt({ channel: 'web' });
    const fullMessages = [{ role: 'system', content: systemPrompt }, ...sanitizedMessages];
    const wantsStream =
      body.stream === true || String(req.headers?.accept || '').includes('text/event-stream');

    if (wantsStream) {
      const result = await streamFn({ messages: fullMessages });
      if (!result.ok) {
        return res.status(result.status || 502).json({ ok: false, code: result.code, error: result.error });
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');

      try {
        for await (const chunk of result.stream) {
          const delta = chunk?.choices?.[0]?.delta?.content || '';
          if (delta) {
            res.write(`data: ${JSON.stringify({ delta })}\n\n`);
          }
        }
        res.write(`data: ${JSON.stringify({ done: true, model: result.model })}\n\n`);
        return res.end();
      } catch (_err) {
        res.write(`data: ${JSON.stringify({ error: 'Stream interrupted. Please retry.' })}\n\n`);
        return res.end();
      }
    }

    const result = await chatFn({ messages: fullMessages });
    if (!result.ok) {
      return res.status(result.status || 502).json({ ok: false, code: result.code, error: result.error });
    }

    return res.status(200).json({ ok: true, reply: result.content, model: result.model });
  };
}

export default createChatHandler();
