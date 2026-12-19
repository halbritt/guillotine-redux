# Critic report — Rules, UX, Accessibility & Code (round 3)

- **Checkout:** `/home/halbritt/git/guillotine-redux`
- **Tested SHA:** `d9b6e7b8625fbfd0c7355239aa47bbdaaf4b7fb1` (verified via `git rev-parse HEAD` at start and end; clean working tree; base `959140d92d88aa923ec77c50b3217c25fe3a072e`, art `57af5196d71e51b36401a48126d9f8cf40496b93`, prior round-2 SHA `1e58800ad2738ce8f97d22b46a9de003b99137c6`)
- **Round:** 3 (`post-fix: yes`, `fresh: yes`)
- **Critic:** Independent rules, UX, accessibility & code reviewer (`agent-3993`, Gemini Neon (XHigh))

## How this was tested (commands and results)

All browser tests used Playwright 1.63.0 (`PLAYWRIGHT_MODULE=$HOME/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs`) with Chromium headless shell 1243 (`--disable-gpu --no-proxy-server --disable-dev-shm-usage`), disposable loopback servers on `127.0.0.1:0`, and single-slot admission via `native-admit run --weight 1 --max-wait 480 --label test:guillotine-rules -- mise run host:exec --timeout 6m --weight 1`. No public rooms were used and no deployment ran.

1. **Repo unit/integration suite:**
   - `npm test` → **48/48 pass** (0 fail, 0 skipped, 2.1 s; includes new Mascot transfer, private IPO, zero-distance up-to movement, and browser module-freshness tests).
   - `BOT_GAME_SEEDS=100 node --test --test-name-pattern='progress and conserve' test/engine.test.js` → **1/1 pass** (400 full 2–5 player bot games conserving 50 unique nobles — counting `pendingChoice.uid` during forced Mascot transfer — and 60 unique actions, 18.8 s).
2. **Independent engine, action-coverage, stress & HTTP/API probes** (disposable `127.0.0.1:0` servers, removed after run):
   - **Mascot, IPO, zero-distance & HTTP freshness probe (`5/5` pass):**
     - Verified `The Laid-Off Mascot` (`n:clown`) waits in `state.pendingChoice.uid` outside both piles during forced transfer across 3 scenarios (`Ada` with `Numb Public`, `Ada` with `The Whistleblower` handing to `Bo` with `Numb Public` for `+1 pts`, `Cy` with `The Whistleblower` for `-3 pts`, and `Double Indictment` + `Rival Executioner` deck-top `n:clown`), preserving chooser score, `lastCollected`, and 50-noble conservation.
     - Verified private `Fashionably Late IPO` (`peekAdd`) quotes live active-player `value`/`gain` (e.g., `[["n:guard2",2,3],["n:clown",-2,0],["n:martyr",1,1]]`) while remaining `undefined` in rival views.
     - Verified zero-distance `checkPlay` errors (`"Elon Musk is already at the front."` / `"Larry Ellison is already at the back."`).
     - Verified `Cache-Control: private, no-store` on `/`, `/style.css?v=20261219a`, `/app.js?v=20261219a`, `/shared/*.js?v=20261219a`, `/shared/portraits.js`; `image/webp` + `no-cache` on `/portraits/king.webp`; same-origin CSP (`default-src 'self'`, `img-src 'self'`); `404` on unknown room and `403` on retired/wrong token.
   - **Independent 100-game 2–5 player forecast & conservation stress probe (`seeds 101..125`):** **100/100 games pass**, **3,009/3,009** visible `previewCollection` forecasts matched actual post-collect scores exactly, `64` hidden-draw forecasts stopped cleanly, `89` off-turn interrupts hid identity (`{ type: 'waiting', player: null, yours: false }`), and `100/100` final `dayResults` matched final board scores.
   - **All 50 distinct Action cards (`60` copies) & 50 Nobles probe:** verified deck counts (`purple:15, blue:7, green:10, red:11, grey:7`), portrait paths & alt text, and `checkPlay` + `playAction` execution across all `50/50` distinct Action definitions.
