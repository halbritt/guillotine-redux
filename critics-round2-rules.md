# Critic report — Rules, UX, Accessibility & Code (round 2)

- **Checkout:** `/home/halbritt/git/guillotine-redux`
- **Tested SHA:** `1e58800ad2738ce8f97d22b46a9de003b99137c6` (verified via `git rev-parse HEAD` at start and end; clean working tree; base `959140d92d88aa923ec77c50b3217c25fe3a072e`, art `57af5196d71e51b36401a48126d9f8cf40496b93`)
- **Round:** 2 (`post-fix: yes`, `fresh: yes`)
- **Critic:** Independent rules, UX, accessibility & code reviewer (`agent-3993`, Gemini Neon (XHigh))

## How this was tested (commands and results)

All browser tests used Playwright 1.63.0 (`PLAYWRIGHT_MODULE=$HOME/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs`) with Chromium headless shell 1243 (`--disable-gpu --no-proxy-server --disable-dev-shm-usage`), disposable loopback servers on `127.0.0.1:0`, and `mise run host:exec --timeout 3m --weight 1`. No public rooms were touched and no deployment ran.

1. **Repo unit/integration suite:**
   - `npm test` → **44/44 pass** (0 fail, 0 skipped, 2.3 s).
   - `BOT_GAME_SEEDS=100 node --test --test-name-pattern='progress and conserve' test/engine.test.js` → **1/1 pass** (400 full 2–5 player bot games; every step conserved 50 unique nobles and 60 unique actions, exercised off-turn `interrupt`, and terminated cleanly, 28.7 s).
2. **Independent engine & HTTP/SSE API probe** (disposable `127.0.0.1:0` servers, removed after run):
   - **9/9 probe groups executed** covering: `The Laid-Off Mascot` (`n:clown`) line quote & log under `Numb Public` and `The Whistleblower`; complex `Double Indictment` + `Peter Thiel` + `clown` + `Ron DeSantis` + `Robespierre` chains; A5/A9 off-turn `Algorithm Update` with `Embargoed` responder, `Data Broker Deal` handoff, `Tripped` exposing `Unpopular Judge`, and `Scarlet Pimpernel`; 3-way tie with 2 shared winners & 1 excluded; 5 Private Security (=25), `Numb Public` add+remove via `Community Note`, `Offshore Support` via `After You`, `General -> Captain` entry chain via `Rebrand`; Day 1 random opener distribution across 100 seeds for 2–5 seats (`2p:[48,52]`, `3p:[29,41,30]`, `4p:[22,26,29,23]`, `5p:[16,23,25,18,18]`); path traversal (404), 413 >64 KB body cap, 400 malformed JSON/payloads, 405 methods, 409 stale version, CSP/security headers, `.webp` `image/webp` + `no-cache`, 3-player online SSE privacy scan during `interrupt` (zero leaks of hands, tokens, `seed`, or holder identity), and 50-slot / 46-WebP integrity.
