export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const rawUsername = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();
  const telegramBotUsername = /^[A-Za-z0-9_]{3,64}$/.test(rawUsername) ? rawUsername : '';
  const siteUrl = (process.env.SITE_URL || 'https://www.rubixrank.com').trim();

  res.setHeader('Cache-Control', 'public, max-age=60');
  return res.status(200).json({
    ok: true,
    telegramBotUsername,
    siteUrl,
  });
}
