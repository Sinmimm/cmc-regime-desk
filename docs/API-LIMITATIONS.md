# API limitations — what the CMC API made possible, and where it got in the way

Written from live calls on 2 Dec 2026 (see `docs/credit-log.md` and
`public/latest.json`). This note is part of the submission, as the hackathon
explicitly asks for it.

## What the API made possible

- **4 proprietary indices, all keyless.** Fear & Greed, CMC100, CMC20 and
  Altcoin Season are genuinely CMC-only data (CoinGecko has no sentiment
  index) and all 8 endpoints (latest + historical) work without an account.
  That is why this build exists at all: it could be prototyped before any
  API key existed.
- **Freshness is good where it matters.** CMC100 `last_updated` was ~2 minutes
  before fetch (index updates every 5 minutes); listings `last_updated` ~14
  seconds before fetch (consistent with the 15-second claim). Fear & Greed
  updates rarely (`update_time` ~14 minutes before fetch) — the UI shows each
  index's own timestamp so the reader is never misled.
- **Response shapes are mostly consistent** — except the two quirks below,
  which the client normalizes.

## Where the API got in the way

1. **Keyless = shared-IP pool, 429 bursts (error 1022).** Observed 2 Des 2026:
   ~2 calls succeed, then every call 429s ("limit for anonymous access") for
   ~90–120 seconds or longer — even after a 95-second pause between call
   pairs. A 10-endpoint fetch run needs exponential backoff (60s → 120s →
   240s) and can take many minutes; a live demo call in front of judges is
   not reliable. Mitigation in this repo: resilient per-endpoint fetch +
   timestamped snapshot cache (`public/latest.json`); failed sections display
   as failed, never as stale numbers.
2. **`quote` is a LIST keyless, a dict keyed.** `listings/quotes` return
   `quote` as `[{symbol:'USD', price, ...}]`, while the keyed docs show
   `{USD: {...}}`; `global-metrics` returns a dict. The client normalizes
   both (`quoteUSD()` in `src/cmc.js`).
3. **`error_code` type varies by endpoint.** String `'0'` on listings /
   fear-and-greed / cmc100, number `0` on global-metrics — and `1022` arrived
   as a string on one endpoint and a number on another. The client compares
   `String(error_code)`.
4. **Altcoin Season latest uses `altcoin_index`, not `value`.** Verified live
   2 Des 2026: `data = {altcoin_index: 57, altcoin_marketcap, snapshot_time,
   yearly_high, yearly_low, ...}`. The first version of the parser looked for
   `value` and silently produced null — fixed the same day; the parser now
   accepts `altcoin_index` first and records the raw keys it found, so a
   future shape change shows up explicitly instead of silently producing a
   wrong number.
5. **Historical endpoint shapes are not documented for keyless use — and they
   differ per endpoint** (all verified live 2 Des 2026):
   - `cmc100/cmc20-historical`: `data` = array of `{value, update_time}` —
     only **5 daily points** (~5 days). `?count=35` → HTTP 400.
   - `fear-and-greed/historical`: `data` = array of `{timestamp: "1796083200"`
     (**epoch seconds as a string**), `value`, `value_classification}` —
     **50 points** (~49 days), so real 7d/30d changes work here.
   - `altcoin-season-index/historical`: `data` = `{timeframe: "7d", points:
     [{timestamp (ISO), altcoin_index, ...}]}` — 7 points, so 7d works, 30d
     does not.
   The history parser (`src/regime.js`) handles all three shapes and refuses
   to compute a 7d/30d change when the matched point is more than 2 days from
   the target date. One honest caveat: 7d/30d changes are computed within the
   historical series, whose newest point can lag the live latest value by a
   day (F&G history newest = 1 Des, value 10; live latest = 2 Des, value 11).
6. **Keyless history is only ~5 days deep for the two index endpoints.**
   `cmc100/cmc20-historical` return 5 daily points; `?count=35` is rejected
   with HTTP 400. For those two indices the UI shows the change over the
   window the API actually returned (Δ 4d) and marks 7d/30d as n/a. A keyed
   call would be needed for real 30-day index history.
7. **The public-api proxy itself can fail (HTTP 502).** Fetch-3 (2 Des) saw
   `listings/latest` return 502 while the other 9 endpoints succeeded. The
   fetcher records the failure in `latest.json.errors` and still publishes
   the snapshot — the market-context section shows as failed, never as a
   stale number.
8. **Keyless cannot reach the keyed surface.** No RWA endpoints, no OHLCV, no
   trending/gainers-losers, no WebSocket. A regime desk that wanted
   volatility or breadth data would need a key; this build deliberately stays
   inside what keyless offers rather than faking those inputs.

## Honest limits of the build itself

- **The regime score is the author's heuristic, not a CMC number.** The
  weights and the `50 + 5 × pct` mapping are published in the README and in
  `src/regime.js` precisely so a judge can disagree with them. Nothing in
  the UI presents the composite as a CMC metric.
- **Sentiment briefings are the most template-shaped hackathon entry.**
  Differentiation here is only the transparent, reproducible scoring rule and
  the 7d/30d historical comparison — not the dashboard itself.
- **No backtest is shipped yet.** The plan calls the scoring rule "backtestable";
  a backtest against historical index values is future work (Gate 3), not a
  claim made in this version.
