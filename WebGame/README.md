# Flip Happens browser MVP

Open the repository's root `index.html` directly in a modern browser. No installation or internet access
is needed to play. This folder contains the browser prototype requested in the
MVP brief; it can coexist with future Unity assets in the repository.

## Editable source

- `../index.html`: game screen and GitHub Pages entry point.
- `index.html`: redirects older game links to the root.
- `src/styles.css`: arcade theme, tile animation and responsive layout.
- `src/engine.js`: levels, paired transformations, straight-line matches, gravity,
  refills, objective accounting, move costs and win/lose conditions.
- `src/economy.js`: local mock coin wallet, purchase tickets, ad timers, claims
  and atomic coin exchanges. It contains no payment or advertising SDK.
- `src/progression.js`: arcade rooms, upgrade costs, available stars and room rewards.
- `src/app.js`: pointer/keyboard input, menus, animation timing, sound, music and
  browser-local saves.
- `tests/core.cjs`: 20 scenario checks on the exact engine included in the build.
- `tests/audit.cjs`: independent matching and gravity checks across 10,512 cases.
- `tests/rules.cjs`: explicit acceptance checks for the six match-detection rules,
  including overlapping crosses, touching groups and diagonal separation.
- `tests/feedback.cjs`: rollback transactions, move costs, input locking and
  successful-match/cascade commits.
- `tests/skills.cjs`: earned bomb rewards, targeting footprints, charges,
  blast objectives, free activations and bomb-triggered cascades.
- `tests/economy.cjs`: simulated purchases, ads, cancellation, duplicate-claim
  protection, balances and durable profile loading.
- `tests/continues.cjs`: added moves and same-board continuation guards.
- `tests/progression.cjs`: star balance, sequential upgrades, room rewards and save restoration.
- `scripts/build.cjs`: bundles the source into one standalone HTML file.

## Build and test

From this folder, with Node installed:

```text
npm test
npm run build
```

There are no dependencies to install. `npm test` builds first, checks all four
browser scripts for syntax errors, and runs all eight test suites. The generated
`dist/index.html` contains all styling, code and tile artwork and can be copied
anywhere and played offline. Build output and temporary publishing files are
ignored by Git; editable source and tests are kept in the repository.

## Rules

Tap one tile, or drag through a path of identical tiles touching horizontally or
vertically. Release to flip the selection for one move:

- Blue Square ↔ Pink Square.
- Green Circle ↔ Amber Circle.

There are two board silhouettes, each in two colors. Each pair uses exactly the
same vector geometry; only its colors change. Objectives and the pair legend use
the same artwork. Numeric tile identities stay compatible with existing saves.

After the simultaneous flip, a match requires **3 or more identical tiles in a
straight horizontal row or vertical column**. Diagonals, three-cell L shapes and
2×2 blocks do not match. Overlapping or touching valid same-type lines merge into
one group, and every matched tile clears once. A same-type tile next to a line
stays on the board unless it also belongs to a qualifying line. This follows the
user's screenshot clarification and supersedes the earlier connected-cluster
interpretation. Input still uses tap/drag transformations rather than swapping.

All matching groups in a wave clear together. Remaining tiles fall down without
changing their order in a column. Tiles refill at the top; further matches repeat
until the board is stable. Collections use the tile's type when removed. Cascades
consume no extra moves. On the final move, completing all objectives wins.

## Earned bomb skills

| Match | Reward | Effect |
| --- | --- | --- |
| Straight run of exactly 4 | Vertical bomb | Clears the selected column |
| Straight run of 5+ or an actual crossing of valid horizontal/vertical lines | Pulse bomb | Clears a 3×3 area around the selected tile, clipped at edges |

Each merged matching group awards at most one charge, using its strongest
qualifying pattern. Adjacent triples do not count as a run of 4 or a crossing.
All four colors can earn skills; natural cascade matches can earn more charges.

Select an available skill, preview its highlighted footprint, then tap a target
tile. Keyboard arrows preview targets; Enter or Space fires. Escape, Cancel
target, or selecting the active skill again cancels without consuming a charge.
Activation spends one charge and no moves. Blasted tiles advance objectives by
their actual type and score once. Direct blast removal grants no new bombs, but
resulting natural matches can. Input stays locked until the blast and cascades end.

