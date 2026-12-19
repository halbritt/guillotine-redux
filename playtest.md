# Playtest & gate log — Guillotine Redux

## Sound effects and tooltips · 2026-12-19

This follow-up starts at `94c589a`. The independent scores below apply
to the repair campaign. This change has separate test evidence.

- `npm test` passed 54 checks. The six sound tests cover the eight short
  effects, turn and interrupt timing, mute, background tabs and delayed
  or denied playback. The game generates the samples locally.
- `test/feedback.mjs` measured a nonzero signal after the volume control
  in Chromium. Muting and tooltip settings survived reload. Blocking
  storage and disabling Web Audio left the lesson playable.
- Mouse, keyboard and emulated touch checks covered hint dismissal, focus,
  blocked tricks and private handoff. Holding Confirm left the move open
  with tips on and off. A later tap committed it. The 390 px touch run
  also checked header and page widths from 320 through 768 px.
- A second Security card showed a set worth 4 and a score change of +3.
  Completing the Page–Brin pair showed +6. The checks also covered Numb
  Public, the Mascot, After You and a hand swap. Two clients in a disposable
  room verified private chimes, a silent reconnect and cleanup of stale tips.

These checks used headless Chromium. Physical speaker output, phone hardware
and spoken screen readers remain unverified.

## Repair campaign · 2026-12-19

The starting release was `959140d92d88aa923ec77c50b3217c25fe3a072e`.
The two 5/10 reports below belong to that first development cycle.
This maintenance pass keeps the game, solo bots, room links and server
protocol. It integrates the chief’s portrait commit
`57af5196d71e51b36401a48126d9f8cf40496b93`.

### What changed

- A six-figure practice day uses the game’s own Action, choice, collection
  and draw logic. One recommended control at a time has a visible Next
  marker and an accessible description. Skip starts a fresh game or
  returns to a game that was paused for the lesson.
- Plays, compulsory decisions, collection and host replacement have
  explicit Confirm and Cancel controls. The preview accounts for the
  Spy, the recipient’s pile, visible chains and unknown draws.
- Algorithm Update offers a private interrupt after a rival’s Action
  resolves. Passing resumes the interrupted turn. Judges allow this
  response and a global Locked Replies prevents it.
- Named local seats can share a device with bots. The handoff clears
  private controls and covers the board on blur. An out-of-turn decision
  can trigger a separate handoff.
- Queue seals show the figure’s value to the active player. The Mascot
  retains its printed −2 and “Pass on” because it must go to a rival.
  “Now” includes changes to existing sets and support bonuses before
  triggers. Pile faces, score details, daily totals and final tie
  explanations use the same scoring rules.
- The 50 card slots use 46 static local illustrations. The generic Security
  detail repeats. The grey roles and Chief of Staff remain generic.
  The real-name roster has had no legal review.

### Local evidence before independent review

