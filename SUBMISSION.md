# Regime Desk — Submission

**Hackathon:** [Build with CMC: API Hackathon (Plushie), Round 2](https://dorahacks.io/hackathon/coinmarketcap-api-202611)
· **Track:** AI Agents and Automation
· **Builder:** [@eunolaaa](https://dorahacks.io/builder/eunolaaa) (Sinmimm)
· **Repo:** https://github.com/Sinmimm/cmc-regime-desk
· **Demo video (2:30):** [docs/demo-video.mp4](https://github.com/Sinmimm/cmc-regime-desk/blob/main/docs/demo-video.mp4)
· **Status:** built, verified from live data — **not yet submitted on DoraHacks** (submit is a final action, pending builder confirmation).

## What it is

An agent-style CLI + static page that reads four indices that exist **only**
on CoinMarketCap — Fear & Greed, CMC100, CMC20, Altcoin Season (latest +
historical) — and writes a one-page regime briefing: the current regime
(risk-on / risk-off), the change vs 7 and 30 days ago where the keyless
history window allows it, and the market context (top-3 prices, total market
cap, BTC/ETH dominance). Every number is quoted with its source endpoint and
its own timestamp.

## The problem

A retail investor who wants "how is the market today" has to open four
separate CMC dashboards and reconcile them in their head — sentiment says one
thing, the broad indices another, the BTC-vs-alts rotation a third. There is
no single page that turns those four proprietary signals into one readable,
checkable briefing.

## How it works

```
CMC Keyless Public API (pro-api.coinmarketcap.com/public-api, no key)
  ├─ /v3/fear-and-greed/latest + /historical
  ├─ /v3/index/cmc100-latest + /historical
  ├─ /v3/index/cmc20-latest + /historical
  ├─ /v1/altcoin-season-index/latest + /historical
  ├─ /v3/cryptocurrency/listings/latest        (context: BTC/ETH/USDT)
  └─ /v1/global-metrics/quotes/latest         (context: mcap, dominance)
        │
        ▼  src/fetch-keyless.js (exponential backoff 60s → 120s → 240s)
  public/latest.json  — timestamped snapshot, 10/10 endpoints ok
        │
        ▼  src/regime.js (public rules) + public/index.html
  One-page briefing: composite score + label + per-index cards + context
```

Composite = weighted mean of four 0–100 index scores: Fear & Greed 30%,
CMC100 25%, CMC20 20%, Altcoin Season 25%. An index 24h % change is mapped
as `50 + 5 × pct` (clamped 0–100); the raw % change is always shown next to
the derived score so anyone can check it. Labels: <25 Extreme risk-off ·
25–40 Risk-off · 40–55 Cautious · 55–70 Neutral-to-risk-on · 70–85 Risk-on ·
≥85 Strong risk-on. If an endpoint fails, its input is dropped, the remaining
weights are renormalized, and the snapshot records exactly which inputs were
used. **The label is descriptive, not a price prediction and not investment
advice.**

## Live result (snapshot 2 Dec 2026, 10:35 UTC — `public/latest.json`)

| Input | Value | Derived score | Weight |
|---|---|---|---|
| Fear & Greed | 11 — Extreme fear | 11 | 30% |
| CMC100 | 116.47, 24h −2.25% | 38.75 | 25% |
| CMC20 | 121.75, 24h −2.31% | 38.45 | 20% |
| Altcoin Season | 57 | 57 | 25% |

**Composite 34.93 → Risk-off** (3.30 + 9.69 + 7.69 + 14.25). Changes:
Fear & Greed 7d +11.11% / 30d −72.22% (50 pts, 49 days); CMC100 Δ4d −0.21%
and CMC20 Δ4d −0.06% (5 pts each — the honest window, 7d/30d n/a); Altcoin
Season 7d −5.00%. Market context: BTC $59,610.57 (−2.44%), ETH $1,665.85
(−2.37%), total mcap $2.05T, BTC dominance 58.47%, 7,785 active
cryptocurrencies. 10/10 endpoints ok, 0 errors.

## How to reproduce

```shell
npm run fetch   # fetch all 10 endpoints (keyless), write public/latest.json
npm run serve   # http://localhost:3000 — static UI reads public/latest.json
```

No `.env`, no key. `npm run fetch` exits 1 only if **all** endpoints fail; a
partial snapshot is still written, with failed sections listed in
`latest.json.errors` and shown as failed in the UI (never as stale numbers).
Proof of real API calls: `public/latest.json` + `docs/credit-log.md`.

## Honest limitations

1. **Keyless = shared-IP pool.** After ~2 calls the API answers HTTP 429
   (error 1022) for ~90–120 s. The client backs off exponentially; a demo
   must use the timestamped snapshot cache, not a live call.
2. **Keyless history is a fixed short window (~5 days).** 7d/30d changes are
   honestly unavailable for CMC100/CMC20 — the briefing says so instead of
   inventing them.
3. **The regime score is the author's own heuristic**, not a CMC number — it
   is labelled as such everywhere it appears.
4. **No keyed endpoints are used** (no RWA, no OHLCV, no trending) — that is
   the price of being fully keyless. The build's companion candidate
   (WrapGap, RWA track) needs a user-side CMC API key that never arrived;
   Regime Desk exists so there is still a working, fully keyless build to
   submit. **Only ONE build is submitted per hackathon** — never both.

## Why this track

**AI Agents and Automation** — not Data and Visualisation. The value is not
the charts (there are barely any); it is the automated agent loop: ingest
four live proprietary signals, normalize them with published rules, and emit
a decision-support briefing a human can act on in seconds. The scoring rules
are the agent's transparent policy, and the snapshot is its auditable memory.
A dashboard shows numbers; this build turns numbers into a verdict, with the
receipt attached.

## Links

- Demo video: [docs/demo-video.mp4](https://github.com/Sinmimm/cmc-regime-desk/blob/main/docs/demo-video.mp4) (2:30)
- README (rules, endpoints, limitations): [README.md](README.md)
- API limitations (found live): [docs/API-LIMITATIONS.md](docs/API-LIMITATIONS.md)
- Credit log: [docs/credit-log.md](docs/credit-log.md)
