# Playtest & gate log — Guillotine Redux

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
- Queue seals show the figure’s value to the active player. “Now” includes
  changes to existing sets and support bonuses before triggers. Pile
  faces, score details, daily totals and final tie explanations use the
  same scoring rules.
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
