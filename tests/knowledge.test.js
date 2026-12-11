import test from 'node:test';
import assert from 'node:assert/strict';
import { loadKnowledgeBase, buildSystemPrompt } from '../lib/knowledge.js';

test('knowledge base loads all 6 verified JSON files', () => {
  const kb = loadKnowledgeBase();
  assert.equal(kb.company.name, 'RubixRank');
  assert.equal(kb.company.founder.name, 'Saraiya Parth');
  assert.ok(Array.isArray(kb.services.services) && kb.services.services.length >= 6);
  assert.equal(kb.pricing.publishedPackages, false);
  assert.equal(kb.portfolio.testimonialsPublished, false);
  assert.ok(kb.faq.general.length > 0 && kb.faq.seo.length > 0);
  assert.ok(kb.contact.officialLinks.founderLinkedIn.includes('parth-saraiya-seo-expert'));
});

test('system prompt enforces multilingual support and no-fabrication rules', () => {
  const prompt = buildSystemPrompt({ channel: 'web' });
  assert.match(prompt, /English, Hindi and Gujarati/);
  assert.match(prompt, /Never invent information/);
  assert.match(prompt, /VERIFIED RUBIXRANK KNOWLEDGE BASE/);
});