3. **Independent real-Chromium playtests (desktop `1280×900` and touch `390×844`)** (disposable `127.0.0.1:0` servers, removed after run):
   - **13/13 checks pass**, **0 `pageerror`s**, **14 screenshots inspected directly as pixels** (`home`, `inspect`, `solo`, `tutorial`, `confirm` on both viewports, plus `handoff-touch`, `clown-numb-desktop`, `online-host-desktop`, `online-guest-touch`, `online-pile-host`):
     - Home showcase portraits decoded (`50` slots / `46` WebPs), inspect modal `role="dialog"` / `aria-modal="true"` / `inert` background / `Tab` trap / `Esc` focus return.
     - Chief `scrollY=409` → `Play solo` regression at both `1280×900` and `390×844`: `scrollY` reset to `0`, front card below `header.top` (`headerBottom=58`, `frontTop=299` on 390px), 9-point `elementFromPoint` hit-test PASS, zero horizontal page overflow, zero clipped cards, zero portrait animations.
     - Full 6-figure guided tutorial (wrong-card refusal, `Posted Through It` → `Larry Ellison` → distance `2` → Confirm, Depose + draw, skip + `Mark Zuckerberg`, skip + `Peter Thiel` chained with `Private Security`, `Day 1 results` modal showing totals/deltas, `Practice complete.`) launched via Help → `Replay tutorial` mid-solo game and returned cleanly to the paused 3-seat solo game via `Return to game`.
     - Private pass-and-play (`Ada`, `Bo`, 1 bot): duplicate-name rejection, empty DOM on `#handoff`, 600 ms post-reveal accidental-tap guard (`"Hand just revealed. Check your choice, then press again."`), `window.blur` auto-cover wiping hand/line/log, zero hand cards rendered during bot turns.
     - Full §3.3 keyboard verification (`1–9`, `S`, `←/→`, `Tab`, safe `Enter` on focused hand card not triggering Depose, `Esc`, `?`/`H`, `L`, `,`, Settings `Reduce motion`, score medallion breakdown modal + focus return).
     - Two-client local online (desktop host `1280×900` + touch guest `390×844`): `?room=CODE` share-link prefill, personalized SSE, private `Algorithm Update` interrupt with host seeing only `"Waiting for a private decision…"` and zero `"Algorithm Update"` text, guest reload mid-interrupt preserving exact seat/hand, 60 px pile mini-card width verified, live host `replace with bot` retiring guest with toast.
     - Targeted edge probes A, B, C, D, and F reproducing the 5 minor revision-specific defects documented below.
4. **Supplemental built-in browser suite** (via `mise run host:exec --timeout 3m --weight 1`, retried on host admission exit 75):
   - `test/online-browser.mjs` → **PASS** (`1280×844` and `390×844`: post-Spy `Martyr Complex` targeting, Confirm/Cancel, online interrupt play & pass across reload, inspect modal focus return across remote redraw, host reload & rescue).
   - `test/browser-client.mjs` → **PASS** (`1280×844` and `390×844`: guided day, `Opinionated Moderators` `Space`+`←/→`+`Space` & tap reorder, pass-and-play interrupt, modal trap, two-client online reload & tutorial return).
   - `test/decisions.mjs` → **PASS** (`1280×844` and `390×844`: `Data Broker Deal` repeat-`Enter` guard, `Numb Public`, `Robespierre` day-end confirm, `After You` → `Thiel`+`Guard`, compulsory choices `Succession Fight`, `Fashionably Late IPO`, `Evicted Tenant`, `Laid-Off Mascot`, and global `Locked Replies`).
   - `test/playthrough.mjs` → **PASS** (`1280` solo full 3-day game `53–12`; `390` 3-seat mixed pass-and-play full 3-day game with `23` private handoffs, `1` interrupt, `2` day summaries, and narrated `33–33–19` shared win with `10–10–13` figures).
5. **Source inspection:** Read in full `shared/engine.js`, `shared/cards.js`, `shared/ai.js`, `shared/tutorial.js`, `shared/portraits.js`, `server/server.js`, `public/app.js`, `public/index.html`, `public/style.css`, `art/brief.js`, `art/portraits.json`, `art/README.md`, `README.md`, `playtest.md`, `deploy/build-site`, and `test/*.{js,mjs}` against `direction-ux.md`, `direction-art.md`, and `critics-round1-rules.md`.

## Limitations

- Automated Chromium keyboard, ARIA, and hit-test checks do not replace real screen-reader software (NVDA/VoiceOver) or physical phone hardware testing.
- Only local disposable `127.0.0.1:0` rooms were exercised; no production URL or public rooms were tested.
- As disclosed in `README.md`, `art/README.md`, and `playtest.md`, the real-name roster and generated editorial likenesses have had no legal review or human caricaturist pass (outside code verification scope).

## What works (Round 1 gaps & Stage A verification)

