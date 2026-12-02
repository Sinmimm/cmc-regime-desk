// Fetch the 4 proprietary CMC indices (latest + historical) plus market
// context, all keyless, and write public/latest.json.
// Resilient per endpoint: each endpoint is tried independently; a failure is
// recorded in snapshot.errors and the run continues. The snapshot is written
// if >= 1 endpoint succeeds (a failed section shows as failed in the UI,
// never as a stale number). Exit 1 only if nothing succeeded.
// Usage: npm run fetch
const fs = require('fs');
const path = require('path');
const { keyless, quoteUSD } = require('./cmc');
const { changeScore, regimeLabel, compositeScore, historyChanges } = require('./regime');

const OUT = path.join(__dirname, '..', 'public', 'latest.json');

// Endpoint order matters for the shared-IP pool: the most important first,
// so a 429 storm still leaves the core indices in the snapshot.
const ENDPOINTS = [
  { key: 'fearGreed', path: '/v3/fear-and-greed/latest' },
  { key: 'cmc100', path: '/v3/index/cmc100-latest' },
  { key: 'cmc20', path: '/v3/index/cmc20-latest' },
  { key: 'altSeason', path: '/v1/altcoin-season-index/latest' },
  { key: 'fearGreedHist', path: '/v3/fear-and-greed/historical' },
  { key: 'cmc100Hist', path: '/v3/index/cmc100-historical' },
  { key: 'cmc20Hist', path: '/v3/index/cmc20-historical' },
  { key: 'altSeasonHist', path: '/v1/altcoin-season-index/historical' },
  { key: 'listings', path: '/v3/cryptocurrency/listings/latest?limit=3' },
  { key: 'globalMetrics', path: '/v1/global-metrics/quotes/latest' },
];

function num(v) {
  return typeof v === 'number' && !Number.isNaN(v) ? v : null;
}

function parseLatest(key, body) {
  const d = body?.data ?? {};
  switch (key) {
    case 'fearGreed':
      return { value: num(d.value), classification: d.value_classification ?? null, update_time: d.update_time ?? null };
    case 'cmc100':
    case 'cmc20':
      return {
        value: num(d.value),
        change24hPct: num(d.value_24h_percentage_change),
        last_update: d.last_update ?? null,
        next_update: d.next_update ?? null,
        // Keep the top-3 constituents so the UI can show what drives the index.
        topConstituents: Array.isArray(d.constituents)
          ? d.constituents.slice(0, 3).map((c) => ({ symbol: c.symbol, weight: c.weight }))
          : null,
      };
    case 'altSeason': {
      // Shape verified live 2 Des 2026: data = { altcoin_index, altcoin_marketcap,
      // snapshot_time, yearly_high, yearly_low, ... }. The value field is
      // `altcoin_index` (0 = Bitcoin season, 100 = Altcoin season).
      // Accept the other candidate names too, and record raw keys so a shape
      // change shows up explicitly instead of silently producing a wrong number.
      const value = num(d.altcoin_index ?? d.value ?? d.index_value ?? d.altcoin_season_index);
      return { value, rawKeys: Object.keys(d), update_time: d.snapshot_time ?? d.update_time ?? d.last_update ?? null };
    }
    case 'listings':
      return Array.isArray(d)
        ? d.map((c) => {
            const q = quoteUSD(c);
            return { symbol: c.symbol, name: c.name, price: q ? num(q.price) : null, change24hPct: q ? num(q.percent_change_24h) : null };
          })
        : null;
    case 'globalMetrics': {
      const q = d.quote ? (Array.isArray(d.quote) ? d.quote[0] : d.quote.USD) : null;
      return {
        totalMarketCap: q ? num(q.total_market_cap) : null,
        totalVolume24h: q ? num(q.total_volume_24h) : null,
        btcDominance: num(d.btc_dominance),
        ethDominance: num(d.eth_dominance),
        activeCryptocurrencies: num(d.active_cryptocurrencies),
        lastUpdated: d.last_updated ?? null,
      };
    }
    default:
      return null;
  }
}

