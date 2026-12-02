# Credit log — Regime Desk (CMC API, keyless only)

Keyless calls have no billed account; `credit_count` is the number the API
reports per call (informational). No keyed calls exist in this repo.

## 2 Des 2026 — Day 1 (verification, all times WIB)

| # | Waktu | Endpoint | Base | Hasil | credit_count |
|---|---|---|---|---|---|
| 1 | 17:22 | /v3/fear-and-greed/latest | public-api | 200 — value 11, "Extreme fear", update_time 2026-12-02T10:08:10Z | 1 |
| 2 | 17:22 | /v3/index/cmc100-latest | public-api | 200 — value 116.37, 24h -2.26%, last_update 10:20Z | 1 |
| 3 | 17:25 | /v3/index/cmc20-latest | public-api | 429, error 1022 (shared-IP pool exhausted) | 0 |
| 4 | 17:25 | /v1/altcoin-season-index/latest | public-api | 429, error 1022 | 0 |

**Pattern observed:** ~2 calls succeed, then 429 for 90–120s+ — even a
95-second pause between call pairs did not reopen the pool. Same behaviour as
WrapGap Day 1 (2 Des 04:47–05:05). Mitigation: backoff 60s → 120s → 240s in
`src/cmc.js`, resilient per-endpoint fetch in `src/fetch-keyless.js`.

**Quirk noted:** error 1022 arrived as string `"1022"` on cmc20 and number
`1022` on altcoin-season — parser compares `String(error_code)`.

## 2 Des 2026 — Day 1 (fetch runs via `npm run fetch`, all times UTC)

| Run | Waktu (UTC) | Endpoints ok | Hasil | credit_count |
|---|---|---|---|---|
| fetch-1 | 10:24:58 | 10/10 | OK — regime Risk-off 27.6, TAPI altSeason null (parser mencari `value`, padahal field-nya `altcoin_index`); semua change7d/30d null (parser history belum kenal 3 bentuk response) | 10 |
| fetch-2 | 10:31:31 | 10/10 | OK — altSeason 56 ter-parse setelah perbaikan; regime Risk-off 34.78, 4/4 input, tanpa renormalisasi; CMC100/CMC20 Δ4d -0.21%/-0.06% (5 pts); F&G + altSeason history masih 0 pts | 10 |
| fetch-3 | 10:33:55 | 9/10 | OK — backoff 429 sekali lalu pulih; **listings 502** (proxy gagal, dicatat di `latest.json.errors`, snapshot tetap ditulis); F&G history 50 pts → 7d +11.11%, 30d -72.22%; altSeason 7 pts → 7d -5%; regime Risk-off 34.92 | 9 |
| fetch-4 | 10:35:32 | 10/10 | OK — snapshot bersih, 0 error; regime Risk-off 34.93 (F&G 11, CMC100 116.47, CMC20 121.75, AltSeason 57); BTC $59.610,57, ETH $1.665,85; mcap $2,05T | 10 |

**Total Day 1:** 4 fetch run + 4 call verifikasi awal = 43 keyless call, 39
sukses (credit_count 39), 4 × 429 + 1 × 502 (semua dipulihkan/ditangani
tanpa mengubah data). Keyed: 0 — repo ini tidak memakai key sama sekali.
