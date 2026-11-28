# fbjb

[![token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/q-l233/fbjb/rank.svg)](https://make.fun/leaderboard/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/q-l233/fbjb/reward.svg)](https://make.fun/leaderboard/token-radar-01)

A token launch radar: 200 pre-token protocols from a sealed DefiLlama snapshot, ranked by
an implied launch value the model learns from the snapshot itself, each with a six-step
farm plan. The watchlist is the floor — all 40 of its protocols are ranked — and the early
radar adds 160 pre-token protocols below the floor, by TVL. Protocols whose token already
trades are set aside in a Live token view with the market's own capitalisation.

The model: for each category, the median market-cap-to-TVL ratio of the snapshot's
token-bearing protocols (fewer than three in a category, and the global median is used
instead), times TVL, times a growth factor from the seven-day TVL change, times a
maturity factor from how long the protocol has run with no token, times a chain-breadth
factor. No protocol name is special-cased anywhere. The dashboard states the formula,
every constant and every learned multiple, and carries a sandbox that re-ranks the board
under different constants.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Node 22.18 or later, standard library only. The program writes `out/board.json`,
`out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`.

Entered on [make.fun](https://make.fun/bounty/token-radar-01)
