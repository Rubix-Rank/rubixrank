import Groq from 'groq-sdk';

const DEFAULT_MODEL = 'openai/gpt-oss-120b';

export function getGroqModel() {
  return (process.env.GROQ_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL;
}

export function createGroqClient() {
  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return null;
  }
  return new Groq({ apiKey, timeout: 25000 });
}

export function mapGroqError(err) {
  const status = err?.status || err?.statusCode || 500;
  if (status === 401 || status === 403) {
    return { status: 503, code: 'AI_AUTH_ERROR', error: 'AI assistant is temporarily unavailable due to configuration. Please use our Contact form or Telegram.' };
  }
  if (status === 429) {
    return { status: 429, code: 'AI_RATE_LIMIT', error: 'Our AI assistant is experiencing high demand right now. Please wait a moment and try again, or submit your enquiry on the Contact page.' };
  }
  if (err?.name === 'AbortError' || /timeout/i.test(err?.message || '')) {
    return { status: 504, code: 'AI_TIMEOUT', error: 'The AI assistant took too long to respond. Please retry or reach us via the Contact page.' };
  }
  return { status: 502, code: 'AI_UNAVAILABLE', error: 'AI assistant is temporarily unavailable. Please try again or use our Contact page.' };
}

export async function generateChatReply({ messages, temperature = 0.4, maxTokens = 900, client = createGroqClient() }) {
  if (!client) {
    return {
      ok: false,
      status: 503,
      code: 'AI_NOT_CONFIGURED',
      error: 'AI assistant is not configured yet. Please use our Contact page to reach the RubixRank team.',
    };
  }

  try {
    const completion = await client.chat.completions.create({
      model: getGroqModel(),
      messages,
      temperature,
      max_tokens: maxTokens,
    });
    const content = completion?.choices?.[0]?.message?.content?.trim() || '';
    if (!content) {
      return { ok: false, status: 502, code: 'AI_EMPTY_RESPONSE', error: 'No response generated. Please try again.' };
    }
    return { ok: true, content, model: getGroqModel() };
  } catch (err) {
    return { ok: false, ...mapGroqError(err) };
  }
}

export async function streamChatReply({ messages, temperature = 0.4, maxTokens = 900, client = createGroqClient() }) {
  if (!client) {
    return {
      ok: false,
      status: 503,
      code: 'AI_NOT_CONFIGURED',
      error: 'AI assistant is not configured yet. Please use our Contact page to reach the RubixRank team.',
    };
  }

  try {
    const stream = await client.chat.completions.create({
      model: getGroqModel(),
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: true,
    });
    return { ok: true, stream, model: getGroqModel() };
  } catch (err) {
    return { ok: false, ...mapGroqError(err) };
  }
}