Charges save with the current level. Restarting or starting a new level resets
them. Old saves without a skill inventory load with zero charges.

## Flip and match feedback

Every matched tile glows and pulses together before the synchronized pop/clear
animation. Prior flip/fall effects end before match feedback begins, so selected
tiles and newly refilled cascade matches get the same animation as other matches.

If a flip produces no match, the entire selection animates back to its original
types. It still consumes one move, with no collection, score, gravity or refill.
Input stays blocked until reversal finishes. Successful flips remain committed
after all cascades resolve. The restored board is what gets saved locally.

Refills prefer avoiding new immediate spawn matches 85% of the time when a
nonmatching type is available. Matches caused by gravity and occasional refill
matches still cascade. This limits long automatic chains without suppressing
valid matches or imposing a cascade cutoff.

Invalid additions to a drag are ignored. If only the starting tile was selected,
release acts as a single tap, as allowed by the design document. Release outside
the board or cancel the pointer interaction to use no move.

Keyboard: arrows navigate, Space adds a tile to the path, Enter flips, Escape
cancels a selection. Escape cancellation does not open Pause.

## Arcade progression

1. Finish puzzle levels to earn up to three stars per level based on moves left.
   Improving your best rating earns the difference in stars.
2. Open **Arcade** and spend your available stars on upgrades. The Lobby, Cabinet
   Row, Prize Counter and Main Stage have three upgrades each. Restoring all four
   takes 21 of the 24 available stars.
3. Finish a room to collect its one-time demo coin reward and unlock its board
   frame. Equip a frame in **Arcade** or tap it again to return to the default.
   Spend the coins in **Shop** on extra moves or bomb charges.

Best ratings from existing saves count toward restoration. Level unlocks,
restored rooms, the equipped frame, wallet, unfinished board and sound settings
save in the browser. A save from the older prototype can migrate to
`flip-happens-v1` on the same hosted address. Different addresses and offline
files have separate browser saves.

## Tutorial and debug settings

The first play opens a short guided tutorial. Practice tapping one tile and
dragging across a pair. You can skip to the puzzle at any time.

Open **Settings → Debug settings** to replay the tutorial, enable practice
access to every level for the current tab, add demo coins, or add moves and
bombs to an active puzzle. Levels opened early through debug play in practice
mode. **Settings → Reset progression** asks for confirmation before starting a
fresh profile with the tutorial available again.

## Flip Challenges and story

The **Color Pair Cascade** challenge appears below the board. Match both colors
of either shape during one flip's chain, including at least one follow-up wave.
The first qualifying flip awards 75 demo coins, and the completion badge is
saved. Only chains started by a flip qualify.

Open **Read story** from the main menu or Arcade to see *Player Two*. Each
restored room unlocks a new chapter. Opening a chapter animates its illustrated
scene. The scenes display without animation when reduced motion is enabled.

## Mock purchases and rewarded ads

Open **Shop** in the header, main menu or pause menu. Every shop and checkout
screen is clearly marked as a demo. There are no real payments, payment details,
external ads, SDKs, subscriptions or network calls for these features.

New profiles start with 250 demo coins. Three pretend purchase packs offer 500,
1,500 or 4,000 coins at illustrative prices. Confirming a demo purchase grants
the pack once; cancelling grants nothing. Coins can buy 5 extra moves for 75
coins or one Vertical plus one Pulse bomb for 100 coins in the current level.
Start or continue a level before buying level-specific boosts.

Opt-in rewarded demos take five seconds of visible page time. Finishing enables
a Claim button for 50 coins or 5 extra moves. Closing early, leaving the flow or
reloading before claiming grants nothing. The extra-move ad is available once
per level attempt; coin ads can be tried repeatedly. No ads interrupt play.

The defeat menu also offers an ad-based or coin-based +5-move continue. Both
resume the exact same board and objectives. Defeat snapshots, purchased extra
moves, bomb inventory, demo coins and the used move-ad flag survive reloads.
Restarting creates a new attempt and resets the move-ad allowance. Currency
remains saved across attempts. Incomplete transactions are never restored.

See [VERIFICATION.md](VERIFICATION.md) for the latest checks.
