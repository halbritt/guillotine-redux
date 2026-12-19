# Guillotine Redux — UX & Onboarding Direction

> Direction brief only. No game code. Companion to the art-direction brief.
> Source game: *Guillotine* (1998), designed by Paul Peterson, published by Wizards of the Coast; later Avalon Hill / Hasbro reissues.
> Target: faithful web adaptation, 2–5 players, solo-vs-AI and pass-and-play on one device.

---

## 1. Rules baseline — what "faithful" means

Every UX decision below is anchored to the published rules. Where sources disagree, see §9 Ambiguities.

### 1.1 Components and object

- **50-card Noble deck** and **60-card Action deck**, shuffled separately. Each player is dealt **5 Action cards** to start. Discard piles sit beside each deck. [1][2][3]
- **Object:** collect the most points by beheading (collecting) important nobles. [1][2][3]
- **Players:** 2–5. **Length:** ~30 minutes on tabletop. Ages 12+ on the box. [2][4]

### 1.2 The line and the three days

- Play is divided into **three "days."** At the start of each day, deal **12 Noble cards face-up in a line**. The end nearest the guillotine standee is the **front of the line** — the next noble to be collected. In the printed rules the line runs left-to-right with the guillotine at the **right** end. [1][2][3]
- Players keep their Action hands, any face-up "in front of you" Action cards, and their collected Noble score piles between days. [1][5]
- A day ends when a player **starts a turn facing an empty line** (or when a day-ending card resolves, see §1.5). A fresh 12 are then dealt. The player who would have taken that empty-line turn opens the new day; equivalently described as "the player to the left of the person who started the previous day" starts the next day. First player on Day 1 is random in the 1998 rules; the Avalon Hill G3180 reissue says youngest starts, turns pass to the left. [1][3][5][6]
- After Day 3 ends, the player with the highest total wins. [1][2][3]

### 1.3 Turn structure — the core loop

Every turn is the same three steps, in order. This is the loop the whole UI is built around: [1][2][3][5][6]

1. **Play an Action card (optional, at most one).** Resolve its text fully. Action cards move nobles forward/backward in line, add/remove nobles, draw extra cards, grant points, attack other players, and so on.
2. **Collect the first (front) Noble in line.** Place it face-up in your score pile. Score piles stay face-up and inspectable at all times. Resolve any "when collected" text on that Noble (red banner text in the reissue).
3. **Draw one Action card** — whether or not you played one in Step 1. There is **no hand limit**; hands grow over the game. [5][6]

Then the next player to the left takes the same three steps.

Worked example from the rulebook: line front-to-back is Duke (3), Martyr (−1), Fast Noble (2), Archbishop (4). The active player plays **L'Idiot** ("move a noble forward up to 2 places"), advances Fast Noble to the front, collects Fast Noble — whose own text grants an additional collection from the front — and so also collects the Duke, for 5 points, then draws an Action card. [1][2]

### 1.4 Noble categories and scoring

Nobles carry a printed point value (lower corner) and fall into **five colour-coded categories**: [4][7][8]

| Colour | Category | Character |
|---|---|---|
| Blue | Church | Cardinal 5, Archbishop 4, Bad Nun 3, Bishop 2, Heretic 2, Wealthy Priest 1 (×2) |
| Red | Military | Master Spy 4, General 4, Colonel 3, Captain of the Guard 2, Lieutenant 2 (×2), Palace Guard * (×5) |
| Purple | Royal / Aristocracy | King Louis XVI 5, Marie Antoinette 5, Regent 4, Robespierre 3, Duke 3, Baron 3, Lady 2, Lord 2, Count 2, Countess 2, and others |
| Green | Civic / Bureaucracy | Governor 4, Mayor 3, Councilman 3, Tax Collector 2, Land Lord 2, Unpopular Judge 2 (×2), Rival Executioner 1, Sheriff 1 (×2) |
| Grey | People / Negative | Hero of the People −3, The Clown −2, Martyr −1 (×3), Innocent Victim −1, Tragic Figure * |

Most nobles are worth a flat **1–5 points**; grey nobles are **negative** and are the ones players manoeuvre to avoid or dump on opponents. [4][7]

**Variable / set scoring** (must be surfaced live in the UI, not just at game end):

- **Palace Guard (×5, red):** each Guard is worth the **number of Guards in your pile** — so 1 Guard = 1, 2 = 4, 3 = 9, 4 = 16, 5 = 25 total. [4][7][8]
- **Count & Countess (purple, 2 each):** worth **+2 extra each if you hold both** — the pair totals 8 instead of 4. [7][8]
- **Tragic Figure (grey):** worth **−1 per grey noble in your pile, including itself**. [7][8]
- **Persistent Action-card bonuses** held face-up "in front of you" modify final scoring, e.g. Military Support (+1 per red), Civic Support (+1 per green), Church Support (+1 per blue), Fountain of Blood (+2 flat), Indifferent Public (grey nobles count as +1 each instead of their printed value), Tough Crowd (−2 to an opponent), Foreign Support (draw when collecting purple). [7]

Final score = sum of Noble values (with the variable rules above) **plus/minus any Action-card scoring effects still in front of you**. Highest total wins. [2][3]

### 1.5 Action-card families (60 cards)

The deck is mostly one-shot effects resolved immediately, plus a handful of persistent cards placed face-up in front of a player. Families the UI must support as distinct interaction patterns: [7]

