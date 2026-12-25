#!/usr/bin/env node
/**
 * GEO Technical Readiness CLI: checks robots.txt AI crawler access (9 major AI bots)
 * and /llms.txt availability for any domain.
 * Live 4-engine AI visibility & citation gap tracking: https://aivistrack.com/
 */

const AI_BOTS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'ClaudeBot',
  'anthropic-ai',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
];

async function safeFetch(url) {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } catch (err) {
    return { ok: false, status: 0, text: '', error: err.message };
  }
}

function parseRobotsBlocked(robotsTxt, bots) {
  const lines = robotsTxt.split(/\r?\n/).map((l) => l.split('#')[0].trim()).filter(Boolean);
  const rules = {};
  let currentAgents = [];
  for (const line of lines) {
    const [kRaw, ...rest] = line.split(':');
    if (!rest.length) continue;
    const k = kRaw.trim().toLowerCase();
    const v = rest.join(':').trim();
    if (k === 'user-agent') {
      currentAgents = [v.toLowerCase()];
    } else if (k === 'disallow' && v === '/') {
      for (const a of currentAgents) rules[a] = 'blocked';
    } else if (k === 'allow' && v === '/') {
      for (const a of currentAgents) rules[a] = 'allowed';
    }
  }
  return bots.map((bot) => {
    const specific = rules[bot.toLowerCase()];
    const wildcard = rules['*'];
    const status = specific || wildcard || 'allowed';
    return { bot, status };
  });
}

export async function auditGeoDomain(domainInput) {
  const domain = domainInput.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim();
  const base = `https://${domain}`;
  const [robots, llms] = await Promise.all([
    safeFetch(`${base}/robots.txt`),
    safeFetch(`${base}/llms.txt`),
  ]);

  const crawlerAccess = robots.ok ? parseRobotsBlocked(robots.text, AI_BOTS) : AI_BOTS.map((bot) => ({ bot, status: 'robots_missing' }));
  const blockedCount = crawlerAccess.filter((c) => c.status === 'blocked').length;

  return {
    domain,
    robotsTxtStatus: robots.status,
    llmsTxtStatus: llms.status,
    llmsTxtBytes: llms.ok ? llms.text.length : 0,
    aiCrawlersBlocked: blockedCount,
    crawlerAccess,
    nextStep: 'Run live 4-engine buyer prompt citation checks at https://aivistrack.com/',
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const target = process.argv[2] || 'aivistrack.com';
  const result = await auditGeoDomain(target);
  console.log(JSON.stringify(result, null, 2));
}
