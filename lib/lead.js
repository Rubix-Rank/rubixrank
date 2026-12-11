import crypto from 'node:crypto';

export function generateLeadId() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RR-${y}${m}${d}-${rand}`;
}

export function formatTimestamp(date = new Date()) {
  const formattedDate = date.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
  const formattedTime = date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }) + ' IST';
  return { date: formattedDate, time: formattedTime };
}

/**
 * Classifies lead priority strictly from explicit customer intent and provided details.
 */
export function classifyPriority(lead = {}) {
  const providedPriority = String(lead.priority || '').trim();
  if (['High', 'Medium', 'Low'].includes(providedPriority)) {
    return providedPriority;
  }

  const hasBudget = Boolean(lead.budget && !/prefer to discuss|not provided|unknown/i.test(lead.budget));
  const hasPhone = Boolean(lead.phone && lead.phone.trim().length >= 7);
  const hasWebsite = Boolean(lead.website && lead.website.trim().length > 4);
  const reqText = String(lead.requirements || '').toLowerCase();
  const urgentIntent = /\b(urgent|asap|immediately|quote|quotation|ready to start|hire|call me|callback)\b/.test(reqText);

  if (urgentIntent && (hasBudget || hasPhone)) return 'High';
  if (hasPhone || hasWebsite || hasBudget) return 'Medium';
  if (lead.email || lead.name) return 'Low';
  return 'Unclassified';
}
