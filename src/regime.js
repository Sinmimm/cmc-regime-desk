// Regime scoring — transparent rules, published in README.md.
// Every input is a number quoted from a CMC keyless endpoint; the composite
// is a plain weighted mean of the four normalized index scores. This is a
// DESCRIPTIVE regime label (how the market looks today), NOT a price
// prediction and NOT investment advice. The rules are public so anyone can
// reproduce the number from the same API responses.

const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));

// Map a 24h % change to a 0-100 score centred at 50.
// +10% maps to 100, -10% maps to 0, linear in between.
// This is a documented heuristic — the raw % change is always shown next
// to the derived score so the reader can check it.
function changeScore(pctChange24h) {
  if (typeof pctChange24h !== 'number' || Number.isNaN(pctChange24h)) return null;
  return clamp(50 + pctChange24h * 5);
}

function regimeLabel(score) {
  if (score === null || score === undefined) return 'unknown';
  if (score < 25) return 'Extreme risk-off';
  if (score < 40) return 'Risk-off';
  if (score < 55) return 'Cautious';
  if (score < 70) return 'Neutral-to-risk-on';
  if (score < 85) return 'Risk-on';
  return 'Strong risk-on';
}

// Weights sum to 1. Fear & Greed is the only pure-sentiment input; the two
// broad-market indices carry the price trend; Altcoin Season carries the
// BTC-vs-alts rotation. If an input is missing, the remaining weights are
// renormalized and the fact is recorded in the snapshot (see fetch-keyless).
const WEIGHTS = { fearGreed: 0.3, cmc100: 0.25, cmc20: 0.2, altSeason: 0.25 };

function compositeScore(scores) {
  let num = 0;
  let den = 0;
  const used = [];
  for (const [key, weight] of Object.entries(WEIGHTS)) {
    const s = scores[key];
    if (typeof s === 'number' && !Number.isNaN(s)) {
      num += s * weight;
      den += weight;
      used.push(key);
    }
  }
  if (den === 0) return { score: null, used, renormalized: false };
  return { score: num / den, used, renormalized: den < 1 };
}

// --- Historical helpers -------------------------------------------------
// Historical payloads are arrays of dated points under `data` (sometimes
// `data.data`). Each point carries a timestamp (timestamp / date / time) and
// a value (value / index_value / altcoin_season_index). This extractor tries
// the field names observed in the docs and records what it actually found,
// so a shape change shows up as an explicit null instead of a wrong number.
function normalizePoints(body) {
  if (!body || !body.data) return [];
  const d = body.data;
  // Shapes verified live 2 Des 2026:
  // - cmc100/cmc20-historical: data = [{value, update_time, ...}] (array)
  // - fear-and-greed-historical: data = [{timestamp: "1796083200" (STRING epoch
  //   seconds), value, value_classification}] (array)
  // - altcoin-season-index/historical: data = {timeframe: "7d", points:
  //   [{timestamp (ISO), altcoin_index, ...}]} (object with .points)
  const raw = Array.isArray(d) ? d : (d.points ?? d.data);
  if (!Array.isArray(raw)) return [];
  const points = [];
  for (const p of raw) {
    const t = p.timestamp ?? p.date ?? p.time ?? p.last_update ?? p.update_time ?? p.snapshot_time;
    const v = p.value ?? p.index_value ?? p.altcoin_index ?? p.altcoin_season_index;
    if (t === undefined || v === undefined) continue;
    let ms;
    if (typeof t === 'number') ms = t < 1e12 ? t * 1000 : t;
    else if (typeof t === 'string' && /^\d+$/.test(t)) ms = Number(t) * 1000; // epoch seconds as string
    else ms = Date.parse(t);
    if (Number.isNaN(ms) || typeof v !== 'number') continue;
    points.push({ ms, value: v });
  }
  points.sort((a, b) => a.ms - b.ms);
  return points;
}

// % change of the newest point vs the point closest to `daysAgo` days earlier.
// Returns null when the history is too short or the target is missing.
function changeFromHistory(points, daysAgo) {
  if (points.length < 2) return null;
  const latest = points[points.length - 1];
  const target = latest.ms - daysAgo * 24 * 3600 * 1000;
  let best = points[0];
  for (const p of points) {
    if (Math.abs(p.ms - target) < Math.abs(best.ms - target)) best = p;
  }
  if (best.value === 0) return null;
  // Require the matched point to be within 2 days of the target, else the
  // "7d change" would silently be a 3d change.
  if (Math.abs(best.ms - target) > 2 * 24 * 3600 * 1000) return null;
  return ((latest.value - best.value) / Math.abs(best.value)) * 100;
}

function historyChanges(body) {
  const points = normalizePoints(body);
  if (points.length < 2) return { points: points.length, change7dPct: null, change30dPct: null, changeWindowPct: null, windowDays: null };
  const latest = points[points.length - 1];
  const first = points[0];
  // Keyless historical returns a FIXED ~5-day daily window (verified 2 Des
  // 2026: cmc100-historical = 5 points, 28 Nov–2 Des; `?count=35` → HTTP 400).
  // 7d/30d changes are therefore honestly unavailable — but the change over
  // the window that IS returned is a real number, so report it as such.
  const windowDays = (latest.ms - first.ms) / (24 * 3600 * 1000);
  const changeWindowPct = first.value === 0 ? null : ((latest.value - first.value) / Math.abs(first.value)) * 100;
  return {
    points: points.length,
    first: new Date(first.ms).toISOString(),
    last: new Date(latest.ms).toISOString(),
    change7dPct: changeFromHistory(points, 7),
    change30dPct: changeFromHistory(points, 30),
    changeWindowPct,
    windowDays: Math.round(windowDays * 10) / 10,
  };
}

module.exports = { changeScore, regimeLabel, compositeScore, WEIGHTS, historyChanges, normalizePoints };
