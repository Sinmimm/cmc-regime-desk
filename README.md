# Regime Desk — daily market-regime briefing from 4 proprietary CMC indices

**Track:** AI Agents and Automation · **Hackathon:** Build with CMC: API Hackathon (Plushie), Round 2 — https://dorahacks.io/hackathon/coinmarketcap-api-202611
**Deadline:** 10 Dec 2026 07:00 WIB (submit target 9 Dec).

## What it is

A CLI + static page that reads four indices that exist **only** on CoinMarketCap —
Fear & Greed, CMC100, CMC20, Altcoin Season (latest + historical) — and writes a
one-page regime briefing: the current regime (risk-on / risk-off), the change
vs 7 and 30 days ago where the keyless history window allows it (Fear &
Greed: 50 days; Altcoin Season: 7 days; CMC100/CMC20: ~5 days, so those two
show the honest Δ-over-window instead), and the market context (top-3 prices,
total market cap, BTC/ETH dominance). Every number is quoted with its source
endpoint and its own timestamp.

## Honest status — read this first

This is the **backup candidate (Branch B)** of the author's CMC entry. The main
build is **WrapGap** (RWA Wrapper Gap Scanner, repo
[`Sinmimm/cmc-wrapgap`](https://github.com/Sinmimm/cmc-wrapgap)), which is
waiting on a user-side CMC API key (GATE 1). Regime Desk exists so that, if the
key never arrives, there is still a working, fully keyless build to submit.
**Only ONE build is submitted per hackathon** (DoraHacks rule) — this repo is
never submitted alongside WrapGap; the author picks one.

**Realistic target: Top 30 (Keyboard).** The plan (`plan.md` §3, Branch B) is
blunt about this: a sentiment briefing is the most template-shaped hackathon
entry there is, and its only real differentiation is the transparent,
backtestable scoring rule. This README does not pretend otherwise.

## How the regime score is computed (public rules)

Composite = weighted mean of four 0–100 index scores:

| Input | Weight | Normalization |
|---|---|---|
| Fear & Greed value | 30% | value as-is (0–100) |
| CMC100 24h % change | 25% | `50 + 5 × pct`, clamped 0–100 |
| CMC20 24h % change | 20% | `50 + 5 × pct`, clamped 0–100 |
| Altcoin Season index | 25% | value as-is (0 = Bitcoin season, 100 = Altcoin season) |

Labels: <25 Extreme risk-off · 25–40 Risk-off · 40–55 Cautious · 55–70
Neutral-to-risk-on · 70–85 Risk-on · ≥85 Strong risk-on.

If an endpoint fails, its input is dropped, the remaining weights are
renormalized, and the snapshot records exactly which inputs were used
(`regime.inputsUsed`, `regime.renormalized`). The raw % change is always shown
next to every derived score. **The label is descriptive, not a price
prediction and not investment advice.** Rules live in `src/regime.js` — anyone
can reproduce the number from the same API responses.

## Endpoints used (all keyless — no key, no account)

Base: `https://pro-api.coinmarketcap.com/public-api`

- `/v3/fear-and-greed/latest` + `/v3/fear-and-greed/historical`
- `/v3/index/cmc100-latest` + `/v3/index/cmc100-historical`
- `/v3/index/cmc20-latest` + `/v3/index/cmc20-historical`
- `/v1/altcoin-season-index/latest` + `/v1/altcoin-season-index/historical`
- `/v3/cryptocurrency/listings/latest` (context: BTC/ETH/BNB)
- `/v1/global-metrics/quotes/latest` (context: total mcap, dominance)

Proof of real API calls: `public/latest.json` (live snapshot, written by
`npm run fetch`) and `docs/credit-log.md`.

## Run it

```bash
npm run fetch   # fetch all 10 endpoints (keyless), write public/latest.json
npm run serve   # http://localhost:3000 — static UI reads public/latest.json
```

No `.env`, no key. `npm run fetch` exits 1 only if **all** endpoints fail;
a partial snapshot is still written, with failed sections listed in
`latest.json.errors` and shown as failed in the UI (never as stale numbers).

## Known limitations (see docs/API-LIMITATIONS.md)

- Keyless = shared-IP pool: ~2 calls succeed, then HTTP 429 (error 1022) for
  ~90–120s+. The client uses exponential backoff (60s → 120s → 240s); a full
  fetch run can take minutes. A demo must use the timestamped snapshot cache,
  not a live call in front of the judges.
- The regime score is the author's own heuristic, not a CMC number — it is
  labeled as such everywhere it appears.
- No keyed endpoints are used (no RWA, no OHLCV, no trending) — that is the
  price of being keyless.