3. **Independent real-Chromium playtests (desktop `1280×900` and touch `390×844`)** (disposable `127.0.0.1:0` servers, removed after run):
   - **Local desktop & touch suite (`8/8` checks pass, `0` `pageerror`s, `7` fresh screenshots inspected directly as pixels):**
     - `scrollY=409` → `Play solo` at both `1280×900` and `390×844`: `scrollY=0`, `frontTop >= headerBottom` (`52/237` desktop, `58/299` touch), 9-point `elementFromPoint` hit-test PASS, zero page overflow, zero clipped cards, zero portrait animations, `7` plain queue cards showing `.ctitle`, and `#screen-game h2` (`"Tribunal table"`) present.
     - `The Laid-Off Mascot` under `Numb Public` (seed `273`, desktop & 390px screenshots inspected): stays `-2` with `.neg` red dashed seal, effect `"Place him in another player's pile."`, footer `"Pass on"`, and `aria-label` citing `"The collector scores zero. Pass it to a rival whose pile determines its value."` while `The Warehouse Picker` shows gold `1` / `"Numb Public gives +1."` / `"+1 now"`.
     - Refusal fixes verified live on both viewports: seed `77` `Let Them Eat Subscriptions` → `"Let Them Eat Subscriptions. Jeff Bezos is not in the line. Choose another trick or Skip Action."` (no Spy mention); seed `10` `Locked Replies` in `collect` step → `"Your trick step is spent. Choose Depose to take the front figure."`; seed `3` `Fashionably Late IPO` (`peekAdd`) displays `["+1 now", "+1 now", "Pass on"]` (screenshot inspected) and hand click shows `"Finish your open decision before choosing a trick."`.
     - Tutorial labeled 60 px pile thumbnails (`imgW=60`, `"Larry Ellison"` visible, zero clipping; desktop & 390px screenshots inspected), `#modalTitle` cleared to `""` on close, and pass-and-play Mascot transfer (seed `4871`) showing `"Give to Ada (-2)"` and Confirm `"Give The Laid-Off Mascot to Ada? Ada goes from 0 to -2 (-2). Bo stays at 0."`.
   - **Online desktop host (`1280×900`) + touch guest (`390×844`) suite (`2/2` checks pass, `0` `pageerror`s):**
     - Offline replaced guest (`403` recovery): guest disconnects, host replaces guest with bot, guest returns to `?room=CODE` → automatically clears `sessionStorage['gr-room']` and `#joinCode`, hides `#roomStatus`, returns to `#screen-home`, and displays `"This seat is no longer available. The host may have handed it to a bot."`.
     - Expired/missing room (`404` recovery): stale `sessionStorage['gr-room']` for `ZZZZ` → clears `sessionStorage` and `#joinCode`, returns to `#screen-home`, and displays `"This room has expired or closed. Start a new room or join another."`.
     - Day-2 reload suppression: played Day 1 through Day 2 transition; guest reloaded on `Day 2/3 · 12 in line · 26 in deck` with `modalVisible=false` (no stale Day 1 modal replay).
