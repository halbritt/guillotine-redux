# Critic report — Rules & UX (round 1)

build: workspace as found 2026-12-18 23:56 PST (no commit hash available in this checkout)
round: 1
post-fix: no
fresh: yes
critic: Rules and UX critic

## How I played

- Started the server myself as instructed (`PORT=8941 node server/server.js`, with
  `NO_PROXY=127.0.0.1,localhost`). The sandbox puts each launch in a private network
  namespace, so a later shell call could not reach that first copy (`curl` exit 7);
  I stopped it and re-drove the same server on port 8941 from inside one probe
  process, then killed it (`SIGTERM` sent, probe exit 0, server stderr clean).
- Solo (engine, exactly as the in-page solo driver runs it): seed 1 game as player 0.
  Played a real move card (Friend of the Founder, Rival Executioner back 1), collected
  Larry Page, watched the bot take a full narrated-in-log turn, then three more rounds
  including three player-targeting cards drawn in play (Succession Fight — removed two
  cards from the bot's hand through the pending choice; Ratio'd on the bot; Appeal
  Granted! returned the bot's last noble to the line). Also hit Rival Executioner and
  Fast Noble chains in live play.
- Online (HTTP API + SSE, room `UJ55`): host + guest, host start with 0 bots, both
  players passed and collected legally (HostAda: Sheryl Sandberg; GuestBo: Larry
  Page). Probed bad token (403), non-host start (403), move before start (400),
  join after start (409), out-of-turn pass (400 "It is not your turn."), card not in
  hand (400), unknown move type (400), and path traversal (404). Scanned both sides'
  SSE frames and snapshots for the other player's hand uids, tokens, and seed.
- Targeted engine probes for disputed rules (Spy timing, Robespierre, General,
  Locked Replies, scoring specials, empty-line/deck edges, pending choices), a
  160-game all-bot termination sweep (2–5 players), one full 5-player game with a
  passive human seat, and the repo suite (`npm test`: 8/8 pass).
- Read `public/app.js`, `shared/engine.js`, `shared/cards.js`, `shared/ai.js`, and
  `server/server.js`, and checked behaviour against `direction-ux.md` §1/§9 and
  `direction-art.md` §1.

Not verified: rendered look, motion, and real-browser clicking. Per the brief I drove
the HTTP API and engine directly and inspected `public/app.js`; every UX claim below
that comes from reading `app.js` rather than from a browser session is marked as
inspection.

## What works (verified)

- Deck math and setup are faithful: 50 nobles, 60 actions, 12 in line, 5-card hands.
- The three-step turn is enforced (one Action max, then collect, then automatic
  draw). Trip grants a real bonus Action. Lobbying Retreat (Political Influence)
  draws 3, collects nobody, and still draws the end-of-turn card.
- Scoring specials are mathematically right in `scorePlayer`: Private Security
  squares (3 guards = 9), Page+Brin pair = 8, Tragic Figure = −1 per grey including
  itself, supports/+2/−2 face-ups apply to the right player, and Numb Public turns
  every grey including Tragic Figure into +1 (direction ruling A11).
- Day rollover opens with the next player in rotation after Robespierre (verified:
  P1 collects Robespierre in a 3-player game, Day 2 opens at P2, rest of line
  discarded). The Action discard reshuffles when the deck runs dry, with a log line.
- No soft-lock found in the engine paths I exercised: Innocent Victim with an empty
  hand creates no pending choice; clown, discard, peek-add, and peek-discard choices
  all resolve for humans and bots; 160 all-bot games and one 5-player passive-human
  game all reached `gameover` with no stalls or errors.
- Multiplayer views and SSE do not leak hidden hands in any scan I ran: rival hands
  are `null` with a count, peek-at-hand cards expose the target hand only to the
  player resolving the choice (a third player's view and SSE frames contained none
  of the target's hand uids), peek-add options reach only the chooser, and neither
  frames nor snapshots contained the seed or another member's token. The server
  authorizes moves by the caller's own seat token, and traversal probes 404.

## Defects

### Blocker

- [blocker][open] **An online seat that refreshes or leaves can never come back, and
  the game then stalls forever.** The browser keeps the room token only in memory
  (`localStorage` stores only the display name), the share link carries just the room
  code, and joining a started game is refused (observed: `POST /join` after start →
  409 "Game already started"). There is no rejoin, forfeit, turn timeout, or bot
  takeover, and rooms are never deleted. Reproduction: (1) create a room, join with
  a second player, host starts; (2) guest reloads the page — they land on the home
  screen with no way back into their seat; (3) when the turn (or a pending choice such
  as the Mascot recipient's) reaches the guest, every other player sees only
  "It's GuestBo's turn" / "Waiting on…" with no recovery control. Fix: persist
  `{code, token, playerIdx}` per room in `sessionStorage`/`localStorage` and rejoin
  on load, plus a host-side "replace with bot" or forfeit for a seat whose SSE is gone.

### Major

- [major][open] **Robespierre (Sam Altman) does not stop chained extra collections.**
  Direction A4: the remaining line is discarded immediately and no further collections
  happen, including extras. Reproduction (engine): line = Sam Altman, Elon Musk, Larry
  Ellison, with one extra collection banked (as Double Indictment Feature leaves it);
  collect. Observed: the collector's pile is `robespierre|king` — Musk is collected
  too, and only Ellison is discarded. `doCollectFronts` keeps looping while collections
  remain; it never checks the day-ending flag that `collectInto` sets.
- [major][open] **Locked Replies (Callous Guards) is inverted and scoped to one
  player.** Direction §1.5/§4.1/A6: while it is face-up in front of any player,
  line-altering Actions cannot be played. The engine (a) refuses to let you play it in
  front of yourself ("Choose another player." — it must be dumped on a rival), and
  (b) blocks only the player it sits in front of. Reproduction: put Locked Replies in
  front of P1, then have P0 play Posted Through It moving a noble 2 forward — it
  succeeds (NO-THROW, line changed); The Mysterious Benefactor (Scarlet Pimpernel)
  also succeeds under a rival's Locked Replies. The Help text blesses the holder-only
  reading as a house ruling, but it still contradicts the direction's published scope,
  and the A6 blocked-card list itself is never published in Help. Inside that scope,
  Double Indictment Feature is also blocked because it is flagged `line: true`, which
  the unpublished list gives the player no way to expect.
- [major][open] **Master Spy (Erik Prince) jumps after legality is checked, so
  "exactly" moves silently move fewer places and the card is still consumed.**
  `playAction` runs `checkPlay` against the pre-jump line, then jumps the Spy, then
  moves the target with clamping. Reproduction: line = Erik Prince (front), Elon
  Musk, Larry Ellison, Bill Gates; play Pushed by the Algorithm (forward exactly 2)
  on Larry Ellison. The Spy jumps to the back first, Ellison now has only Musk ahead
  of him, and the "exactly 2" move passes exactly one figure — no refusal, no message,
  card spent. Direction A8 says the Spy cannot be affected as targeted unless the play
  is still legal after the jump; legality must be re-checked (or first checked) after
  the jump. Targeting the Spy himself with The Crowd Chants a Name also still drags
  him from the back to the front after he jumps, with no callout, so the jump reads
  as a bug rather than a dodge.
- [major][open] **The Day 1 first player is always seat 0.** Across seeds 1–30,
  `current` is always 0. In solo the human opens every game; online the host opens
  every game (observed in room UJ55 and in the log line "HostAda begins"). Direction
  A3 requires a random Day 1 first player. First move in a 12-noble line is a real
  advantage, so this is a standing fairness bug, not a cosmetic one.
- [major][open] **General / Captain of the Guard (Jamie Dimon, Ken Griffin) summon
  their reinforcement when collected, not when they enter the line.**
  `direction-ux.md` §1.5 specifies "add a noble to the back when they enter/are
  revealed". Observed: with Jamie Dimon dealt into the opening line (seed 2), the line
  stays at 12; the extra noble (Larry Ellison in my probe) appears at the back only on
  the turn Dimon is collected. Day length and who benefits from the added noble both
  change. (Flags a deviation from this project's direction wording; if on-collect is
  the intended house ruling, the direction and Help need to say so.)
- [major][open] **Every target glows, legal or not, and "exactly" cards offer illegal
  distances** (inspection of `public/app.js`). Selecting any noble-target card marks
  the whole line `targetable` regardless of colour restriction, already-at-front, or
  whether an exact distance exists; selecting a player-target card glows every rival
  including one with an empty pile for Missing Board Minutes. The distance picker
  deliberately "offer[s] every distance and let[s] the engine judge", so an exactly-2
  card presents 1 and 3 as equal choices and only the toast after the click explains.
  Direction §4.2 requires the opposite: legal targets computed before targeting opens,
  exact cards lighting only nobles that can move exactly that far. Zero-effect plays
  are likewise accepted silently — observed via engine: reversing, shuffling, or
  parachuting a one-noble line consumes the card and the turn's Action with no warning.
- [major][open] **Unplayable hand cards swallow the click into the inspect modal with
  no refusal cause** (inspection). Whenever a hand card is not playable — opponent's
  turn, collect step after the Action is spent, Embargoed (Rush Job) with
  `actionsLeft` 0 — clicking it only opens inspect. The direction §4 rule ("no silent
  greying… every refusal states what can't happen, why, and what to do instead") is
  never reached, even though the engine has cause-naming text for exactly these cases
  (Unpopular Judge at front, Locked Replies, second Action). With an Unpopular Judge
  at the front, hand cards even render as playable and freely enter targeting; the
  player learns about the Judge only from the toast after picking a target and a
  distance. Reproduction: Judge at front, click any trick, click a noble, click a
  distance → toast "Clarence Thomas (Unpopular Judge) is at the front — no Action
  cards may be played. Click Collect." Correct copy, delivered three clicks late.
- [major][open] **There is no Confirm step and no collect preview; the big button
  collects irreversibly from the Action step** (inspection). Direction §2.2/§2.3
  require a preview naming the prize and quoting on-collect effects ("Robespierre —
  the day ends when collected!"), plus Confirm/Cancel at the end of every targeting
  flow. Here, clicking a rival's chip resolves After You/Tough Crowd/swap-hands on
  that click, the last click of Opinionated Moderators executes the reorder, and the
  Action-step button ("No trick — depose X") both skips the Action step and collects
  in one press, as does `Enter`. One misclick deposes the Striking Nurse (−3) or hands
  your whole hand to a rival with an empty hand (swap-hands against an empty hand is
  accepted with no consequence text) with no undo and no consequence wording.
- [major][open] **Live totals cannot be explained mid-game.** The view already carries
  a per-card `breakdown` for every player at all times, but the UI renders it only in
  the game-over modal. The score chip is not clickable, piles are ungrouped with no
  per-colour subtotals, and pile cards display `★` for each Private Security and `−?`
  for the Whistleblower instead of their current computed values (observed in a
  3-guard + pair + tragic pile whose correct total of 10 is underivable from the
  faces shown). There is also no what-if ("collect this Guard: guards become 3 each,
  +5 → 22"). This fails direction §6.1/§6.2 and acceptance item "Palace Guard / pair /
  Tragic scoring is explainable from the breakdown panel alone, mid-game".
- [major][open] **A failed online move leaves stale targeting controls on screen**
  (inspection). `playSel` clears the selection before sending; on API refusal the
  online driver's `emit()` is a no-op and nothing re-renders, so the distance buttons
  stay visible but now call `playSel` with no selection, while solo correctly repaints.
  Relatedly, the Action-step Depose button online depends on the SSE snapshot beating
  the POST response: it sends `pass`, then returns silently if the local view has not
  yet flipped to `collect`, so under that race the click does nothing and says nothing.
  Neither path was exercised in a real browser (see Not verified); both follow directly
  from `takeMove`/`collectNow`.
- [major][open] **No tutorial, no pass-and-play, no seat setup, and most of the
  documented keyboard map is missing** (inspection). The home screen offers only solo
  and online; there is no "Learn in 2 minutes" scripted game (§3.2), no per-seat setup
  or bot difficulty (§5.1), and no same-device hand-off flow (§5.3). Keyboard support
  is `Esc` cancels a selection and `Enter` collects only when nothing is selected — no
  number keys for the hand, no `S`, `H`, or `L`, and `Enter` never confirms a targeted
  card, against the §3.3 map that Help is supposed to ship. A first-time player gets
  the hint bar and one Help modal, which is materially less than the direction's
  acceptance bar ("completes a full first turn using only coach marks").
- [major][open] **Algorithm Update (Confusion in Line) has no off-turn window.**
  Observed: playing it on another player's turn returns "It is not your turn." The
  Help discloses an own-turn-only house ruling, but direction A5 ships a documented
  off-turn exception list with an interrupt prompt, so this remains a deliberate rules
  deviation to resolve against A5 rather than a hidden bug.
- [major][open] **Fast Noble (Peter Thiel) grants his extra front collection only when
  taken by the normal collect step.** Observed: giving him to a rival with After You,
  I Insist puts only Peter Thiel in the rival's pile — the next figure stays in line —
  because the extra collection is implemented inside `doCollectFronts`, not in the
  shared collect path; a Thiel arriving from the deck via Rival Executioner behaves
  the same way. His card text ("Also depose the next figure in line") is unqualified.
  In the same seam, an After You'd Mascot (Clown) makes the *recipient* the chooser,
  who may hand him straight back to the giver (observed), which defeats the dump the
  giver paid a card for. Both need one published ruling and one code path.

### Polish

- [polish][open] **Hint-bar copy is wrong or incomplete in identifiable spots**
  (inspection). With a noble selected for a to-the-front, discard, or replace card the
  hint still says "choose how far (below)"; Opinionated Moderators says "click the
  first 4" when only three figures remain (the engine's own refusal adapts to 3); after
  Lobbying Retreat the big button still reads "Depose Elon Musk (5)" although clicking
  deposes nobody; nothing names the Trip bonus as a bonus Action, the Embargoed cause
  is only in the log, and your own pending choice is announced as "see the amber panel"
  instead of the exact next click (the panel itself does name it). The hint bar also
  never names keys (`S`, `Enter`), against §3.4's examples, and there is no visible
  ①②③ turn tracker.
- [polish][open] **Several engine refusals name no card, cause, or next control.**
  Observed verbatim: swap-hands on yourself → "Choose another player."; Leaked from
  the Archive with an empty discard → "Choose a card from the Action discard pile."
  (does not say it is empty); Community Note with no face-ups → "Choose a face-up
  Action card to discard."; second Action via API → "You cannot do that in the collect
  step." (never names the one-Action rule or the Depose button); out-of-turn →
  "It is not your turn." (no name of whose turn it is). Selection flows for Twist,
  Accounting Error, and empty-discard Leaked likewise dead-end at a Cancel the hint
  never points at when no legal target exists.
- [polish][open] **Day changes and ties are not announced.** A new day appears
  instantly inside the same render — no "Day 1 complete" interstitial, no per-player
  running totals moment, nothing but a log line and the meta text (§2.2/§5.4). At game
  end the results sort by score and crown the winner without ever stating the G3180
  tie-break, so two players can show equal points with only one crowned and no
  explanation (§6.3), even though the tie-break itself is implemented.
- [polish][open] **Lobby and session details.** The online bot fill offers only 0–3
  bots, so a lone host cannot fill to five; starting with fewer than two total players
  is possible to attempt and is explained only by the server's error toast; room tokens
  travel in the SSE/GET query string, where they land in logs and browser history
  (observed in my own SSE probe); and solo runs the full engine state, bot hands
  included, in the page, which is fine against bots but worth a line in Help's
  "bots never peek" claim — the human can.
- [polish][open] **Modal and focus behaviour** (inspection). `Esc` cancels a selection
  but never closes the inspect/Help modal (only the ✕ or a backdrop click does), and
  no focus management moves focus to the first legal target or into the modal, against
  §7.2. The inspect modal is also what silently answers most "wrong" clicks,
  compounding the swallowed-refusal issue above.
- [polish][open] **Stale documentation.** `README.md` still says "Direction phase.
  No game code yet" and lists already-decided questions (real names were chosen per
  `shared/cards.js`) as open owner decisions. Late Arrival's unchosen nobles are
  discarded (observed) with the ruling documented nowhere a player can read.

## Scores

- Gameplay/rules: 5/10 — the core loop, deck math, turn order, day rotation, and
  scoring arithmetic are faithful and the game always finishes, but at least five
  card-level rulings diverge from the direction (Robespierre chaining, Callous
  inversion, Spy timing, General timing, Fast Noble path), Day 1's first player is
  fixed, and the off-turn exception is missing.
- UX/onboarding: 4/10 — the hint bar, cause-naming engine toasts, log, and one-screen
  board make the game learnable, but there is no tutorial or coach marks, illegal
  targets glow, unplayable cards open a modal instead of naming their cause, nothing
  asks for confirmation before irreversible plays, mid-game scores cannot be
  explained, and most of the documented keyboard map is absent.
- Multiplayer integrity (context for the scores above): hidden hands stayed hidden in
  every view/SSE scan, and seat authorization held; the blocker is session fragility,
  not information leak.

Overall: 5/10
