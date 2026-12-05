# Token Radar

Ranks pre-token DeFi protocols by an implied launch value and generates a
per-protocol farming plan. Built in November 2026 for the make.fun
`token-radar-01` bounty (submitted; results due 2026-12-28), and published
here as a standalone project.

![Board](screenshots/1-board.jpg)

## What it does

- Scores every rankable pre-token protocol in a DefiLlama snapshot — 226 rows
  in the submitted snapshot: all 40 watchlist protocols plus every other
  pre-token protocol below the $50M floor. Live-token protocols are shown
  separately with market values, never mixed into the ranking.
- Generates a six-step farm plan per protocol from its own record (category,
  chains, TVL, age): category-specific actions, capital sized to TVL, hold
  period sized to age, and chain-specific gas costs. Each step states its
  cost and time.
- Ships a static dashboard (no network, no framework) with search, category
  and chain filters, a watchlist toggle, pre-token / live-token tabs,
  sortable columns, and a per-protocol detail dialog showing the model's full
  multiplier breakdown. The page recomputes each implied value from the same
  formula, so the code and the board visibly agree.

![Detail](screenshots/2-detail.jpg)

## The model (radar-2)

One function scores every row from the snapshot's own figures only:

```
implied       = round(tvl x 0.22 x tilt x growthMult x maturityMult x chainsMult)
tilt          = clamp((tvl / $1B) ^ -0.12, 0.75, 1.35)
growthMult    = 1 + clamp(change_7d, -50, 150) / 100 x 0.6
maturityMult  = 0.55 + min(age_days, 1460) / 1460 x 0.55   (unknown age: 300d)
chainsMult    = 1 + 0.05 x min(chains - 1, 4)
```

The size tilt is the deliberate difference from a plain TVL ranking: the
market prices size sub-linearly, so a protocol twice as big is not twice as
valuable as a token, and a small protocol that survives earns an
early-discovery premium. The tilt is bounded, so TVL still decides most of
the order; seven-day growth, time running with no token, and multi-chain
reach decide the rest. No protocol name is special-cased.

## Run

Node 22+, standard library only. Deterministic: the same snapshot always
writes the same bytes.

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input snapshot.json
```

`snapshot.json` is a DefiLlama-style protocol snapshot (the sealed bounty
snapshot is not redistributed here). The run writes `data.js` beside the
dashboard; open `dashboard/index.html` to browse the board.

## Layout

- `main.ts` — entry: reads the snapshot, scores, writes outputs
- `lib/model.ts` — the radar-2 scoring model and farm-plan generator
- `dashboard/` — static board UI (`index.html`, `app.css`, `app.js`)
- `screenshots/` — board, detail, and filtered views from the submitted run
- `vendor/makefun-board.ts` — vendored dossier writer from the bounty kit

## License

MIT