4. **Supplemental built-in browser suite** (all 4 scripts run sequentially inside the same single `native-admit` slot):
   - `test/browser-client.mjs` → **PASS** (`1280×844` and `390×844`, including transitive `?v=20261219a` module-graph check, labeled pile minis, and `#modalTitle` clear on `blur`).
   - `test/online-browser.mjs` → **PASS** (`1280×844` and `390×844`, including offline `403` recovery, live `replaced` event, transient `503` outage reconnect keeping seat, `404` expiry, Day-2 reload suppression, and `Locked Replies` on rival's turn).
   - `test/decisions.mjs` → **PASS** (`1280×844` and `390×844`, including seeds `77`, `219`, `7`, and post-Spy `215573` unavailable explanations, seed `3` IPO refusal, and Mascot + `Numb Public`).
   - `test/playthrough.mjs` → **PASS** (`1280` solo `53–12`; `390` mixed 3-seat `33–33–19` narrated shared win with `23` private handoffs, `1` interrupt, `2` day summaries).
5. **Source inspection:** Audited full diff `1e58800..d9b6e7b` across `shared/engine.js`, `shared/ai.js`, `shared/cards.js`, `shared/tutorial.js`, `server/server.js`, `public/app.js`, `public/index.html`, `public/style.css`, `README.md`, `playtest.md`, `deploy/guillotine.service`, `deploy/build-site`, and `test/*.{js,mjs}`.

## Limitations

- Automated Chromium keyboard, ARIA, and hit-test checks do not replace real screen-reader software (NVDA/VoiceOver) or physical phone hardware testing.
- Only local disposable `127.0.0.1:0` rooms were exercised; no production URL or public rooms were tested.
- As disclosed in `README.md`, `art/README.md`, and `playtest.md`, the real-name roster and generated likenesses have had no legal review or human caricaturist pass.

## Round 2 defect resolution (all 5 verified fixed)

1. **`The Laid-Off Mascot` (`n:clown`) under `Numb Public` / `The Whistleblower` (`shared/engine.js:199-208, 426-435, 794-810`; `shared/ai.js:43`; `public/app.js:290-303, 503-515`):** Fixed. The Mascot now waits in `state.pendingChoice.uid` outside both piles until a rival is chosen, leaving the chooser's score and `lastCollected` untouched; queue and IPO cards always quote printed `-2` / `"Pass on"`; each rival's transfer button shows that rival's live score delta (`Give to Ada (-2)`), Confirm quotes both players' outcomes, and the log records the actual recipient's change.
2. **Offline replaced (`403`) / expired (`404`) online guest reload (`public/app.js:149-179`; `public/index.html:23`):** Fixed. `#roomStatus` (`role="status"`) surfaces reconnect status across all screens, terminal `EventSource.CLOSED` verifies the seat via `GET /api/rooms/<code>?token=<token>`, transient `503` outages keep the seat and reconnect, and `403`/`404` clean up `sessionStorage`, clear `#joinCode`, return home, and display a cause toast.
3. **Unavailable noble-targeting refusal copy (`public/app.js:581-600`):** Fixed. Names the real constraint (absent figure/colour/guard, front/back boundary, or exact distance) and mentions Erik Prince only when `spyMoves()` is true.
4. **`Locked Replies` refusal precedence (`public/app.js:629-644`):** Fixed. Precedence is now `gameover` → `pendingChoice` → rival's turn → `collect` (`Depose` vs `End turn`) → `Embargoed` → `Unpopular Judge` → `Locked Replies`.
5. **Hand click during non-discard `pendingChoice` (`public/app.js:632-634`):** Fixed. Displays `"Finish your open decision before choosing a trick."` (or waiting copy for another player's decision).
6. **Additional Round 2 polish items fixed in `d9b6e7b`:** Zero-distance `checkPlay` now names `"already at the front/back"` (`shared/engine.js:522-523`); online rejoin sets `dayShown` from initial snapshot to suppress stale Day modals (`public/app.js:151`); `#screen-game` adds visually hidden `<h2>Tribunal table</h2>`; empty local hand tray reads `"Hands are private."`; `closeModal()` clears `#modalTitle`; 60 px pile thumbnails display legible names; plain line cards show `.ctitle`; private IPO arrivals show live prospective values; and `?v=20261219a` + `Cache-Control: private, no-store` keep returning browsers on one coherent release.

## Revision-specific defects (`d9b6e7b8625fbfd0c7355239aa47bbdaaf4b7fb1`)

### Blocker

None.

### Major

None.

### Minor

None.

### Polish

- **Node ESM dual-module instantiation from `?v=20261219a` specifiers (`shared/engine.js:6`, `shared/ai.js:8`, `shared/tutorial.js:3`):** Browser imports are coherent (`public/app.js:1-4` uses `?v=20261219a` consistently), but in Node.js `server/server.js` and `test/*.js` import bare `../shared/engine.js` while `shared/ai.js` and `shared/tutorial.js` import `./engine.js?v=20261219a`, loading two distinct module instances (`IllegalMove` class identity differs across the boundary). No live bug occurs today because `server.js` catches all errors generically and `ai.js` imports both `checkPlay` and `IllegalMove` from the same specifier, though future callers catching `IllegalMove` across `botStep`/`createTutorial` would miss `instanceof`.
- **Chronological piles & minimal Settings vs `direction-ux.md` §5.1/§6.2/§7.4:** Piles render chronologically (now with labeled 60 px portraits and live values, plus one-tap itemized score breakdown) rather than colour-grouped with per-colour subtotals; Settings provides `Reduce motion` only (no bot difficulty/speed or hint toggles); online lobby permits duplicate guest display names unlike local pass-and-play.
- **Disclosed legal-review note:** Real-name roster and generated likenesses have had no legal or human caricaturist pass (documented in `README.md`, `art/README.md`, `playtest.md`).

## Scores

- **Gameplay & rules:** 9/10 — Zero open rules defects across all 50 nobles, 60 actions, A1–A12 rulings, Mascot forced-transfer accounting, private IPO quotes, A5/A9 interrupts, Spy timing, live variable scoring, and view-only bots (48/48 Node tests, 400-game sweep, 100-game / 3,009-forecast exact match stress probe, 50/50 action sweep); minor wishlist omission of configurable bot difficulties / setup rulings toggles keeps it at 9.
- **UX, onboarding & accessibility:** 9/10 — All five Round 2 UX/copy/Mascot/recovery defects resolved and verified on desktop `1280×900` and touch `390×844` with zero clipping, overlap, or page errors; guided tutorial, Confirm/Cancel, pass-and-play privacy, §3.3 keyboard/focus management, labeled 60 px piles, and plain-card titles are cohesive; minor §5/§6.2 polish gaps remain.
- **Multiplayer & implementation correctness:** 9/10 — Online `403`/`404`/`503` recovery, Day-2 reload suppression, live replacement, 3-player SSE privacy, CSP, `private, no-store` + versioned module graph, 409 version checks, and clean escaping all verified; minor Node dual-module `IllegalMove` instantiation caveat and duplicate online guest names remain.

Overall: 9/10
