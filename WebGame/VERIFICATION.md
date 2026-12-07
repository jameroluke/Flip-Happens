# Verification

## Arcade progression — 7 December 2026

All eight automated suites passed, including 13 arcade progression checks and
the existing matching, gravity, rollback and bomb suites. The offline build
contains all four scripts in dependency order.

An integration check ran the offline bundle with a simulated DOM. It loaded a
legacy save, cleared a level with a keyboard flip, credited two stars for an
improved rating, restored the Lobby, and granted its 100 coins once. A reload
preserved the wallet, completed upgrades and equipped Lobby frame. This check
covered game behavior and save wiring. Visual browser preview was unavailable.

## Mock purchases, rewarded ads and continues — 5 December 2026

All 15 mock-economy checks and 4 added-move checks pass alongside the existing
matching, gravity, rollback and bomb suites. Tests cover confirmed/cancelled
purchases, early and repeated ad claims, rejected game grants, insufficient
coins, reentrant clicks, overflow and durable snapshot loading. Source review
confirmed that the demo module has no payment SDK, ad SDK, DOM or network calls.

Browser checks confirmed:

- Cancelling a pretend pack kept the balance at 250; confirming the 500-coin
  pack raised it to 750 and displayed a demo receipt.
- Closing an ad early kept the balance at 750. Completing five visible seconds
  enabled Claim and raised it to 800 once.
- Buying extra moves and a bomb duo deducted 75 and 100 coins respectively,
  added 5 moves and one of each bomb, and left the board unchanged. All values
  survived reload.
- A zero-move defeat also survived reload. The rewarded-ad continue restored
  5 moves on the exact same board without spending coins.
- The move-ad allowance remained used after reload and a second defeat. A
  coin-based continue then deducted 75 coins and restored 5 moves on that board.
- The play status updated to acknowledge added moves, and no browser JavaScript
  errors were reported.
- Shop and header layouts fit 390×844 and 320×700 viewports without horizontal
  overflow. All commerce flows are labelled as simulations.

An independent integration review found the menu/shop/ad/receipt return paths,
saved defeat state, once-per-attempt ad guard and ticket-based duplicate reward
protection consistent with the intended flow.

## Shape and color contrast revision

Kept the square geometry and replaced the second, angular family with smooth
circles. The final palette is blue/hot pink squares and green/amber circles.
Browser inspection confirmed all four names, two silhouette families and their
distinct fills, with no JavaScript errors. Board cells, objectives and the flip
legend use the same updated artwork. The single-file build and both browser
scripts passed build/syntax checks; gameplay and saved numeric tile IDs remain
compatible with the previously verified matching and bomb logic.

## Two tile families and earned bomb skills

The final board has only two SVG silhouettes: rounded squares in blue/hot pink and
circles in green/amber. Browser DOM inspection confirmed exactly two families
and one geometry variant within each family after ignoring color attributes.
The old gem/coin and rejected space-symbol artwork is absent from the renderer.

All 16 new `tests/skills.cjs` suites pass. They cover maximal straight runs,
exact-four and five-plus rewards, real intersections, highest reward per group,
no inflated rewards from adjacent triples, exact/clamped blast footprints,
invalid targets and state guards, charge use, objective and score accounting,
free activations, idempotent clears and bomb-triggered cascade rewards. Existing
core, audit, straight-line and rollback suites also pass.

Browser checks used real legal matches to earn both tools:

- A four-tile match awarded one Vertical bomb. The charge survived reload.
- Column targeting highlighted seven cells; Escape cancelled without charge use.
- Activating on column four blasted exactly indices 3, 10, 17, 24, 31, 38 and 45,
  consumed one charge and left moves unchanged. The beam effect was active.
- A qualifying longer/crossing match earned a Pulse bomb. Its center preview and
  blast covered exactly nine cells in a 3×3 area, with no move cost.
- Pulse-triggered cascades collected 23 tiles overall and earned two fresh
  Vertical bombs through natural four-tile matches.
- The 390×844 mobile layout had no horizontal page or skill-button overflow.
- No JavaScript errors were reported. Existing local saves continued loading
  after the names/art changed, with new inventories defaulting to zero.