The [README](README.md#develop) gives repeatable commands. Browser probes
use host Playwright 1.63.0 and Chromium headless shell 1243 with GPU and
proxy disabled. Each uses a loopback server on port 0. The scenarios
fix a deal or opening time and use the real engine and static resources.

- At 390 × 844, the original page could inherit a scroll offset and hide
  the front. A second defect let a wrapping sticky hand cover buttons.
  The regression now scrolls the home page before Play solo and tests
  nine points on the front with `elementFromPoint`. The line and hand
  scroll horizontally. The header, hand and hints stay in normal flow.
- Checked the home screen, line, targeting, confirmation, 60 px thumbnails
  and enlarged inspection visually. Tests decode every portrait and
  check the card labels, point positions, hit targets and overflow.
- Full local play in Chromium reached a 53–12 solo result on seed 72.
  The 390 px game on seed 195 used Lin, Jules and a bot. It covered
  23 handoffs with empty hand markup, one canceled then played interrupt,
  two day summaries, and a 33–33–19 finish with 10–10–13 figures.
  The two leaders shared the win.
- Two independent browser contexts exercised room creation, joining,
  post-Spy legality, a private interrupt across reload, both play and
  pass outcomes, the host’s refresh and replacement of a departed guest.
- Checks use disposable in-memory rooms. The browser and server close in
  each script’s cleanup path. No public room is used. Automated keyboard
  and accessible-name checks do not replace a screen-reader user study.

### Round 2 findings and follow-up

Both independent critics tested
`1e58800ad2738ce8f97d22b46a9de003b99137c6`. The [rules review](critics-round2-rules.md)
and [presentation review](critics-round2-presentation.md) each scored it
8/10 with no blockers. Those scores apply only to that revision. The
following changes went into the round 3 build.

- Private IPO arrivals now show the same point values as the line, with
  no hidden arrivals in other players’ views. The 60 px pile portraits
  have visible names, including Page and Brin. Plain line cards show
  their titles. Closing a private dialog also clears its hidden heading.
- A transferred Mascot waits outside the score piles. The log records
  the real recipient’s change. Tests exercise Numb Public and the
  Whistleblower while choosing a recipient, after the transfer and in
  previews. Deck checks count the pending figure once.
- Missing targets, a Spy changing the front, a spent Action under
  Locked Replies and an outstanding private choice each get a distinct
  explanation. An impossible move at the front or back no longer asks
  for a distance between 1 and 0.
- Online rejoin treats the initial snapshot as the current position.
  A new day triggers a score dialog during play. Reopening the room
  later in the day skips that old dialog. A closed event stream prompts
  a seat check so a brief outage can recover and a retired seat or
  expired room can return home.
- Returning browsers could combine an old cached module with the new
  board. The stylesheet and original module URLs now carry a common
  version through all nested imports. The new portrait manifest keeps
  its bare URL. The server sends private, no-store for page and code.
  A local warm-cache replay reproduced the missing art on round 2
  and loaded all three title portraits after the change.

Lead verification included 48 passing Node tests, a 400-game sweep of
two to five bots and a separate check of 160 seeded games. In the latter,
4,674 visible collection forecasts and 128 visible After You forecasts
matched actual totals. The 105 forecasts involving hidden draws stopped
at the unknown card. The last daily totals matched all 160 final boards.

At 1280 × 844 and 390 × 844, the decision tests covered the missing
Jeff Bezos target on seed 77, the Spy bringing him to the front on
seed 215573, inaccessible plays during a private choice and the Mascot
with Numb Public on seed 2021. The two-client tests used ordinary local
rooms to check the actual replacement event, a guest returning after
replacement, reload during Day 2 and a locked line on a rival’s turn.
They supplied a single local HTTP 503 to the event stream and a local
404 to the room endpoints to exercise outage and expiry handling.

### Round 3 verification

Frozen revision `d9b6e7b8625fbfd0c7355239aa47bbdaaf4b7fb1` passed
`npm test` in the checkout and in a fresh Git archive. Both runs
passed 48/48 with zero skips. The four browser scripts listed in the
README also passed, including both complete games described above.

Additional one-off checks used only the local engine and loopback API.

- For each of two through five seats, a local client per seat played
  deals 40, 64, 195 and 2508 through the final result. The driver sent
  the same plays to an in-memory game. All 3,777 event frames matched
  the receiving seat’s engine view across 1,007 moves. At day changes,
  decisions and game end it checked 143 room snapshots and reopened
  the corresponding streams. The 16 games included 10 played interrupts
  and 13 passes.
- For 40 Mascot transfers the recipient varied across every rival seat
  with two to five players, with and without Numb Public and the
  Whistleblower. The predicted changes, intermediate scores, final
  piles and log agreed. A Whistleblower can make the transfer cost
  three points. With Numb Public it instead earns one.
- In the separate 160-game run, all 480 day totals and daily changes
  matched the visible piles and previous totals.

The [round 3 presentation review](critics-round3-presentation.md) scored
9/10 with no blockers. The critic verified the 60 px names, pair scores
and enlarged cards. Phone hints also mention desktop controls. Long
rows require horizontal scrolling. Use right-click or I on desktop
and long-press on touch to inspect.

The [round 3 rules review](critics-round3-rules.md) scored 9/10
with no blockers. The reviewer reproduced the fixes for all five
round 2 findings, checked all 50 distinct Actions, ran 400 full
bot games and matched 3,009 visible collection forecasts in a
separate 100-game run.

The chief also ran all 14 original tests unchanged against this
build. A local browser upgrade from the old release recovered from
a missing room and created another. Two clients and a bot completed
a game with a private interrupt and reloads on Days 2 and 3. Both
clients showed the same shared win. A 390 px game on seed 1066
finished tied at 24 points and the 14–10 figure count broke the tie.

Remaining limits include chronological piles, only a reduced-motion
control in Settings and duplicate online display names. On Node, the
bare and versioned engine URLs load separate modules. Code using
`instanceof IllegalMove` must import it from the same URL as the
throwing function. The current bot does that, and the server handles
move errors without a class check. The browser checks used Chromium
with emulated touch. Physical devices, other browser engines, spoken
screen-reader output and legal clearance remain unverified.

## First development cycle

## Direction (2026-12-18)

- [Direction] UX/onboarding agent → direction-ux.md (verified rules, §9
  ambiguity rulings).
- [Direction] Art direction agent → direction-art.md (1:1 reskin, rosters).
- Owner decisions: solo vs AI **and** online multiplayer; real names;
  `guillotine.harm.org` on proximal; GitHub repo.

## Build (2026-12-18/19)

- Engine + cards + bot (lead), multiplayer server (native subagent),
  stylesheet (native subagent), client (lead).
- `npm test`: engine/deck/scoring, 20 full bot games, server room flow.
- Real-Chromium CDP playtest (lead): solo turns, pending-choice handoff,
  played trick, online host+guest start — all PASS, screenshots inspected.

## Critic round 1 (fresh, on the first playable build)

| Critic | Overall | Axes |
|---|---|---|
| Rules & UX (critics-round1-rules.md) | 5/10 | gameplay 5, UX 4 — 1 blocker, 11 major |
| Presentation & code (critics-round1-presentation.md) | 5/10 | presentation 6, visual fidelity 4, robustness 6 — 1 blocker, 11 major |

### Fixed before ship (each with a regression test or browser check)

- Front of line scrolled off-screen → line anchors to the guillotine end.
- Online seat lost on refresh → sessionStorage seat + reattach; host
  "replace with bot" rescue; room reaping (2h finished / 12h any).
- Robespierre no longer allows banked extra collections.
- Locked Replies: global while face-up, playable in front of anyone;
  blocked set published in Help.
- Master Spy jump is judged before legality, so exactly-moves can't fizzle.
- Day 1 first player is random.
- Dimon/Griffin summon on entering the line.
- Thiel's extra collection works via any collect path (incl. After You).
- Only legal targets glow; exact-distance picker; refusal causes on the
  failing click (judge/embargo/turn); stale online targeting repainted;
  collect race waits for the SSE phase flip.
- Mid-game score breakdown (click any score medallion); front-card effect
  named in the hint; skip-collect button labelled.
- Primary-button contrast; "(you) (you)"; card emblems; bigger medallion;
  keyboard-focusable player targets; Enter key safety; modal Esc/focus;
  security headers + CSP (inline onclick removed); no-cache client assets.

### Known gaps at the first release (historical)

- No scripted tutorial or pass-and-play mode (direction §3/§5.3).
- No off-turn interrupt window for Algorithm Update (own-turn-only ruling
  is published in Help).
- No universal Confirm step before irreversible plays; the big Depose
  button collects in one press from the action step.
- Card art is typographic (name/title/emblem), not commissioned caricature;
  no photographic likenesses.
- Guard/Tragic pile faces show ★/−? (computed values live in the breakdown).
- Tie-break is implemented but not narrated on the results screen.

### First release verification

- `npm test`: 14/14 pass (incl. 6 critic regression tests).
- Browser playtest re-run: all checks PASS; start screenshot re-inspected.
- No new score was recorded for that release after these fixes.