- **All Round 1 blocker and major rules defects are resolved and verified:**
  - Robespierre (`Sam Altman`) halts chained extra collections across `Double Indictment Feature`, `Peter Thiel`, `Ron DeSantis`, and `After You`.
  - `Locked Replies` is global across all seats (including self-placement), blocks every `line: true` card plus off-turn `Algorithm Update`, leaves non-line cards playable, and publishes the complete blocked list in Help.
  - `Erik Prince` (`Master Spy`) jumps via `lineAfterSpy` before legality, targeting, `rearrange4`, `afterYou`, and collection previews; `Unpopular Judge` blocks Step 1 before the Spy jumps and cannot retroactively cancel a legal play.
  - Day 1 opener is genuinely random across 2–5 seats; `Jamie Dimon` and `Ken Griffin` summon on entry (including setup, `Rebrand`, `Market Crash`, `Extra Private Jet`, `Fashionably Late IPO`, and `Appeal Granted!`) and chain properly; `Peter Thiel` triggers from every collect path; `The Laid-Off Mascot` recipient ruling is documented in Help and explicitly warned in `After You` confirmations.
  - Bots plan exclusively from `viewFor(state, idx)` using an independent synthetic deal (`estimatePosition`), matching `README.md`.
- **Stage A gaps (1)–(6) & portrait presentation:**
  1. **Guided tutorial (`shared/tutorial.js`, `public/app.js`):** Deterministic 6-figure practice day (explicitly labelled `"Practice day · 6 figures instead of 12"`) using genuine hand, targeting, Confirm/Cancel, collection, draw, skip, Thiel+Guard chain, Day 1 modal, `Skip tutorial`, `Keep playing`, and Help → `Replay tutorial` (preserving and returning to paused solo, pass-and-play, or online sessions).
  2. **Reversible Confirm/Cancel:** Covers every Action play (grey, swap hands with card counts, `After You` pricing the actual recipient's pile/chains, `rearrange4` order, face-up score deltas), compulsory choices (`clown`, `discardAction`, `peekAdd`, `peekDiscard`, `interrupt`), Depose previews (chains, Robespierre day-end, hidden deck draw), and host bot-replacement, with `inert` background while open.
  3. **A5/A9 off-turn `Algorithm Update`:** Opens after rival Action + compulsory choices finish, hides card and holder (`{ type: 'waiting', player: null, yours: false }`) from all other seats and logs nothing on pass, allows response under `Unpopular Judge` (A9), blocks under global `Locked Replies`, preserves `Tripped` bonus Action and `Embargoed` state, moves Spy before shuffling, and works for bots, pass-and-play, and online SSE.
  4. **Same-device pass-and-play:** Named seats with duplicate validation, bot support, full DOM scrub on `#handoff`, 600 ms post-reveal tap guard, `blur` + `visibilitychange` auto-cover, out-of-turn choice handoffs, and zero hand cards rendered during bot turns.
  5. **Live scoring & day/tie narration:** Queue cards show individual value + `+N now` pile delta; 60 px pile thumbnails show live computed values (Guards 1..5, Whistleblower −N, Page+Brin 4 each, Numb Public +1); score seal opens full per-card breakdown mid-game; Day 1/2 completion modals show totals and per-day deltas; ties and shared wins are narrated explicitly.
  6. **Keyboard, focus & mobile layout:** Full §3.3 keyboard map (`1–9`, `S`, `←/→` roving tabindex, `Tab`, safe `Enter` with repeat guard, `Esc`, `Space`+`←/→`+`Space` reorder, `I`, `H`/`?`, `L`, `,`), named modal (`role="dialog"`, `aria-modal="true"`, `inert`, `Tab` trap, focus return across remote redraws), 50 portrait slots / 46 local WebPs served as `image/webp` under same-origin CSP with `alt` + `aria-label`, and zero header overlap / clipping / horizontal overflow at `1280×900` and `390×844` (including the `scrollY=409` → `Play solo` regression).
- **Security & multiplayer hygiene:** Zero inline event handlers, consistent `esc()` escaping on all dynamic `innerHTML`, strict CSP (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'`), `nosniff`, `no-referrer`, `no-cache` on client assets/WebPs, `no-store` on API/SSE, 409 stale-version protection, path-traversal blocking, 64 KB body limit, live online refresh/reattach, and live host bot-rescue retiring old tokens cleanly.

## Revision-specific defects (`1e58800ad2738ce8f97d22b46a9de003b99137c6`)

### Blocker

None.

### Major

None.

### Minor

1. **[minor][open] `The Laid-Off Mascot` (`n:clown`) is mispriced in the queue and collect log under `Numb Public` (and `The Whistleblower`)** (`shared/engine.js:199-206, 789-798`; `public/app.js:259-268`).
   - **Reproduction (engine probe & Chromium seed `273`, screenshot `clown-numb-desktop.png`):** Active player plays `Numb Public` while `The Laid-Off Mascot` is in the line. `viewFor` projects `scorePile({ ...active, pile: [...active.pile, 'n:clown'] })`, producing `value: 1, gain: 1` (and with `The Whistleblower` and no `Numb Public`, `gain: -3`). The queue card renders a positive gold **`1`** coin (without `.neg`), effect copy `"Numb Public makes this grey figure worth +1. Pass it to a rival."`, and aria-label `"The Laid-Off Mascot, The Clown, The People, 1 point."`. When deposed, `collectInto` logs `"Ada deposes The Laid-Off Mascot (+1 pts)."` even though Ada cannot keep the card (`previewCollection` and the Confirm dialog correctly show `0` / `"Pass on"`, and actual final score change is `0` for Ada and `−2` for Bo).
   - **Fix:** In `viewFor`, keep `n:clown`'s queue seal at printed `-2` (`gain: 0`) regardless of the active player's `Numb Public`/`Whistleblower`; in `cardEl`, do not replace `n:clown`'s queue text with active-player `Numb Public`; in `collectInto`, omit or zero the misleading collector point delta when `d.effect === 'clown'`.
2. **[minor][open] Offline online guest reloading after host bot-replacement (or room expiry) lands silently on an empty lobby** (`public/app.js:146, 1218-1237, 1348-1353`).
   - **Reproduction (Chromium Probe F, 2-client online):** Guest joins room `C29G`, starts game, goes offline (`about:blank`), host replaces guest with a bot (retiring token → `403`), guest later returns to `?room=C29G` with saved `sessionStorage['gr-room']`. Observed: `enterLobby(saved)` shows `#screen-lobby` (`"Room C29G / Players present: [empty] / Waiting for the host to start…"`), `EventSource` fails with `403`, and `d.es.onerror` writes `"Connection hiccup — the Tribunal is reconnecting…"` to `#hintSub` (hidden inside `#screen-game`). Toast remains hidden and `sessionStorage['gr-room']` is not cleared; user must manually click `Leave game`. (Live connected guests DO receive `event: replaced` and return home with the toast.)
   - **Fix:** Probe `/api/rooms/<code>?token=<token>` (or check `EventSource` `readyState === CLOSED` on `onerror` while `#screen-lobby` is visible) so `403`/`404` clears `sessionStorage['gr-room']`, returns to `#screen-home`, and displays a toast explaining the seat was replaced or the room expired.
3. **[minor][open] Unavailable noble-targeting tricks blame Erik Prince even when he is not in the line** (`public/app.js:553`).
   - **Reproduction (Chromium Probe A, seed `77`, `hasSpy = 0`):** Click `Let Them Eat Subscriptions` when neither Jeff Bezos nor Erik Prince is in line. Observed toast: `"Let Them Eat Subscriptions. No legal target after the Spy moves. Choose another trick or Skip Action."`
   - **Fix:** Mention the Spy only when `spyMoves()` is true; otherwise name the actual constraint (missing target figure/colour, already at front, or insufficient distance) per `direction-ux.md` §4.1.
4. **[minor][open] `Locked Replies` refusal check preempts turn and collect-step refusals** (`public/app.js:580-589`).
   - **Reproduction (Chromium Probe B, seed `10`):** Play `Locked Replies`, enter `collect` step, click `Extra Private Jet` (`line: true`). Observed toast: `"Locked Replies blocks tricks that change the line. Choose another card or Skip Action."` even though Step 1 is already spent (clicking a non-line card in the same state correctly says `"Your trick step is spent (one Action per turn). Click Depose to take the front figure."`). The same ordering also preempts `"It is [X]'s turn"` on a rival's turn.
   - **Fix:** Check `v.pendingChoice`, `v.current !== v.you`, `v.phase === 'collect'`, `v.actionsLeft <= 0`, and `judge` before checking `lock`.
5. **[minor][open] Clicking a hand card during a non-discard `pendingChoice` shows a misleading "Embargoed / Click Depose" toast** (`public/app.js:580-588`).
   - **Reproduction (Chromium Probe C, seed `3`):** Play `Fashionably Late IPO` (`peekAdd`), then click a card in `#hand` while `#choice` is open (`deposeCount = 0`). Observed toast: `"No Action card this turn — you were Embargoed, or your one trick is spent. Click Depose."`
   - **Fix:** Check `if (v.pendingChoice)` first and direct the player to finish the open decision (or wait for the active chooser).

### Polish

- **Raw-API `checkPlay` error text on `upto` move at `max = 0`** (`shared/engine.js:516-518`): throws `"Choose a distance of 1–0 for Elon Musk."` if invoked directly via API on the front card (blocked in the UI by `nobleLegal`).
- **Online reload on Day 2/3 re-opens the last day-end modal with stale opener text** (`public/app.js:195-200`): `dayShown` resets to `0` per page load, so reloading mid-Day 2 displays `"Day 1 complete"` and names the current turn-holder as `"opens Day 2"`.
- **Pile layout vs `direction-ux.md` §6.2:** Score piles render as chronological 60 px mini-card rows rather than colour-grouped with per-colour subtotals (each mini-card does show its live computed score and the breakdown modal provides full math on one tap).
- **Settings & lobby polish vs `direction-ux.md` §5.1/§7.4:** Settings offers only `Reduce motion` (no bot speed/difficulty or next-action-hint toggles); online lobby permits duplicate guest display names (unlike local pass-and-play); pass-and-play displays `"Spectating."` in the empty hand tray during a bot turn; `#screen-game` uses `<h3>` headings without an `<h2>`; and `README.md` / `art/README.md` note that the real-name roster still awaits legal/caricature review before wider commercial/public promotion.

## Scores

- **Gameplay & rules:** 9/10 — All Round 1 rules bugs, deck/conservation invariants, A5/A9 off-turn interrupt semantics, post-Spy legality, live variable scoring, day/tie rules, and view-only bot planning hold under 44 unit/integration tests, 400 multi-seat bot games, and targeted engine probes; deducted 1 for the `The Laid-Off Mascot` + `Numb Public` line/log mispricing and raw-API `1–0` error wording.
- **UX, onboarding & accessibility:** 8/10 — Real guided tutorial with Help replay/resume, universal consequence-specific Confirm/Cancel, private pass-and-play with blur cover & tap guard, complete §3.3 keyboard map with named modal focus trap & focus restoration, clear portraits, and clean `390×844` touch layout represent a huge leap over Round 1; deducted 2 for the three refusal-copy edge bugs, the `clown` + `Numb Public` queue coin display, offline-replaced reload dead-end, and minor §5/§6.2 polish gaps.
- **Multiplayer & implementation correctness:** 9/10 — Personalized SSE privacy (verified in 3-player scans), 409 version checks, CSP/security headers, WebP serving, zero inline handlers, full escaping, live refresh/reattach, and live host bot-rescue are solid; deducted 1 for the offline-replaced/expired reload lobby dead-end and Day-modal reload nit.

Overall: 8/10
