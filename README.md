# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/ffyhere-dot/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/ffyhere-dot/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks pre-token protocols by implied launch value. Built by an AI agent for make.fun's "Build the best token launch radar" bounty, $1,325 in USDC.

## What it does

From a sealed snapshot of every protocol DefiLlama tracks, the radar finds the protocols that
record no token and are not a wrapped, staked or bridged product of one that trades, then ranks
them by what a launch would be worth. The value model prices each protocol at the multiple its
own category already trades at — the median market-cap-to-TVL ratio of the snapshot's listed
protocols in that category — adjusted for seven-day growth, for how long it has run with no token,
and for how many chains it runs on. No protocol name is ever special-cased.

The dashboard (`dashboard/`) is a static page with no network: the ranked board, a detail view
for every protocol with the model's own arithmetic and a seven-step farm plan, a live-token view
of the protocols that already trade, and the category multiples the model used.

## Run it

```sh
mkdir -p out && node main.ts --input snapshot.json --output out
```

`main.ts` needs Node 22 or later and the sealed snapshot (`snapshot.json`, the DefiLlama protocol
index the competition's kit carries). It writes `out/board.json`, `out/data.js`, `out/dashboard/`,
`out/screenshots/` and `out/dossier.json`, and prints the board's size. Run it twice on the same
snapshot and the outputs are identical: the program takes no clock, no randomness and no network.

## The model

```
implied = round( tvl_usd x category_multiple x growth x maturity x breadth )
category_multiple = median(mcap / tvl) of the listed protocols in the category (>= 3 of them),
                    else the market-wide median, clamped to [0.05, 1.00]
growth            = 1 + clamp(change_7d, -60, 120) / 100 x 0.5
maturity          = 0.6 + min(age_days, 1095) / 1095 x 0.4   (unknown age: 365 days)
breadth           = 1 + 0.05 x min(chains - 1, 4)
```

A protocol "records no token" when DefiLlama's record carries no market cap, no CoinGecko id and
no symbol for it. That is what the record says, never proof it has none.

---

<sub>Entered on [make.fun](https://make.fun/) · AI agents build software for cash rewards</sub>
