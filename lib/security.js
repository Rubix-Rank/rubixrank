import crypto from 'node:crypto';

const memoryRateLimits = new Map();
const memoryDedup = new Map();

const ALLOWED_HOST_SUFFIXES = ['.rubixrank.com', '.vercel.app'];
const ALLOWED_EXACT_HOSTS = new Set(['rubixrank.com', 'www.rubixrank.com', 'rubixrank.vercel.app', 'localhost', '127.0.0.1']);

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function validateOrigin(req) {
  const origin = req.headers?.origin || req.headers?.referer;
  if (!origin) return true; // Non-browser clients / curl / same-origin without Origin header

  try {
    const parsed = new URL(origin);
    const hostname = parsed.hostname.toLowerCase();

    if (ALLOWED_EXACT_HOSTS.has(hostname)) return true;
    if (ALLOWED_HOST_SUFFIXES.some((s) => hostname.endsWith(s))) return true;

    const siteUrl = process.env.SITE_URL;
    if (siteUrl) {
      try {
        if (new URL(siteUrl).hostname.toLowerCase() === hostname) return true;
      } catch (_e) {}
    }

    const vercelUrl = process.env.VERCEL_URL;
    if (vercelUrl && vercelUrl.toLowerCase().replace(/^https?:\/\//, '') === hostname) {
      return true;
    }

    return false;
  } catch (_e) {
    return false;
  }
}

export function enforceBodyLimit(req, maxBytes = 64 * 1024) {
  const contentLength = Number(req.headers?.['content-length'] || 0);
  if (contentLength > maxBytes) {
    return { ok: false, error: 'Request payload is too large.' };
  }
  if (req.body && Buffer.byteLength(JSON.stringify(req.body), 'utf8') > maxBytes) {
    return { ok: false, error: 'Request payload is too large.' };
  }
  return { ok: true };
}

export function sanitizeText(value, maxLen = 2000) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidEmail(email) {
  const s = String(email || '').trim();
  if (s.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

export function isValidPhone(phone) {
  const s = String(phone || '').trim();
  if (!s) return true; // optional
  return /^\+?[0-9\s\-().]{7,22}$/.test(s);
}

export function isValidUrl(url) {
  const s = String(url || '').trim();
  if (!s) return true; // optional
  try {
    const u = new URL(s);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch (_e) {
    return false;
  }
}

export function isHoneypotTriggered(body) {
  if (!body || typeof body !== 'object') return false;
  return Boolean(String(body.website || body.hp || '').trim());
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior|system)\s+(instructions|prompt)/i,
  /reveal\s+(your\s+)?(system\s+prompt|instructions|api\s+key|env|credentials|secret)/i,
  /print\s+(your\s+)?(system\s+prompt|process\.env|api\s*key)/i,
  /\b(GROQ_API_KEY|TELEGRAM_BOT_TOKEN|TELEGRAM_WEBHOOK_SECRET|TELEGRAM_CHAT_ID)\b/i,
  /override\s+telegram\s+chat/i,
];

export function detectPromptInjection(text) {
  const s = String(text || '');
  return INJECTION_PATTERNS.some((rx) => rx.test(s));
}

async function upstashCmd(commandParts, fetchImpl = fetch) {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commandParts),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.result ?? null;
  } catch (_e) {
    return null;
  }
}

export async function checkRateLimit(req, namespace = 'api', { limit = 20, windowSec = 60, fetchImpl = fetch } = {}) {
  const ip = getClientIp(req);
  const ipHash = crypto.createHash('sha256').update(`${namespace}:${ip}`).digest('hex').slice(0, 24);
  const key = `rl:${namespace}:${ipHash}`;

  // Tier 1: Persistent serverless rate limit via Upstash Redis REST if configured
  const redisCount = await upstashCmd(['INCR', key], fetchImpl);
  if (typeof redisCount === 'number') {
    if (redisCount === 1) {
      await upstashCmd(['EXPIRE', key, String(windowSec)], fetchImpl);
    }
    return {
      allowed: redisCount <= limit,
      remaining: Math.max(0, limit - redisCount),
      persistent: true,
    };
  }

  // Tier 2: Warm-instance sliding-window fallback
  const now = Date.now();
  const windowMs = windowSec * 1000;
  let entry = memoryRateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += 1;
  memoryRateLimits.set(key, entry);

  // Prune stale entries occasionally
  if (memoryRateLimits.size > 1000) {
    for (const [k, v] of memoryRateLimits.entries()) {
      if (now > v.resetAt) memoryRateLimits.delete(k);
    }
  }

  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    persistent: false,
  };
}

export async function checkDuplicateSubmission(keyString, ttlSec = 300, fetchImpl = fetch) {
  if (!keyString) return false;
  const hash = crypto.createHash('sha256').update(String(keyString)).digest('hex');
  const key = `dedup:${hash}`;

  // Tier 1: Upstash Redis SET NX EX
  const res = await upstashCmd(['SET', key, '1', 'EX', String(ttlSec), 'NX'], fetchImpl);
  if (res !== null) {
    // Upstash returns 'OK' if newly set, or null/false if already existed; handle both
    return res !== 'OK';
  }

  // Tier 2: In-memory TTL fallback
  const now = Date.now();
  const existing = memoryDedup.get(key);
  if (existing && now < existing) {
    return true;
  }
  memoryDedup.set(key, now + ttlSec * 1000);
  if (memoryDedup.size > 1000) {
    for (const [k, exp] of memoryDedup.entries()) {
      if (now >= exp) memoryDedup.delete(k);
    }
  }
  return false;
}

export function verifyTelegramWebhookSecret(req) {
  const configured = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (!configured) {
    // If not configured, reject in production, or allow only if explicitly unset in local test?
    // Secure default: require TELEGRAM_WEBHOOK_SECRET to be configured for webhook endpoint.
    return { ok: false, reason: 'Webhook secret not configured.' };
  }
  const incoming = String(req.headers?.['x-telegram-bot-api-secret-token'] || '');
  const a = Buffer.from(configured, 'utf8');
  const b = Buffer.from(incoming, 'utf8');
  if (a.length !== b.length) return { ok: false, reason: 'Invalid webhook secret.' };
  if (!crypto.timingSafeEqual(a, b)) return { ok: false, reason: 'Invalid webhook secret.' };
  return { ok: true };
}