- **Forward movement:** move a noble forward exactly/up-to 1, 2, 3, or 4 places (Pushed, L'Idiot, Stumble, 'Tis a Far Better Thing, Ignoble Noble, Was That My Name?), including colour-restricted variants (Military Might = red, Civic Pride = green, Majesty = purple).
- **Backward movement:** Fainting Spell, Friend of the Queen; Trip (back 1 + play an extra Action card).
- **To-the-front effects:** Let Them Eat Cake (Marie Antoinette), Lack of Faith (any blue), Forward March (any Palace Guard), Public Demand (any noble).
- **Whole-line effects:** Bribed Guards (front → back), Opinionated Guards (reorder first 4 freely), Milling in Line (randomise first 5), Escape! (randomise line, discard 2), The Long Walk (reverse line), Mass Confusion (return line to deck, reshuffle, re-deal same count), Confusion in Line (randomise line, playable off-turn under conditions — see §9).
- **Line size:** Extra Cart (add 3 from deck to back), Late Arrival (peek top 3, add 1), Fled to England (discard any 1), Clothing Swap (discard 1, replace from deck), Double Feature (collect an extra noble this turn), After You… (front noble goes to another player's pile instead).
- **Hand / deck:** Political Influence (draw 3, skip collecting), Rat Break (take any card from Action discard), Rain Delay (all hands discarded and re-dealt).
- **Attacks on a player:** Tough Crowd (−2), Missing Heads (lose a random collected noble), Missed! (last-collected noble returns to back of line), Clerical Error (trade a noble), Lack of Support (look at a hand, remove a card), Infighting (opponent discards 2 of your choice / chosen cards), Forced Break (everyone discards randomly), Information Exchange (swap hands), Rush Job (target cannot play an Action next turn), Callous Guards (while face-up, line-altering Actions cannot be played), Twist of Fate (discard a face-up Action card).
- **Day control:** Scarlet Pimpernel (discard remaining line; day ends after your turn).
- **Noble-side triggers** that fire on collection or presence: Fast Noble (collect one extra), Rival Executioner (also take top of Noble deck), Robespierre (day ends immediately on collection — remaining line discarded; collector still finishes the turn and draws), Master Spy (jumps to back of line whenever an Action card is played), General / Captain of the Guard (add a noble to the back when they enter/are revealed), Unpopular Judge (no Action card may be played while at front), The Clown (goes into another player's score pile), Innocent Victim (collector must discard an Action card), Lady / Lord (draw an extra Action card on collection). [7][9]

### 1.6 Win, ties, deck exhaustion

- **Tie-break:** the 1998 WotC rulebook states no tie procedure. The Avalon Hill G3180 reissue and later summaries break ties by **most Noble cards collected** (grey and promo nobles count toward the count; Action cards do not). Redux should adopt the G3180 rule and say so in Help. [6][8][10]
- **Action deck empty:** official FAQ — reshuffle the discard pile into a new Action deck. If the discard pile is empty, cards that need it (e.g. Rat Break) simply cannot be played. Some groups house-rule against reshuffling to protect Rat Break's value; Redux follows the FAQ and reshuffles, with an on-screen notice. [9][11]
- **Noble deck:** 50 nobles, 36 dealt across three days (12 × 3), plus extras added by cards — the deck is not expected to run dry in normal play. If an effect asks for a noble and the deck is empty, that part of the effect does nothing (see §9).

---

## 2. Faithful core-loop adaptation for web

### 2.1 One screen, one line, one active decision

Guillotine's charm is that the entire game state fits on a table: one line of ≤12+ nobles, your hand, everyone's face-up score piles. The web adaptation keeps **everything on one screen with no scrolling during play** at desktop sizes, and a single-column reflow on phones (line first, hand docked at bottom).

Recommended layout (landscape-first, works in portrait):

```
┌──────────────────────────────────────────────────────────────┐
│ Day 2 of 3 · Line: 9 left · Turn: YOU        [?] [⚙] [Log]  │  ← status bar
├──────────────────────────────────────────────────────────────┤
│ Opponents row: avatar · score so far · hand count · badges │
├──────────────────────────────────────────────────────────────┤
│  BACK of line ── [12][11][10] … [3][2][FRONT] ▶ 🪓 GUILLOTINE│  ← the line
│        "Front = next to be collected" hint under FRONT card │
├──────────────────────────────────────────────────────────────┤
│ Your score pile (grouped by colour, running total)         │
├──────────────────────────────────────────────────────────────┤
│ YOUR HAND (Action cards)        [Skip Action] [Collect ▶]  │  ← action dock
│ Turn tracker: ① Play Action → ② Collect → ③ Draw           │
└──────────────────────────────────────────────────────────────┘
```

- **Front of line is on the right**, matching the printed rules, with the guillotine graphic anchored at the right end. A persistent micro-label "FRONT — collected next" sits under the front card. Left-to-right readers instinctively read the left card as "first," so the label never disappears; it is reinforced in onboarding (§3) and by the Collect preview (§2.2).
- The **turn tracker** (① Play Action → ② Collect → ② Draw) is always visible, with the current step highlighted and completed steps ticked. Draw is automatic (see §2.2) but still shown, because "did I draw?" is the most common tabletop bookkeeping error.
- **Score piles are open information** in the original ("All collected noble cards are left faceup… Other players are allowed to check out the nobles you've collected"). [2] So: opponents' piles are inspectable at any time (hover/tap to expand), and every player's running total is shown live. Only Action hands are hidden.

### 2.2 Turn state machine — faithful but forgiving

The engine enforces the exact 3-step order, but the UI collapses bookkeeping the tabletop game leaves to memory:

| Step | Tabletop | Redux web behaviour |
|---|---|---|
| ① Action (optional, max 1) | Player announces and resolves card | Playable cards in hand are **raised/lit**; unplayable ones are dimmed with a reason (§4). `Skip Action` button always available. Playing a card opens its targeting flow (§2.3). After resolving, step ① ticks and can never be revisited that turn (except via Trip / extra-action effects, which re-light step ① with a "Bonus Action" pill). |
| ② Collect | Take front noble | Single **Collect** button + clicking the front card both work. Before committing, a preview banner names the prize: "Collect **Marie Antoinette · 5 pts · Royal**?" with any on-collect effect quoted ("Robespierre — the day ends when collected!"). Collection animation: card slides to guillotine, blade drops (skippable / reduced-motion safe, §7), card flies to score pile, total ticks up with a breakdown tooltip. |
| ③ Draw | Draw 1 Action card | **Automatic** immediately after collection resolves (including chained extra collections from Fast Noble / Double Feature). The new card fans into the hand with a brief highlight. Automation is safe here because drawing is mandatory and choiceless in the rules. |

- **Undo:** allowed freely **while still in Step ① targeting** (cancel a card, change a target). Once an Action card has resolved or a Noble has been collected, no undo — opponents (human or AI) may have seen information. State this in Help: "You can take back a card until it resolves. Collected heads stay collected."
- **Chained collections** (Fast Noble, Double Feature, Rival Executioner) resolve as a sub-sequence inside Step ②: each extra collection gets the same preview treatment, and the banner counts down "Extra collection 1 of 1." If the line empties mid-chain, remaining extra collections are lost and the banner says why ("Line is empty — no noble left for the extra collection").
- **Day transition** is a distinct interstitial: "Day 1 complete" → per-player day scores and running totals → "Day 2 — 12 new nobles line up" → deal animation → new first player announced. Hands and piles visibly persist across the interstitial so players learn nothing resets except the line.
- **Game log:** every play, collection, trigger, and score change is appended to a collapsible log ("Ana played Pushed: Duke forward 2 → front. Ana collected Duke (+3). Ana drew a card."). This is the audit trail that replaces table talk, and it's how pass-and-play users catch up after handing the device over.

### 2.3 Targeting patterns (one grammar for all 60 Action cards)

Every Action card resolves through the same four-beat grammar so players learn targeting once:

1. **Select** the Action card in hand (click/tap, or number key — §3.3).
2. **Card enlarges** with its full text and an instruction line that names the next click: e.g. "Now **click a noble** to move forward exactly 2 places. Legal targets are highlighted."
3. **Choose targets** — legal targets glow; illegal ones are inert. For movement cards, hovering a target shows **ghost arrows** previewing the resulting line order before commitment. For "reorder first 4" (Opinionated Guards), enter a dedicated arrange mode: drag (or click-to-pick-up, click-to-drop; arrow keys on keyboard) then **Confirm order**.
4. **Confirm / Cancel** — every targeting flow ends in explicit **Confirm** (`Enter`) and **Cancel** (`Esc`) controls. Nothing resolves on a single stray click except self-only, targetless cards (e.g. Fountain of Blood), which still show a one-line confirm ("Play Fountain of Blood for +2 at game end?").

Player-targeting cards (Tough Crowd, Clerical Error, Information Exchange…) highlight opponent avatars in step 3. Cards with random effects (Milling in Line, Escape!, Forced Break, Missing Heads) animate the shuffle/discard and then **pause on the result** with a "Result of Escape!: …" summary so randomness never feels invisible or rigged.

### 2.4 What stays physical-feeling

- Cards look and behave like cards: fan in hand, slide in line, stack in piles (art direction's call on style). No abstract list views during play.
- No timers by default. Tabletop Guillotine is untimed; an optional turn timer belongs in Settings for pass-and-play groups that want one, off by default.
- No mid-game shop, meta-progression, or altered card pool in the faithful mode. If variants ship later, gate them behind a clearly-labelled "Variants" toggle at game setup, never mixed silently into the classic rules.

---

## 3. First-run onboarding — name the exact control every time

### 3.1 Principles

1. **Teach by doing, inside a scripted first game** — not with a rulebook dump. First launch goes: Title → "New player? **Learn in 2 minutes** (recommended)" / "I know Guillotine — skip to setup." Skipping is one click and always respected; Help (`?` / `H`) replays any lesson later.
2. **Every instruction names the control, key, and target.** Never "play a card." Always "**Click L'Idiot in your hand below** (or press `2`)." On touch devices the same string renders as "**Tap L'Idiot in your hand below.**" Detect pointer type once and render the matching verb everywhere (hover phrasing is banned on touch).
3. **One new concept per beat, confirmed by the player's own action** before the next beat appears. Coach marks point at the real control and the rest of the UI dims; the highlighted control remains fully functional — the tutorial never fakes a click.
4. **Coach text is short, imperative, and ends with the payoff.** "Click **Collect** (or press `Enter`). The Duke joins your score pile: +3 points."
5. **Exit and resume:** `Esc` or "Skip tutorial ✕" exits at any beat into a fresh real game. Progress is remembered per lesson, so returning players aren't re-taught what they've done.

### 3.2 The scripted tutorial game (deterministic deal)

A fixed, stacked game vs one gentle AI ("Citizen Bot") guarantees every teaching moment occurs. Approximate script:

| Beat | Game state (stacked) | Coach mark text (desktop wording) | Concept landed |
|---|---|---|---|
| 0 Welcome | Line dealt, player's turn | "Welcome to the Revolution! The line of nobles is in the middle. The noble on the **right, next to the guillotine**, is collected next. **Click Got it** (or press `Enter`)." | Board reading; front = right |
| 1 See the prize | Front = Martyr (−1); 3rd = Duke (3) | "Right now you'd collect the **Martyr: −1 point**. Grey nobles *cost* points. Good executioners fix the line first — that's Step ①." | Negative nobles; why Actions exist |
| 2 Play an Action | Hand contains L'Idiot in slot 2 | "**Click L'Idiot in your hand** below (or press `2`). It moves a noble forward up to 2 places." | Step ①; hand interaction; number keys |
| 3 Target the noble | Legal targets lit; Duke arrow-preview on hover | "**Click the Duke** in the line. The arrows preview where everyone ends up — Duke moves to the front." → then "**Click Confirm** (or press `Enter`)." | Targeting grammar; ghost preview; confirm/cancel |
| 4 Collect | Duke now front | "Step ②. **Click Collect** on the right (or press `Enter`). You always collect the front noble — now it's the **Duke, 3 points**." | Step ②; mandatory front collection |
| 5 Draw + score | Auto-draw animates; pile shows Duke | "Step ③ happens automatically: you drew a new Action card. Your score pile (bottom) shows the Duke and your total: **3**. Piles are public — **click Citizen Bot's pile** above to peek at theirs any time." | Step ③; score pile; open information |
| 6 Skip an Action | Next turn; front is already a 4-pointer; hand has nothing useful | "The front noble is already worth **4**. Save your cards: **click Skip Action** (or press `S`), then **Collect**." | Action is optional; hand management |
| 7 Read a banner noble | Fast Noble reaches front on Bot's turn or player's | "Some nobles have **red banner text** that triggers when collected. Fast Noble lets its collector take the *next* noble too. Watch for banners before you Collect." | On-collect effects; preview banner |
| 8 Score sets | Player collects / is shown a Palace Guard | "Palace Guards score as a set: **each Guard is worth the number of Guards you hold** (1→1, 2→4, 3→9…). Your pile tooltip does this maths live — **hover/tap your total** to see the breakdown." | Variable scoring; live breakdown |
| 9 Days & winning | Line nearly empty in scripted short Day 1 (tutorial uses a shortened line and says so) | "When the line runs out, the **day ends** and 12 fresh nobles line up. You keep your hand and your heads. After **Day 3**, highest total wins. **Click Finish Day 1** to see it happen." | Day structure; persistence; win condition |
| 10 Graduation | Day-2 interstitial shown | "That's the whole game: ① fix the line, ② take the front head, ③ draw. **Click Start a real game**, or keep playing this one — Citizen Bot doesn't mind." | Hand-off to setup (§5) |

Notes:

- The tutorial line may be **8 nobles** for pace, explicitly labelled "Tutorial day — real days line up 12." Never silently change a rule while teaching it.
- If the player clicks something unexpected mid-beat, don't scold: the coach mark pulses and repeats the instruction with the control name ("That collects the Martyr for −1. To fix the line first, **click L'Idiot in your hand**."). One hard block only: prevent Collect at Beat 2–3 until the Action lesson completes, with the reason stated (§4 pattern).
- After the tutorial, **contextual first-time hints** continue silently in real games: first time a card type appears (first persistent card, first player-target, first random effect, first Robespierre in line), a one-line toast explains it once, then never again. All toasts dismiss with any click or `Esc` and are replayable from Help → "Card glossary."

### 3.3 Complete control map (ship in Help; every onboarding string references this)

| Action | Mouse | Touch | Keyboard |
|---|---|---|---|
| Select Action card in hand | Click the card | Tap the card | `1`–`9` (hand position, left→right; `←`/`→` + `Enter` also works) |
| Read a card fully | Hover 400 ms or right-click | Long-press | Focus with `Tab`/arrows; card text is in the accessibility label |
| Skip Step ① | Click **Skip Action** | Tap **Skip Action** | `S` |
| Choose a noble / player target | Click highlighted target | Tap highlighted target | `←`/`→` (or `Tab`) to move focus, `Enter` to choose |
| Reorder (Opinionated Guards) | Drag, or click to pick up + click to drop | Drag, or tap to pick up + tap to drop | Arrows to select, `Space` pick up/drop, arrows move |
| Confirm targeting / Collect | Click **Confirm** / **Collect** | Tap **Confirm** / **Collect** | `Enter` |
| Cancel targeting / close panel | Click **Cancel** / ✕ | Tap **Cancel** / ✕ | `Esc` |
| Inspect any score pile | Click the pile | Tap the pile | `Tab` to pile, `Enter` |
| Open Help / glossary | Click **?** | Tap **?** | `H` or `?` |
| Open game log | Click **Log** | Tap **Log** | `L` |
| End pass-and-play hand-off | Click **I'm [Name] — show my hand** | Tap same | `Enter` |
| Settings | Click ⚙ | Tap ⚙ | `,` (comma) |

Keyboard focus is always visible (strong outline, §7). No action is hover-only, drag-only, or right-click-only.

### 3.4 Persistent "next action" hint bar (onboarding never fully leaves)

A one-line hint bar sits above the hand during the player's turn and always completes the sentence "Next: …" with a control name:

- Step ①: "Next: **click an Action card** in your hand, or **click Skip Action (S)**."
- Targeting: "Next: **click a highlighted noble**. `Esc` cancels — nothing is spent yet."
- Step ②: "Next: **click Collect (Enter)** to take **Duke · 3 pts**."
- Opponent's turn: "Citizen Bot is thinking… **Click Log (L)** to review the last play."

The hint bar can be turned off in Settings ("Show next-action hints"), default **on** for a player's first 3 full games, then default off but re-enableable.

---

## 4. Failure hints — always name the cause and the fix

Rule: **no dead clicks, no silent greying, no "Invalid move."** Every refusal states (a) what can't happen, (b) why in game terms, (c) what to do instead, naming the control. Unplayable hand cards stay clickable for reading; attempting to play one shakes it gently and shows its specific reason in the hint bar + tooltip.

### 4.1 Catalogue of refusal causes and copy

| Situation | Why (rules cause) | Player-facing copy |
|---|---|---|
| Action card needs a target that doesn't exist (e.g. Lack of Faith with no blue noble in line) | No legal target | "**Lack of Faith** moves a **blue (Church)** noble to the front, but there are no blue nobles in line. **Click a different card**, or **Skip Action (S)**." |
| Exactly-X movement with no noble X places back (e.g. Pushed, exactly 2, only 2 nobles in line and front can't move forward) | "Exactly" must be satisfiable; per FAQ such a card can't be played without a fully legal move [11] | "**Pushed** must move a noble **exactly 2 places** forward. No noble is 2+ places from the front. **Esc** to pick another card." |
| Escape! with only 1 noble in line | Card needs ≥2 nobles [11] | "**Escape!** discards 2 nobles — only 1 is in line. It can't be played right now." |
| Rat Break with empty Action discard | Nothing to retrieve (FAQ: cannot be played) [9][11] | "**Rat Break** takes a card from the Action discard pile, but the discard is empty. **Skip Action (S)** or choose another card." |
| Second Action card attempted | One Action per turn (Step ① already used) | "You've already played an Action this turn. Next: **click Collect (Enter)** to take **[front noble]**." (Exception copy when Trip grants a bonus action: "Bonus Action from **Trip** — you may play one more.") |
| Collect clicked during Step ① targeting | Turn order: resolve/cancel Action first | "Finish playing **Pushed** first: **click a highlighted noble**, or press **Esc** to cancel and collect as-is." |
| Action clicked during Step ② | Step ① has passed | "Too late for Action cards this turn — Step ① is done. **Click Collect (Enter)**." |
| Unpopular Judge at front | Noble text: no Action card may be played while Judge is at front [7] | "The **Unpopular Judge** is at the front — Action cards can't be played this turn. **Click Collect (Enter)** to take the Judge (2 pts)." (All hand cards dim with this shared reason; Skip Action auto-advances with one click.) |
| Callous Guards face-up (any player) and a line-altering card is attempted | Persistent lock on line-altering Actions [7][11] | "**Callous Guards** (in front of [player]) blocks cards that change the line. Non-line cards are still fine, or **Skip Action (S)**." Non-blocked cards in hand stay lit. |
| Rush Job on active player | Cannot play an Action card this turn [7] | "**Rush Job** was played on you — no Action card this turn. **Click Collect (Enter)**." |
| Player-target card in a 1-human context where target = self is illegal (e.g. Information Exchange targeting self) | Needs another player | "**Information Exchange** swaps hands with **another** player. **Click an opponent's avatar** above." |
| Missed! / Missing Heads targeting a player with an empty score pile | No noble to affect | "**Missed!** returns a player's last-collected noble to the line, but **[player]** hasn't collected anyone yet. **Click a different player**, or **Esc** to cancel." |
| Opinionated Guards confirm with <4 in line | Affects "first 4"; with fewer, applies to all present (see §9 for ruling) | Not a refusal: instruction line adapts — "Reorder the **3 nobles** in line, then **Confirm (Enter)**." Only refuse at 0–1 nobles with: "There's nothing to reorder." |
| Scarlet Pimpernel while Callous Guards is in play | FAQ-debated interaction; Redux ruling in §9 | Refuse or allow per the single documented ruling, copy cites it: "**Callous Guards** locks the line, and **Scarlet Pimpernel** would discard it — blocked while Callous Guards is face-up." (If the chosen ruling allows it, no hint needed; Help records the ruling either way.) |
| Trying to inspect an opponent's Action hand | Hands are secret; piles are public | "Action hands are secret — only the count (5) is public. **[Player]'s collected nobles** are open: **click their score pile** to view." |
| Any click during AI turn / hand-off splash | Not your turn | "It's **[player]'s** turn. You'll be prompted when it's yours. **Log (L)** has the play-by-play." (Board remains inspectable; only committing actions are locked.) |

### 4.2 Prevention beats correction

- Legal targets are computed before the card animates anywhere; if a card has **zero legal plays**, it never enters targeting mode — the attempt produces the §4.1 copy immediately.
- Movement previews clamp to legality: "up to 2" cards offer distance steppers only within the line; "exactly 2" cards only light nobles that can move exactly 2.
- Destructive/irreversible confirms quote the consequence in the button area: "Confirm: front noble **Hero of the People (−3)** goes to **Ana**." (After You…), "Confirm: discard remaining 6 nobles and **end Day 2**." (Scarlet Pimpernel.)
- All failure copy is also written to the Log as a muted "hint" entry? No — hints are ephemeral UI, not game events; keep the Log purely game events.

---

## 5. Turn flow: solo-vs-AI and pass-and-play

### 5.1 Shared setup screen

One setup screen serves both modes (and mixed games):

- **Players (2–5 seats).** Each seat: name field + type toggle **Human (this device)** / **Bot** + bot difficulty (Gentle / Classic / Ruthless) + colour/avatar. At least 1 human required; solo = 1 human + 1–4 bots. "Add seat / Remove seat" buttons; invalid configs explain themselves inline ("Guillotine needs 2–5 executioners — add a bot or a friend.").
- **Options:** First player Day 1 (Random — faithful default / Youngest… honour-system in pass-and-play / Seat 1), Turn timer (Off default), Next-action hints (On), Reduce motion (follows OS), Card glossary toasts (On).
- **Start** button label reflects the config: "Start solo game vs 3 bots," "Start pass-and-play game (2 humans, 1 bot)." `Enter` starts.
- Setup is remembered for "Play again — same seats" at game end.

### 5.2 Solo-vs-AI flow

- Bot turns are **fully narrated, never instant**: Action card (if any) flies from the bot's seat to centre, enlarges with its text, targets highlight, line animates, then collection + draw. Target ~2.5–4 s per bot turn, with a speed setting (Chill / Normal / Fast) and **click/press `Space` to advance** a bot's animation step. Every bot action lands in the Log verbatim.
- **Off-turn plays** matter vs bots too: the few cards playable on another's turn (Confusion in Line family — §9) surface as an interrupt prompt during bot turns: "Bot is about to collect **Cardinal (5)**. Play **Confusion in Line**? [**Play it (Enter)**] [**Let it happen (Esc)**]" with a generous/no countdown by default (untimed game). If the player holds no interrupt-capable card, bot turns never pause.
- Bot "thinking" state: avatar pulses, hint bar names them, board stays inspectable. A **Skip to my turn** button appears when 3+ bots act consecutively (fast-forwards animations, Log still complete).
- Difficulty changes bot *judgement* (line valuation, set-chasing, hate-drafting grey nobles onto the leader), never rules, card knowledge (bots see only public info + own hand), or RNG. State this in Help — "Bots never peek at hands or decks. Ruthless just values the line better."
- Solo score-chasing support: end screen shows personal-best score and margin vs best bot across past solo games (local stats, no account).

### 5.3 Pass-and-play flow (2+ humans, one device, bots optional)

The core problem: Action hands are secret, score piles are public. The flow therefore hides exactly one thing — the hand — at exactly one moment — the hand-off.

1. **End of human turn:** after auto-draw, button reads "**Pass to [Next Name] →**." Clicking it (or `Enter`) covers the hand area with a full-screen hand-off splash: big text "**Pass the device to [Next Name].** [Previous] collected **[Noble] (+N)**. Scores: …" plus a single button "**I'm [Next Name] — show my hand**" (`Enter`). The line and all piles stay visible behind/above the splash's hand-cover region? **No** — safest default: splash covers the whole play area except the status bar, because "inspect pile" gestures near a covered hand invite peeking disputes. A "Peek at board (hands stay hidden)" secondary button reveals line + piles read-only, hand region still covered.
2. **Bot seats between humans** take their narrated turns on the splash-free board automatically before the next hand-off splash appears.
3. **Privacy details:** hand fan renders card backs the instant a turn ends (before the Pass button is clicked), browser tab title never includes hand info, and if the window loses focus mid-turn the hand auto-covers with "Welcome back, [Name] — **click to reveal your hand**." (Also helps solo players answering the door.)
4. **Catch-up:** the hand-off splash and the Log answer "what happened while it wasn't near me?" — last full round summarised on the splash ("Since your last turn: …").
5. **Seat identity:** each human's name + chosen colour appears on the turn banner, score pile, and hand-off splash. Duplicate names get auto-suffixes ("Sam", "Sam 2") at setup with inline warning.
6. **Accidental-tap guard:** the reveal button requires a deliberate press; after reveal, the first 600 ms ignores Collect/Confirm inputs to absorb hand-off fumbles.

### 5.4 End of day / end of game in both modes

- Day-end interstitial (§2.2) is shared-screen safe (contains only public info), so pass-and-play needs no extra pass.
- Game end: final scoring ceremony (§6.3), then "**Play again (same seats)**," "**Change seats**," "**Back to title**." In pass-and-play, "Play again" rotates who is Seat 1? No — Day-1 first player re-randomises per the faithful default; setup screen remembers names/types.

---

## 6. Scoring clarity

Guillotine's scoring is simple addition *plus three traps* (Palace Guards, Count/Countess, Tragic Figure) *plus persistent Action modifiers*. The UI's job: the current total is always right, and always explainable in one glance.

### 6.1 Live totals with one-tap breakdown

- Every player's **running total** sits on their seat/pile at all times, recomputed on every collection, steal, return (Missed!), and persistent-card play. Totals include variable scoring and face-up modifiers as they currently stand — because piles are public, hiding arithmetic would only punish weaker mental-maths players without hiding information.
- **Click/tap the total** (or focus + `Enter`) opens the breakdown panel:

```
Ana — 17 pts
  Nobles (printed)            12
  Palace Guards ×3  (3 each)  +9 −3 printed replaced → net shown as "Guards (3)  9"
  Count + Countess pair       +4 bonus (pair = 8)
  Military Support (+1/red ×4) +4
  Grey nobles (Martyr, Innocent Victim)  −2
  Tragic Figure (−1 × 3 grey) −3
  Tough Crowd (from Bot)      −2
  ───────────────────────────
  Total                       17   ·  11 nobles collected
```

  Exact presentation: list Guards as their set value (not printed *), Count/Countess at pair value when paired, Tragic Figure as its computed negative. Every line names its source card; clicking a line highlights the physical cards in the pile.
- **Delta callouts:** when a total changes, a floating "+3 Duke" / "−1 Martyr" / "+4 Guards now ×2 each" chip animates from the pile. Set milestones get explicit copy: "Second Palace Guard! Each Guard is now worth 2 — your Guards total **4** (was 1)."
- **What-if on hover:** hovering/focusing the front noble shows "If you collect: **+3 → 20**" (and for a Guard, the *set* consequence: "+5 total (Guards become 3 each) → 22"). Hovering a movement target likewise previews "…then Collect gives **Marie Antoinette +5**." This single feature teaches the whole game.

### 6.2 Pile organisation

Score piles render **grouped by colour** with per-group subtotals (blue 7 · red 9 · purple 8 · green 3 · grey −2), Guards stacked as a counted stack ("×3 = 9"), Count & Countess visually linked with a "pair +4" ribbon when both held, Tragic Figure badged "−1 per grey (currently −3)." Sort order fixed (purple, blue, red, green, grey) so rivals' piles scan identically.

### 6.3 Final scoring ceremony

At game end, score **one player at a time**, pile fanned out, points ticking noble-by-noble with the breakdown lines appearing in order (printed → Guards set → pair bonus → supports → grey/Tragic → penalties). Skippable with one click ("Skip to results") — never force 5 slow counts. Results table: rank, total, nobles collected, best single take, Guards count. **Ties:** announce the G3180 tie-break explicitly — "Tie at 24! **Ana wins the tie-break: 13 nobles collected vs 11.**" If still tied after noble count, declare a shared win ("A dead heat — the Revolution honours both executioners.") and record it as a draw in local stats; do not invent a further tie-break silently (Help documents this).

### 6.4 Anti-ambiguity rules for copy

- Points are always written signed for negatives ("−3") and with "+" for gains; never bare numbers for grey nobles.
- "Forward" always means *toward the guillotine/front*; every movement card's enlarged view shows a directional arrow toward the guillotine graphic, because "forward in line" vs screen-left/right is the #1 tabletop confusion.
- Persistent scoring cards in front of a player get a permanent points badge ("Military Support — currently +4") so end-game totals never surprise.

---

## 7. Accessibility

Target: WCAG 2.2 AA for all UI chrome and text; the game must be fully playable by keyboard alone, by touch alone, with a screen reader, and by players who cannot distinguish the five noble colours.

### 7.1 Colour is never the only signal

- Each category gets **colour + icon + text label**: Church 🔔/cross-pattée glyph + "Church," Military crossed-swords + "Military," Royal crown + "Royal," Civic scales/columns + "Civic," People(grey) broken-heart/mask + "People." Icons and labels appear on every noble card face (small footer), in pile group headers, in targeting instructions ("click a **blue Church** noble" becomes "click a **Church (blue)** noble" with icon), and in the breakdown. (Final glyphs are art direction's call; the requirement is redundant encoding.)
- Negative nobles add a **minus-badge pattern** (hatched corner) beyond grey and the "−" value.
- Palette must survive deuteranopia/protanopia/tritanopia simulation: in particular red (Military) vs green (Civic) must differ in lightness, not hue alone. Provide a **"High-contrast card frames"** setting that swaps to a tested colourblind-safe frame palette.

### 7.2 Keyboard & focus

- Full game playable with keyboard only per §3.3. Logical focus order: status → line (arrow-key roving focus across nobles) → piles → hand (arrow-key roving) → action buttons. `Tab` moves between regions; arrows move within card groups; focus ring is a thick, offset, dual-tone outline visible on any card art.
- Focus management on state changes: when targeting opens, focus moves to the first legal target; on Collect, to the result announcement then to the next step's primary control. Never dump focus to `<body>`.
- No keyboard traps; `Esc` always backs out one level (targeting → card zoom → panels).

### 7.3 Screen readers & text alternatives

- Every card is a real focusable element with a complete label: "Marie Antoinette. Royal, purple. 5 points. Front of line — collected next." / "Pushed. Action. Move a noble forward exactly 2 places in line. Playable. Press Enter to play." Card art is decorative (`alt=""`); all information is text.
- A polite live region announces every game event (same strings as the Log): "Citizen Bot played Stumble. Archbishop moved forward 1, now front. Citizen Bot collected Archbishop, plus 4. Citizen Bot drew a card. Your turn. Step 1: you may play one Action card."
- Hint-bar and failure-hint text (§3.4, §4) is assertive-announced once per change. Scores region is labelled; breakdown panel is a proper table/list.
- Hand-off splashes and interstitials are headings with the next action as the first focusable control.

### 7.4 Motion, vision, input comfort

- Honour `prefers-reduced-motion` and provide in-game **Reduce motion** toggle: blade drop, card flights, and shuffles become instant fades/cuts; no parallax, no shake (including the §4 error shake → outline flash instead).
- Blade/guillotine animation specifically: provide **"Execution animation: Full / Card slide only / Off"** setting. The game's theme is cartoon beheading; players who want the strategy without the gag must be able to remove it. Default follows reduced-motion; otherwise Full.
- Text: minimum 16 px UI text, card text never below ~13 px at default zoom; support browser zoom to 200% without horizontal scroll during play; **Large text** setting enlarges card text and reduces hand fan overlap. Line of 12+ must remain usable at 200%: allow the line to wrap to two rows with an explicit flow arrow (row 1 back → row 2 → front/guillotine) rather than shrink cards below legibility.
- Touch targets ≥ 44 × 44 px; overlapping hand cards expand on touch-select. No precision drag is ever required (drag always has click-to-pick-up alternative, §3.3).
- No time-limited inputs by default; optional turn timer is adjustable (30 s–5 min) with a visible (not just audible) countdown and a 10-second warning state. Sound effects: mutable, captioned by Log text, never the sole carrier of information; provide separate toggles for effects and any music.

### 7.5 Cognitive accessibility

- Persistent turn tracker, next-action hint bar, and what-if previews (§6.1) are the cognitive supports — keep them available forever, not tutorial-only.
- "Card glossary" in Help lists every Noble banner effect and Action card in plain language with icons, searchable by name.
- Language: plain, short sentences in all prompts; game terms (front, score pile, day) defined at first use and used consistently. Avoid period slang in instructions (flavour text on cards may keep it).

---

## 8. Help & reference (always one click / `H` away)

- **How to play** (the §1 rules in player language, with the control map §3.3).
- **Card glossary** — every Action and Noble-banner effect, plus the §9 rulings in plain words ("In this version: …").
- **Scoring** — §6 explained with the Guard table (1/4/9/16/25), pair rule, Tragic Figure rule, tie-break.
- **Replay tutorial** — whole or per-lesson.
- Help pauses nothing (untimed game) and `Esc` returns to the exact prior state, including mid-targeting.

---

## 9. Rules ambiguities — flagged, with the ruling Redux ships

These are genuine gaps/disagreements across the 1998 rulebook, the WotC FAQ, and the Avalon Hill G3180 reissue. Redux implements **one** ruling each, documents it in Help → Glossary, and never varies mid-game.

| # | Ambiguity | Sources | Redux ruling (ship this) |
|---|---|---|---|
| A1 | **Tie-break.** 1998 rules: none stated. G3180: most nobles collected wins ties. | [6][8][10] | Adopt G3180: points → noble count → shared win. Announced at results (§6.3). |
| A2 | **Action deck exhaustion.** Rulebook silent; FAQ says reshuffle discards; some groups refuse (protects Rat Break). | [9][11] | FAQ ruling: reshuffle, with on-screen notice ("Action discard reshuffled into a new deck"). |
| A3 | **First player.** 1998: random. G3180: youngest. Left-of-previous-starter vs "player facing empty line" for new days — equivalent in uninterrupted rotation, different after Scarlet Pimpernel/Robespierre day-endings mid-rotation. | [1][5][6] | Day 1: random (setting available). New day: the player whose turn would be next when the day ended (i.e., left of the player who took the last turn of the ended day). State in Help. |
| A4 | **Robespierre timing.** Does the collector finish the turn/draw? FAQ: yes — finish turn and draw; remaining line discarded immediately, so no further collections (incl. chained extras) happen. | [9][11] | Implement FAQ exactly. Preview banner warns before collection (§2.2). Scarlet Pimpernel likewise: collector finishes turn + draws, then day ends. |
| A5 | **Off-turn Action cards.** Base rule: one Action on your turn, Step ①. Confusion in Line's text implies play "after an Action card is played" — FAQ/RulesPal preserve a narrow off-turn window for it; timing vs Callous Guards is contested. | [11] | Ship a single explicit exception list (cards whose text grants off-turn play) with the interrupt prompt of §5.2; all other cards Step-①-only. List published in Glossary. |
| A6 | **Callous Guards scope.** Exactly which cards count as "line-altering" (Scarlet Pimpernel? After You…? cards that alter piles not the line?) is FAQ-litigated card-by-card. | [11] | Publish the blocked-card list in Glossary (default: any card that moves/adds/removes/reorders nobles in line, incl. Scarlet Pimpernel and After You…; hand/pile/scoring cards unaffected). Dimming in hand follows this list (§4.1). |
| A7 | **"Exactly X" / "first N" with short line.** Can Pushed (exactly 2) be played if only a 1-place move exists? Can Milling in Line (first 5) be played with 3 in line? FAQ leans: exactly-X requires a fully legal exactly-X move; first-N applies to however many exist; Escape! needs ≥2. | [11] | Implement FAQ leanings as legality engine (§4.2); each refusal copy cites the specific constraint. |
| A8 | **Master Spy trigger timing.** Spy moves to back "when an Action card is played" — before or after that card's effect targets? Table practice: Spy jumps as soon as any Action is played, potentially dodging/moving into targeting. | [7] | Ruling: Spy moves to back **immediately upon an Action card being played, before its effect resolves** (and cannot be that card's target unless still legal after the jump). Animate the jump with a callout so it never looks like a bug. Glossary documents it. |
| A9 | **Unpopular Judge vs cards already in motion ("After You…", interrupts).** Judge blocks *playing* an Action while at front on your Step ①; interaction with off-turn interrupts (A5) undefined in print. | [7][11] | Judge blocks Step-① plays only; off-turn interrupts (A5 list) remain legal. Documented. |
| A10 | **Added-noble order (Extra Cart, General, etc.).** New nobles join the **back** of the line; order among simultaneously added nobles — deck order preserved (top card becomes the new back-most? or closest of the added batch?). | [11] | Deck order preserved, dealt one-by-one to the back, animated; Log lists them. |
| A11 | **Indifferent Public + Tragic Figure interaction.** If grey count as +1 each, does Tragic Figure still count "−1 per grey"? Printed interactions are silent. | [7][8] | Ruling: Indifferent Public replaces each grey noble's value with +1 **including** Tragic Figure's computed value (Tragic Figure = +1, others +1). Breakdown shows the substitution explicitly. Flagged in Glossary as a Redux ruling. |
| A12 | Edition card-pool drift: promo/edition nobles (e.g. G3180's Lawyer, shelved for first games) and minor text variants across printings. | [6] | Ship the classic 50/60 pool only. Any edition extras are a future labelled variant, not classic mode. |

If playtesting shows players expecting a different house ruling on A2/A5/A6/A8, prefer adding a **Rulings** section to setup (each a toggle with the faithful/FAQ default preselected) over changing defaults silently.

---

## 10. UX acceptance checklist (for build reviews)

- [ ] A new player completes a full first turn (Action + target + Collect + draw) using only coach marks, without opening Help.
- [ ] Every enabled-looking control that refuses input produces a §4 cause+fix message naming a control.
- [ ] Front-of-line is identifiable in <2 s by a first-time viewer (right end + label + Collect preview agree).
- [ ] Palace Guard / pair / Tragic scoring is explainable from the breakdown panel alone, mid-game.
- [ ] Full game completable keyboard-only, touch-only, and with screen reader (Log/live-region parity).
- [ ] Pass-and-play: at no moment are two humans' hands ever rendered; window-blur auto-cover works.
- [ ] Bot turns are skippable/steppable and fully mirrored in the Log.
- [ ] Reduced-motion + execution-animation-off path removes blade/shuffle animation without removing information.
- [ ] Categories distinguishable with colour removed entirely (grayscale test).

---

## Sources

[1] RulesPal — Guillotine Rulebook (transcription of the WotC rules: components, setup, 3-step turn, example of play, continuation, end of game). https://www.rulespal.com/guillotine/rulebook

[2] UltraBoardGames — Guillotine Game Rules (official-rules mirror; line orientation, day structure, scoring at end of Day 3). https://www.ultraboardgames.com/guillotine/game-rules.php

[3] 64 Ounce Games — Guillotine Rules (accessible-rules transcription; 50 Noble / 60 Action decks, deal 5, 12-noble line, designer credit Paul Peterson). https://www.64ouncegames.com/pages/guillotine

[4] Wikipedia — Guillotine (1998 game) (2–5 players, ~30 min; turn sequence; five noble categories with colours; Palace Guard set scoring; values 1–5, grey negative). https://en.wikipedia.org/wiki/Guillotine_(1998_game)

[5] Geeky Hobbies — Guillotine Card Game Review and Instructions (setup, three-step turn walkthrough). https://www.geekyhobbies.com/guillotine-card-game-review-and-instructions/

[6] Nisu — Guillotine Card Game Rules: Set Up the Line and Score Three Days (Avalon Hill G3180 specifics: youngest starts, no hand limit, tie broken by number of nobles collected; links Hasbro G3180 instructions PDF). https://nisu.io/guides/guillotine-card-game/ — G3180 rulebook: https://instructions.hasbro.com/api/download/G3180_en-us_guillotine-card-game.pdf

[7] Spotlight on Games — Guillotine: Summary of Cards (complete Action-card families and Noble roster by colour, incl. banner effects, supports, Scarlet Pimpernel, Robespierre). https://spotlight.histmyst.org/summary/guillotine.html

[8] Tabletop Scoring — How to score sets and penalties in Guillotine (Palace Guard squares 1/4/9/16/25; Count+Countess pair = 8; Tragic Figure −1 per grey; tie-break noble count). https://tabletopscoring.com/games/guillotine/

[9] Wizards of the Coast — Guillotine FAQ (Robespierre: finish turn + draw, line discarded; Action deck reshuffle on empty; Rat Break needs a discard). http://media.wizards.com/2015/faq/FAQ_Guillotine.pdf (also mirrored in BoardGameGeek thread "Official Guillotine FAQ": https://boardgamegeek.com/thread/217462/offical-guillotine-faq)

[10] Official Game Rules — Guillotine Card Game Rules (2–5 players, 50/60 decks, three-part turn; notes the supplied rules give no tie procedure). https://officialgamerules.org/game-rules/guillotine-card-game-rules/

[11] RulesPal — Guillotine FAQ (61 ruled questions: one Action per turn, exactly-X legality, Escape! minimum, Callous Guards interactions, Confusion in Line timing, deck reshuffle debate). https://www.rulespal.com/guillotine/faq
