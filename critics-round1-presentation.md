# Guillotine Redux — Round 1 Critic Report: Presentation & Code

Critic seat: presentation and code quality. No game files were edited; this
report is the only file written in the workspace.

## How this was checked (evidence)

- Server run as instructed on port 8942 (`PORT=8942 NO_PROXY=127.0.0.1,localhost
  node server/server.js`). The shell sandbox gives each command a private
  network namespace, so a detached server is unreachable from later commands;
  the server, health checks, and browser therefore ran inside one harness
  process per capture round, and each harness killed its server when done.
  Health check observed: `HEALTH 200 ok`, server log
  `Guillotine server listening at http://127.0.0.1:8942/`.
- Screenshots taken with the cached Chromium headless shell
  (`~/.cache/ms-playwright/chromium_headless_shell-1243/.../chrome-headless-shell`,
  `--screenshot`, `--virtual-time-budget`), with proxy variables removed and
  `NO_PROXY=127.0.0.1,localhost`. A solo game was started by serving the real
  page through a local proxy that injected one script — set the name to
  "Critic" and click `#soloBtn` (and in one round, click a hand card) — i.e.
  real DOM clicks through the public UI, no engine hooks.
- Screenshots actually viewed as pixels: home at 1280x1000 and 390x844, solo
  game at 1280x1000 (clean re-capture), 1440x1100, and 390x1100. First solo
  desktop capture came back with a dark wash over the main area; a clean
  re-capture of the same state rendered bright, so the wash is treated as a
  capture artifact, not a product defect, and judgments below rest on the
  clean desktop + mobile captures plus `--dump-dom` output (17 cards rendered,
  hint text and card names extracted from the live DOM).
- Code read in full: `public/index.html`, `public/style.css`,
  `public/app.js`, `server/server.js`, `shared/cards.js`, `shared/engine.js`,
  `shared/ai.js`; direction judged against `direction-art.md` §6 and §7.
  Existing tests exist (`test/engine.test.js`, `test/server.test.js`) but were
  not run by this critic (no-code-change seat); findings below are from the
  live build and source, not test results.
- Not verified: a full game to completion, online multiplayer with a second
  human, sound (none in the build), real-device touch, and screen-reader
  output. Statements about those paths are inferred from code and marked so.

## What works (keep)

