// CMC API client — keyless public-api ONLY.
// Regime Desk is keyless by design: it uses only the 4 proprietary CMC
// indices + listings + global metrics, all available without an account.
// No API key is read, stored, or sent anywhere in this repo.
const KEYLESS_BASE = 'https://pro-api.coinmarketcap.com/public-api';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// GET with exponential backoff on 429.
// Keyless pool is SHARED by IP: expect 429 bursts (error_code 1022,
// "limit for anonymous access"). Observed 2 Des 2026: ~2 calls succeed,
// then 429 for ~90-120s or longer. Backoff 60s -> 120s -> 240s.
async function getJson(url, { retries = 3 } = {}) {
  let delay = 60_000;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url);
    const body = await res.json().catch(() => null);
    // QUIRK (verified live 2 Des 2026): error_code arrives as string '0' on
    // some endpoints (listings, fear-and-greed) and number 0 on others
    // (global-metrics). Compare as string so both pass.
    if (res.ok && body && body.status && String(body.status.error_code) === '0') return body;
    if (res.status === 429 && attempt < retries) {
      console.error(`429 on ${url} — backoff ${delay / 1000}s (attempt ${attempt + 1}/${retries})`);
      await sleep(delay);
      delay *= 2;
      continue;
    }
    throw new Error(`CMC ${res.status} ${url}: ${JSON.stringify(body?.status ?? body)}`);
  }
}

// QUIRK (verified live 2 Des 2026): keyless listings/quotes return `quote` as
// a LIST of quote objects [{symbol:'USD', price, ...}], NOT the dict
// {USD: {...}} documented for the keyed API. global-metrics returns a dict.
// Normalize both shapes here so callers never assume one.
function quoteUSD(entry) {
  const q = entry.quote;
  if (Array.isArray(q)) return q.find((x) => x.symbol === 'USD') ?? q[0];
  return q.USD;
}

async function keyless(path) {
  return getJson(`${KEYLESS_BASE}${path}`);
}

module.exports = { keyless, quoteUSD, KEYLESS_BASE };
