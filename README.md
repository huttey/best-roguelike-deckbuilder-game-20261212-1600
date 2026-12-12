# ASHEN LEDGER — 180 cards · 72 enemies · 15 floors · 60 relics · 48 events

[![make.fun](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/huttey/best-roguelike-deckbuilder-game-20261212-1600/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/huttey/best-roguelike-deckbuilder-game-20261212-1600/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)

You owe the Ashen Ledger fifteen floors of debt. Climb a branching map of combat, elites,
shops, rests, shrines and treasure; build a deck from six schools; read every enemy's printed
intent before you spend a single energy; and settle with the Final Auditor on floor 15 — or
the debt collects you.

Play on make.fun, or join with my referral: https://make.fun/r/rsq9xkyh

## The counts are real

- **180 cards** — 6 schools (Ember burn, Tide draw, Thorn venom, Stone block, Gale weak,
  Void vulnerable) × 30 forms (Jab to Cataclysm), each with its own cost, rarity, damage/block
  and rider text in `game/src/data.js`. All 180 enter play through 1-of-3 rewards, shops,
  events and smithing.
- **72 enemies** — 12 bodies (Cinder Hound, Ledger Wraith, Brass Sentinel…), each with a drawn
  shape and an intent pattern, × 6 tiers (plain, Ashen, Gilded, Dread, Ancient, Sovereign)
  scaling HP and attack. Floor depth and elites pick the tier; the boss is a 73rd, named foe.
- **15 floors** — a seeded branching room map (3–4 rooms per floor, guaranteed-reachable
  edges, BFS-checked in tests), floor 8 treasure/rest, floor 14 rest-leaning, floor 15 the
  Final Auditor. Every path ends the run there.
- **60 relics** — 12 effects (max HP, energy, draw, strength, block, gold, healing, thorns,
  burn, starting block, shop discount, vulnerable) × 5 materials (Bone to Starmetal), each
  with a printed number that the engine actually applies.
- **48 events** — 12 shrines × 4 omens, each a priced choice: pay gold for a relic, pay HP
  for a rare card, or walk away and heal 5.

## How to play

- **Map:** click a glowing room. ⚔ combat, ★ elite (guaranteed relic), ◈ shop, ♥ rest,
  ? event, ◆ treasure, ♛ boss.
- **Combat:** draw 5, spend 3 energy. Click a card (or keys 1–9), then click its target;
  click a selected skill again or press Enter to play it. `E` / END TURN passes. Deck pile,
  discard, exhaust and energy are always on screen with counts.
- **Intents:** printed above every enemy — `ATK 12`, `BLK 12`, `BUFF +2 STR`, `HEX 2 VULN` —
  with the full pattern underneath, so the next three turns are readable before you commit.
- **Statuses:** Vulnerable (+50% damage taken), Weak (−25% damage dealt), Burn/Poison
  (ticks each turn), Strength (adds to every hit), Block (absorbs, resets each turn).
- **The priced decision (every turn):** the Ember Bargain — burn a hand card (exhaust it for
  the fight) for **+2 energy and draw 1**, or keep it and pay its printed cost. The bar
  always names the selected card and both prices.
- **Build:** pick 1 of 3 cards after fights (or skip to stay lean), buy priced cards/relics
  and card removal in shops, rest to heal 30% or smith a starter into a stronger form.
- **Also:** pause `P`/`Esc`, help `H`, mute `M`, restart `R`, seeded runs (`?seed=`),
  deterministic screenshot states (`?shot=cover|map|shop|boss`), run records in
  `localStorage`, WebAudio blips. No network, no external assets or fonts; all art is
  inline SVG shapes drawn by the game's own code.

## Scoring

```
SCORE = floors x 120 + kills x 45 + gold + relics x 90
        + victory 1500 + remaining HP x 10 (boss win only)
```

Every term is printed on the end screen with its numbers.

## Verification

`node tests/sim.mjs` — a greedy bot plays 300 full seeded runs through the real engine:
counts and name uniqueness, boss reachable from floor 1 on every map, no softlocks,
victory and defeat both reachable (271 wins / 29 losses for the bot; humans play worse).

## Layout

`game/` is the static game (open `game/index.html` via any static server). Code is split
into `data.js` (the five generated tables), `engine.js` (pure run/combat logic, no DOM —
the same code the simulation test drives) and `main.js` (DOM rendering, input, audio,
persistence, screenshot states). `main.ts` hands the entry in: copies `game/` +
`screenshots/` to the output directory and writes `dossier.json` via the vendored make.fun
library. MIT licensed.