- Home page is genuinely good: big serif headline ("Heads will roll.
  Figuratively. Legally."), parchment banknote panels, gold-on-ink header,
  and the §6.3 content note present verbatim in spirit
  (`public/index.html:30-32`). It reads instantly as satirical editorial
  cartoon × banknote.
- The hint bar names the current front figure and the next action in plain
  language (`public/app.js:376-412`), and the primary button repeats it
  ("No trick — depose Joe Rogan (4)"). This text channel is what makes the
  game playable despite the blocker below.
- Grey = People finish is implemented as specified: matte newsprint
  background, dashed border, no gold medallion (`public/style.css:378-384`),
  negative medallion dashed red-brown (`public/style.css:340-343`).
- No gore anywhere in the captures: the guillotine is a small silhouette with
  a red zig-zag stock line (`public/index.html:96-105`), collected figures are
  "deposed" portrait minis, the gore-named card is "Fountain of Buybacks"
  (`shared/cards.js:139`).
- Reduced-motion CSS is thorough (`public/style.css:532-542`), focus-visible
  rings exist (`public/style.css:50-54`), cards are real `<button>`s with
  composed `aria-label`s (`public/app.js:130-151`), an `aria-live` region and
  `role="alert"` toast exist (`public/index.html:130-131`).
- Server hygiene basics are present: 64 KB body cap and JSON guard
  (`server/server.js:29,80-103`), path-traversal guard and extension
  allowlist for static files (`server/server.js:481-491`), name length cap
  (`server/server.js:62-68`), engine log capped at 300
  (`shared/engine.js:69-72`), per-view log window of 80
  (`shared/engine.js:667`).

## Defects

### Blocker

1. **The front of the line — the card you will collect — starts off-screen.**
   The line is rendered back-to-front into a horizontally scrolling flex row
   (`public/app.js:220`, `public/style.css:294-298`), so `line[0]` sits at the
   far right end of the scroll box with initial `scrollLeft = 0`. Twelve cards
   at up to 118 px plus gaps (~1,480 px) never fit the ~830 px board. In the
   clean 1280 px solo capture the hint says "Joe Rogan (4) is at the front"
   and the button says "depose Joe Rogan", but Joe Rogan is not visible at
   any size tested; the rightmost visible card is a mid-line figure clipped
   mid-name ("David C…"), and the gold `.front` ring (`public/style.css:400`)
   is on the hidden card. On the 390 px capture only ~2.5 line cards show and
   the front is again off the right edge. §6.1 demands queue-first
   readability; on turn one, at desktop and mobile widths, the single most
   important card fails it. The text hint compensates, which keeps the game
   playable, but a first-time player cannot see what they are deposing, cannot
   see the front card's effect text (e.g. an Unpopular Judge ban), and gets
   no scroll affordance beyond a thin scrollbar. Fix direction: anchor the
   front at the guillotine (e.g. scroll the line to its end on render, or lay
   the front card out in normal flow beside the guillotine and scroll only
   the remainder).

### Major

2. **No emblem art: every card is text-only.** §6.1 asks for one oversized
   prop per noble readable at 60 px and a mask-like face; the build ships
   name + title + effect + category ribbon only (`public/app.js:135-148`).
   As pixels, a purple row is five near-identical lavender-white rectangles
   distinguished only by 12 px names. This is the largest Visual fidelity
   gap: the joke has to be read, never seen, and thumbnail scanning of the
   line (the core verb) is pure text parsing.
3. **Effect text clips inside the card.** `.fx` is 0.64 rem (~10 px) clamped
   to 4 lines over a fixed bottom ribbon (`public/style.css:355-359,360-366`;
   card bottom padding 1.55 rem at `public/style.css:326`). In the clean
   desktop capture Erik Prince's spy text is cut ("…whenever an Action /
   card is played", last line half under the ribbon) and Offshore Support's
   "figure." sits half-hidden behind "DIRTY TRICK · STAYS IN PLAY". §6.1:
   "effect text … at a size that survives the queue view". At 10 px, clipped,
   it does not; players must open inspect to learn common effects.
4. **Hand-card names truncate to first words on mobile.** Name clamp is 2
   lines (`public/style.css:344-349`), yet the 390 px capture shows "Extra",
   "Tripped on", "The", "Posted" — a player cannot tell "The Mysterious
   Benefactor" from "The Perp Walk, Reversed" without inspecting each card.
   Combined with #3, the hand on a phone is effectively icon-less and
   label-less.
5. **Primary home buttons fail contrast and look disabled.**
   `.mode-card .mode-cta { color: var(--gold-dark) }` (`public/style.css:185`)
   has the same specificity as `.btn.primary` (`public/style.css:104-107`)
   and comes later, so "Play solo" / "Create room" render gold-dark
   (#9a7b1a) text on a gold gradient — roughly 2:1. In the home capture both
   primary buttons look greyed-out next to the crisp "How to play" ghost
   button. The two most important controls on the site read as inactive.
6. **Keyboard play dead-ends at player targeting, and Enter is unsafe.**
   Player chips are `<div>`s with click listeners (`public/app.js:160,
   203-210`): every `NEED_PLAYER` trick and the Mascot choice are
   mouse/touch-only, unfocusable, with no role or tabindex. Separately, the
   global Enter handler deposes or ends the trick step whenever it is your
   turn and focus is outside inputs (`public/app.js:543-549`); with focus on
   a card button, Enter is also the button's activation key, so one keypress
   can both select a trick and fire collect, or depose when the player meant
   only to activate the focused control. Full keyboard play is not reliably
   possible.
7. **Modal is not a dialog for assistive tech or focus.** Inspect / Help /
   game-over share a bare overlay div (`public/index.html:123-128`) opened
   by setting `hidden = false` (`public/app.js:416-422`): no
   `role="dialog"`, no `aria-modal`, no focus move on open, no focus trap,
   no focus return on close, and Esc does not close it (Esc only cancels a
   half-aimed trick, `public/app.js:544`). Keyboard users tab into the page
   behind the modal. Focus is also dropped to `<body>` on every state
   update because `render()` rebuilds players, line, hand, and log via
   `innerHTML = ''` (`public/app.js:158,216,239,246`), so each move restarts
   the tab order from the top.
8. **Online seats are lost on refresh, with no recovery path.** The room
   token lives only in a JS closure (`public/app.js:78-99,496-513`); only
   the display name persists (`public/app.js:470-475`). A refresh, crash, or
   phone sleep orphans the seat; rejoining after start is refused
   (`server/server.js:241-244`), and there is no disconnect handling, turn
   timer, or bot takeover, so one dropped player can freeze a room on their
   turn forever (inferred from code; not exercised with a second human).
9. **Rooms and SSE tokens have no lifetime bounds.** Rooms are added to a
   `Map` (`server/server.js:116,229`) and never deleted — no TTL, no
   game-over or empty-room cleanup exists in the file — and room creation is
   unauthenticated and unthrottled, so room state (full engine state per
   room) grows without bound: a slow memory-exhaustion path. The bearer
   token travels in the SSE query string (`public/app.js:87`,
   `server/server.js:316-318`), is compared with `===`
   (`server/server.js:203-206`), and doubles as the engine player id
   (`server/server.js:293-297`). Query-string tokens leak into any proxy or
   server access log that records URLs; with 4-character room codes drawn
   from a 32-symbol alphabet (~1M codes, `server/server.js:21,70-78`) and no
   rate limiting, rooms are also cheaply enumerable. For a friends-and-link
   game this is a robustness/privacy major, not a data-breach blocker.
10. **No security headers / CSP.** `sendJson`, `sendText`, and static
    responses set only content type/length and cache headers
    (`server/server.js:45-60,503-511`). Escaping discipline is otherwise
    good (see #14), but with `innerHTML` used throughout the renderer and an
    inline `onclick` attribute in the game-over markup
    (`public/app.js:450`), a single future unescaped field becomes script
    execution with no second line of defence.
11. **Online "depose" has a fire-and-forget race.** `collectNow()` posts
    `pass`, then checks the module-level `view` and only collects if the
    phase has already flipped (`public/app.js:326-332`). In solo play the
    view updates synchronously; online it updates via SSE
    (`public/app.js:86-96`), so the second step can silently not happen and
    the big button appears to do nothing until clicked again (inferred from
    code; solo path verified live, online path not driven with two seats).
12. **Guillotine gag is the blade itself, and it is tiny.** §6.3 asks for
    one repeated house gag — falling stock line, cut parachute cord,
    toppled statue, or rolling crown — and a silhouette that never acts on
    a person. The build animates the blade dropping 46 px toward the line
    on every collect (`public/app.js:117-121`, `public/style.css:309-310`),
    inside a 56 px SVG whose red stock polyline (`public/index.html:102`)
    reads more like a heart monitor at capture size. There is still no
    gore, so the guardrail holds, but the signature animation contradicts
    the direction's "blade is a metaphor" rule and lands weakly as a joke.
    Copy leans the same way: "Sharpen the blade against…" on the solo card
    (`public/index.html:46`) is bladier than §7.4's depose-the-statue
    framing, though both stay cartoon-metaphorical.

### Polish

13. **Points medallion under spec size on full cards; set icons missing.**
    The medallion is a fixed 28 px (`public/style.css:331-339`). At the
    maximum `--card-w: 118px` (`public/style.css:24`) the card is ~165 px
    tall, so the medallion is ~17% of card height against §6.1's "~20%
    minimum" (it meets spec at mobile sizes, and mini cards sensibly keep
    28 px, `public/style.css:403`). In captures the number is still the
    most legible element on each card — hence polish, not major. The §6.1
    chain-link set icon is absent: Private Security shows an unexplained
    gold "★" and the Count/Countess pair relies on effect text
    (`shared/engine.js:187`, `shared/cards.js:28-29`), and the Tragic
    Figure shows "−?" (`shared/engine.js:188`). A first-time player cannot
    price a ★ card from the queue.
14. **XSS posture: no live sink found, small inconsistencies.** The
    `esc()` helper (`public/app.js:6`) is applied to player names, log
    lines, card text, lobby members, and game-over rows
    (`public/app.js:164,239,448-449,517`), and the server strips control
    characters from names (`server/server.js:62-68`), so a name like
    `<script>` renders as text. Unescaped interpolations that remain are
    static or numeric today: category glyph/label (`public/app.js:141`,
    from `shared/cards.js:6-12`), scores/counts (`public/app.js:164-166`),
    breakdown values and choice counts (`public/app.js:309,448`). These are
    safe only as long as their sources stay server-computed; together with
    the inline `onclick` (#10) they are the places a future field change
    would bite.
15. **Color + shape coding is present but subtle.** Per §6.1, categories do
    pair color with border/frame changes and a glyph (`public/style.css:
    369-384`): purple double border + ♛, blue square-ish + 📡, green
    asymmetric corners + 🏛, red square + double inner ring + 🏦, grey
    dashed + ⌂. In captures the purple/blue separation is clear and grey is
    unmistakable, but at 86 px the frame differences (6 px vs 3 px corner
    radius) are nearly invisible and the glyph lives small inside the
    bottom ribbon rather than as a corner mark; a colorblind player is
    mostly reading ribbon text labels. Ribbon contrast (white on category
    color, `public/style.css:360-366`) is weakest on green (#15803d) and
    grey (#6b7280) at ~4.6–4.8:1 for 10 px text — a bare AA pass with no
    headroom. Direction-conformant in structure, under-powered in
    execution.
16. **Title (flavor) competes with effect in the queue.** §6.1 reserves
    flavor for inspect view; queue cards show the italic title between name
    and effect (`public/app.js:139`, `public/style.css:350-354`). Titles
    carry half the satire ("Cardinal of Cable"), so this is a deliberate
    trade, but at 0.68 rem in `#5c5138` they are the faintest text on the
    card and still cost the effect text its vertical room (#3).
17. **Selected hand card overlaps its own heading on mobile.** The selected
    card translates up 8 px (`public/style.css:398`) inside a hand tray
    whose heading has 0.5 rem clearance (`public/style.css:410-418`); the
    390 px capture shows the first hand row sitting on top of "Your dirty
    tricks". Cosmetic, but it reads as a rendering bug on the most-touched
    surface.
18. **"(you) (you)".** The name is suffixed in JS and again in CSS
    (`public/app.js:164`, `public/style.css:278`); every capture shows
    "Critic (you) (you)". Trivial, highly visible.
19. **Dead layout contract between HTML and CSS.** `#screen-game` declares
    grid areas for `choice`, `controls`, and `hand`
    (`public/style.css:216-233`), but those elements are nested inside
    `.board` in the markup (`public/index.html:92-110`), so the areas do
    nothing and the single-column mobile areas (`public/style.css:513-516`)
    work only because `.board` happens to contain them. Heading styles
    miss similarly: CSS styles `.board h2`, `.side h2`, `.hand-wrap h2`
    (`public/style.css:239-248,417`) while the markup uses `<h3>` and the
    board has no heading at all (`public/index.html:109,112`), which also
    leaves the game screen without a heading structure for screen-reader
    navigation. Nothing breaks visually today; it is fragility debt.
20. **Mobile sticky hint offset assumes a one-row header.** `.hint-bar`
    sticks at `top: 3.6rem` on small screens (`public/style.css:519`), but
    in-game the header wraps to two rows at 390 px (tagline hidden,
    "Leave game" wraps, seen in capture), so the sticky hint can slide
    under the header while scrolling. Also, mode cards and panels behave
    well at 390 px; the remaining mobile cost is #1, #4, and this offset.
21. **Distance picker makes the player guess wrong on purpose.** For
    move cards the UI offers every distance 1–4 and lets the engine refuse
    ("its refusal names the cause", `public/app.js:344-352`) because the
    view omits `mode`/`dist` (`shared/engine.js:654-655`). A first play of
    "Pushed by the Algorithm" (exactly 2) can therefore start with an
    error toast. The refusal message does name the cause, which keeps this
    at polish.
22. **Tone guardrails (§7): holding, with two watches.** The shipped
    roster is the real-names roster (`shared/cards.js:3`), grey cards
    correctly never carry real names (`shared/cards.js:68-75`), and no
    flavor text invents crimes, quotes, or private facts — titles target
    role and public conduct ("Emperor of Everything", "Keeper of
    Loopholes", `shared/cards.js:22-67`), which is §7.1/§7.3-conformant.
    Effect text is mechanical throughout (`shared/cards.js:91-142`).
    Watches: (a) the green bench is heavily one country's current
    office-holders, including two sitting Supreme Court justices as
    "Unpopular Judge" (`shared/cards.js:46-55`) — §7.6 warns the target
    shrinks from "power" to "the other team", and living-officeholder
    cards are exactly the ones §4 says need a legal pass and news-driven
    swaps; (b) "Bad Nun of Influence" for a named living woman
    (`shared/cards.js:40`) is the one card leaning on gender/religion
    costume rather than wealth-conduct (§7.1). Neither breaks the punch-up
    rule as written; both deserve the per-card review §4 budgets for.
    The §7.7 age label (12+) appears nowhere in `public/index.html`; the
    content note itself is present (#keep list). Self-aware executioner
    framing (§7.5) is present in hints and help text.
23. **Small code-robustness nits.** Engine validation is otherwise the
    strongest layer here — `checkPlay` verifies turn, phase, ownership,
    colors, distances (exact vs up-to), blockers and targets with
    cause-naming messages (`shared/engine.js:359-466`), and
    `resolveChoice` validates membership for every choice type
    (`shared/engine.js:303-343`). Gaps found: the `twist` branch checks
    `state.players[payload.player]` without the `Number.isInteger` guard
    its siblings use (`shared/engine.js:455-461` vs `359-365`), so a
    crafted non-numeric player can reach a `TypeError` instead of an
    `IllegalMove` (the server still converts it to a 400,
    `server/server.js:393-396`); `handleMove` validates only `move.type`
    before dispatch (`server/server.js:368-392`), leaving shape-checking
    entirely to the engine, which happens to hold today; SSE accepts
    unlimited concurrent streams per token, each with its own heartbeat
    interval (`server/server.js:331-353`); CSS/JS are served with
    `max-age=3600` and no cache-busting (`server/server.js:507-510`), so a
    deploy can strand browsers on mixed old/new client code for an hour.
    Bot honesty copy is also slightly ahead of the code: the lobby and
    help promise bots "absolutely do not peek" / "never peek at hands or
    decks" (`public/index.html:46`, `public/app.js:463`), and bots indeed
    never read a rival's hand for targeting — but `choosePlay` evaluates
    plays by simulating on `structuredClone(state)` with the full deck
    order and deterministic RNG state (`shared/ai.js:131-149`), i.e.
    perfect knowledge of hidden deck/RNG consequences a human seat cannot
    have. Practically minor; copy should say "don't read your hand", full
    stop.

## Scores

- Presentation: 6/10 — home screen, hint system, log, and banknote theme
  present the game clearly; in-game legibility (#1, #3, #4) and the washed
  primary buttons (#5) hold it back.
- Visual fidelity: 4/10 — palette, ribbons, and grey newsprint finish match
  §6, but text-only cards with no emblem art (#2), an under-scale medallion
  without set icons (#13), faint shape coding (#15), and the blade-drop in
  place of the §6.3 house gag (#12) leave the directed look mostly
  unrealized on the cards themselves.
- Code robustness: 6/10 — a careful engine, consistent escaping, and good
  size caps are let down by unbounded room state, query-string bearer
  tokens, missing security headers (#9, #10), unrecoverable online seats
  (#8), the collect race (#11), and keyboard/modal dead-ends (#6, #7).

## Scores summary

Overall 5, Presentation 6, Visual fidelity 4, Code robustness 6. One
blocker (#1: front of the line off-screen on turn one at every width
tested) caps the overall until the queue itself is readable; the text hint
channel is the only reason the game remains playable around it.

Overall: 5/10
