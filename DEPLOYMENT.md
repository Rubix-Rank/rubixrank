# RubixRank — Deployment & Configuration Guide

## 1. Create Your Telegram Bot (BotFather)
1. Open Telegram and search for `@BotFather`.
2. Send `/newbot` and follow the prompts:
   - Display name: e.g. `RubixRank AI Assistant`
   - Username (must end in `bot`): e.g. `RubixRankBot`
3. Copy the **HTTP API Token** (`TELEGRAM_BOT_TOKEN`).
4. Copy the **Bot Username** without `@` (`TELEGRAM_BOT_USERNAME`, e.g. `RubixRankBot`).
5. Optional: Send `/setcommands` to `@BotFather`, select your bot, and paste:
   ```text
   start - Welcome & overview
   services - Explore RubixRank services
   quote - Request a personalized quotation
   contact - Contact RubixRank team
   help - Show available commands
   ```

## 2. Get Your Telegram Chat ID (`TELEGRAM_CHAT_ID`)
- **For a private chat:**
  1. Open your new bot in Telegram and click **Start** (or send `Hello`).
  2. Visit `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates` in your browser.
  3. Find `"chat":{"id": 123456789}` — that number is your `TELEGRAM_CHAT_ID`.
- **For a private business group:**
  1. Add your bot to the group and send a message in the group.
  2. Visit `https://api.telegram.org/bot<YOUR_BOT_TOKEN>/getUpdates`.
  3. Copy the negative group ID (e.g. `-1001234567890`).

## 3. Get Your Groq API Key
1. Sign in to [console.groq.com](https://console.groq.com/).
2. Create an API key (`GROQ_API_KEY`).
3. Set `GROQ_MODEL=openai/gpt-oss-120b` (or any supported Groq chat model).

## 4. Configure Environment Variables in Vercel
In your Vercel Project → **Settings → Environment Variables**, add:

| Variable | Value |
| --- | --- |
| `GROQ_API_KEY` | Your Groq API key |
| `GROQ_MODEL` | `openai/gpt-oss-120b` |
| `TELEGRAM_BOT_TOKEN` | Your BotFather token |
| `TELEGRAM_CHAT_ID` | Your private/group Telegram chat ID |
| `TELEGRAM_BOT_USERNAME` | Your bot username without `@` |
| `TELEGRAM_WEBHOOK_SECRET` | A strong random secret string (e.g. 32+ chars) |
| `SITE_URL` | `https://www.rubixrank.com` |
| `UPSTASH_REDIS_REST_URL` | *(Optional)* Upstash Redis REST URL for persistent rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | *(Optional)* Upstash Redis REST token |

## 5. Deploy & Register Telegram Webhook
1. Push your repository to GitHub/GitLab/Bitbucket (`.env` is gitignored) and deploy via Vercel, or run `vercel --prod`.
2. Register your Telegram webhook (replace `<BOT_TOKEN>` and `<WEBHOOK_SECRET>`):
   ```bash
   curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{"url":"https://www.rubixrank.com/api/telegram/webhook","secret_token":"<WEBHOOK_SECRET>"}'
   ```
3. Verify webhook status:
   `https://api.telegram.org/bot<BOT_TOKEN>/getWebhookInfo`
