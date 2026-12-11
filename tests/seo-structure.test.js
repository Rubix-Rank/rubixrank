import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const PAGES = [
  'index.html',
  'seo.html',
  'local-seo.html',
  'digital-marketing.html',
  'lead-generation.html',
  'website-development.html',
  'app-development.html',
  'paid-ads.html',
  'cro.html',
  'ui-ux-design.html',
  'website-care.html',
  'white-label.html',
  'custom-crm.html',
  'ai-chatbot-automation.html',
  'custom-erp-portals.html',
  'ecommerce-growth.html',
  'startup-growth.html',
  'services.html',
  'about.html',
  'case-studies.html',
  'contact.html',
  '404.html',
];

test('all multi-page HTML files exist with proper SEO tags and no leaked secrets or YOURDOMAIN placeholders', () => {
  for (const file of PAGES) {
    assert.ok(fs.existsSync(file), `${file} must exist`);
    const html = fs.readFileSync(file, 'utf8');
    assert.equal(html.includes('YOURDOMAIN.com'), false, `${file} must not contain YOURDOMAIN.com`);
    assert.equal(html.includes('GROQ_API_KEY'), false, `${file} must not reference GROQ_API_KEY`);
    assert.equal(html.includes('TELEGRAM_BOT_TOKEN'), false, `${file} must not reference TELEGRAM_BOT_TOKEN`);
    assert.ok(html.includes('<link rel="canonical"'), `${file} must have canonical link`);
    assert.ok(html.includes('application/ld+json'), `${file} must have JSON-LD`);
    assert.ok(html.includes('/assets/js/chatbot.js'), `${file} must include chatbot.js`);
  }
});

test('sitemap.xml, robots.txt, .env.example, and .gitignore exist and are valid', () => {
  const sitemap = fs.readFileSync('sitemap.xml', 'utf8');
  assert.match(sitemap, /https:\/\/www\.rubixrank\.com\/seo\.html/);
  const robots = fs.readFileSync('robots.txt', 'utf8');
  assert.match(robots, /Sitemap: https:\/\/www\.rubixrank\.com\/sitemap\.xml/);
  const gitignore = fs.readFileSync('.gitignore', 'utf8');
  assert.match(gitignore, /^\.env$/m);
  const envEx = fs.readFileSync('.env.example', 'utf8');
  assert.match(envEx, /GROQ_API_KEY=/);
  assert.match(envEx, /TELEGRAM_BOT_TOKEN=/);
});