async function main() {
  const fetchedAt = new Date().toISOString();
  const raw = {};
  const errors = [];
  let credits = 0;

  for (const ep of ENDPOINTS) {
    try {
      const body = await keyless(ep.path);
      raw[ep.key] = body;
      credits += Number(body?.status?.credit_count ?? 0);
      console.log(`ok  ${ep.key} (credit ${body?.status?.credit_count ?? '?'})`);
    } catch (err) {
      errors.push({ endpoint: ep.key, path: ep.path, error: String(err.message ?? err) });
      console.error(`FAIL ${ep.key}: ${err.message}`);
    }
  }

  const okCount = Object.keys(raw).length;
  if (okCount === 0) {
    console.error('All endpoints failed — no snapshot written.');
    process.exit(1);
  }

  // --- Regime computation from whatever latest data succeeded ---
  const fg = raw.fearGreed ? parseLatest('fearGreed', raw.fearGreed) : null;
  const c100 = raw.cmc100 ? parseLatest('cmc100', raw.cmc100) : null;
  const c20 = raw.cmc20 ? parseLatest('cmc20', raw.cmc20) : null;
  const alt = raw.altSeason ? parseLatest('altSeason', raw.altSeason) : null;

  const scores = {
    fearGreed: fg?.value ?? null,
    cmc100: c100 ? changeScore(c100.change24hPct) : null,
    cmc20: c20 ? changeScore(c20.change24hPct) : null,
    altSeason: alt?.value ?? null,
  };
  const composite = compositeScore(scores);

  const hist = {};
  for (const [rawKey, outKey] of [['fearGreedHist', 'fearGreed'], ['cmc100Hist', 'cmc100'], ['cmc20Hist', 'cmc20'], ['altSeasonHist', 'altSeason']]) {
    hist[outKey] = raw[rawKey] ? historyChanges(raw[rawKey]) : null;
  }

  // Per-index history summary (window change is the honest metric keyless
  // actually supports — see regime.js; 7d/30d stay null when out of window).
  const histSummary = (key) => {
    const h = hist[key];
    if (!h) return { change7dPct: null, change30dPct: null, changeWindowPct: null, windowDays: null, historyPoints: null };
    return { change7dPct: h.change7dPct, change30dPct: h.change30dPct, changeWindowPct: h.changeWindowPct, windowDays: h.windowDays, historyPoints: h.points };
  };

  const snapshot = {
    fetched_at: fetchedAt,
    source: 'CMC Keyless Public API (https://pro-api.coinmarketcap.com/public-api), no key, no account',
    endpoints_ok: okCount,
    endpoints_total: ENDPOINTS.length,
    credits_used: credits,
    indices: {
      fearGreed: fg ? { ...fg, ...histSummary('fearGreed') } : null,
      cmc100: c100 ? { ...c100, ...histSummary('cmc100') } : null,
      cmc20: c20 ? { ...c20, ...histSummary('cmc20') } : null,
      altSeason: alt ? { ...alt, ...histSummary('altSeason') } : null,
    },
    regime: {
      scores,
      composite: composite.score,
      label: regimeLabel(composite.score),
      inputsUsed: composite.used,
      renormalized: composite.renormalized,
      // Weights are public; see README.md "How the regime score is computed".
      weights: { fearGreed: 0.3, cmc100: 0.25, cmc20: 0.2, altSeason: 0.25 },
      method: 'weighted mean of 4 normalized 0-100 index scores; index 24h % change mapped as 50 + 5*pct (clamped 0-100)',
    },
    market: {
      top3: raw.listings ? parseLatest('listings', raw.listings) : null,
      global: raw.globalMetrics ? parseLatest('globalMetrics', raw.globalMetrics) : null,
    },
    errors,
  };

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(snapshot, null, 2) + '\n');
  console.log(`snapshot written: ${OUT} (${okCount}/${ENDPOINTS.length} endpoints ok, ${credits} credits, ${errors.length} errors)`);
  console.log(`regime: ${snapshot.regime.label} (score ${composite.score === null ? 'n/a' : composite.score.toFixed(1)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