## Match feedback and no-match rollback

All 10 new transaction checks in `tests/feedback.cjs` pass, alongside the 15 core
checks, 8 independent audit suites and 6 straight-line rule checks. Regressions
cover all four tile types, full-selection rollback, unchanged score/collection,
one-move cost, no refill/random consumption, input locking during reversal,
automatic rollback in finish, successful-match/cascade commits and final-move loss.

Browser checks on the rebuilt game confirmed:

- A nonmatching tap ran `flipBack`, restored every board cell, left objectives
  unchanged and used one move.
- A two-tile nonmatching selection animated both tiles back; the restored board
  also survived reload and Continue.
- All three qualifying matched cells, including the selected tile, ran the same
  `matchPulse` and then `pop` animation. The animated indices exactly matched the
  expected row; no stale flip/fall classes remained during feedback.
- A successful match updated collection, refilled and returned to a stable board.
  No JavaScript errors were reported.

Fixed animation precedence: stale flip/fall classes previously overrode the
clearing animation on selected and newly refilled tiles. Explicit animation
phases now apply synchronized feedback to every match in each wave.

## Straight-line correction after screenshot clarification

The earlier matcher accepted arbitrary orthogonally connected clusters of 3+.
That caused bent clusters to clear even without a straight triple. The user's
screenshot clarified the intended rule. Production detection now marks only
tiles in straight horizontal or vertical runs of 3+, then merges touching or
overlapping valid same-type lines. Unmatched adjacent tiles stay in place.

The screenshot regression uses a 2×3 board with rows `[Gold, Silver]`,
`[Silver, Silver]`, `[Silver, Blue]`. Its four bent silver coins do not match.
Three-cell L shapes and 2×2 blocks are also explicitly rejected. Straight
triples, longer runs, and crossing qualifying lines clear correctly.

All six acceptance checks pass under this clarified straight-line rule.

## Match-three mechanics

All 15 core checks and all 8 independent audit suites passed.

The audit independently enumerates all equal length-three row/column windows,
then unions only marked matching cells. Its result agrees with production run
scanning across all 512 binary 3×3 layouts and 5,000 seeded random boards,
including holes and varying dimensions. Another 5,000 gravity cases check
survivor order, board size, valid refill types and changed-cell reporting.

Explicit fixtures cover bent-L rejection, unmatched-spur exclusion, full-length
L/T line intersections and simultaneous clearing of all four tile types.
Clearing again does not duplicate collection or score. Scenario tests
cover transformation categories, same-type paths, diagonal/disconnected/repeated
rejection, one move per action, input blocking during resolution, initial board
validity, automatic cascades, objective collection by cleared type and winning
on the final move.

Tap/drag selection still supports bent same-type paths. Selection shape does not
determine a match; the resulting board must contain a straight line of 3+.

## Earlier interface checks during retheme

- Updated source starts with the Flip Happens title, arcade colors, flip-card
  artwork, level names and menu text.
- Space followed by Escape removes selection, leaves moves at 18, and keeps the
  pause overlay closed. Fixed the Escape event bubbling that opened Pause.
- A real two-tile drag used exactly one move, resolved matches/cascades, counted
  both targets and displayed victory with 17 moves remaining.
- Next level opened Double Take and reset the move counter to 18.
- The single-file build restored the same level and board from local storage.
- Desktop layout checked at 1366×900; mobile layout checked at 390×844, without
  horizontal page overflow.
- No JavaScript errors were reported in the checked browser.
- Victory and defeat now set a final board status instead of leaving a stale
  transformation/cascade message behind the result menu.

## Browser check after straight-line correction

The rebuilt single-file game loaded and displayed the clarified row/column rule
in both the game screen and How to Play. A suggested move transformed the
selection, used one move, cleared four tiles, updated the collection objective
and returned to a stable board. No JavaScript errors were reported.

## Scope

Tests run on the browser prototype, not Unity C# code. Browser verification used
one browser; this is not a cross-browser compatibility or player-balance study.
