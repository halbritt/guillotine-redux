# Guillotine Redux

A satirical card game about a public Tribunal. Play an optional Action to
change the queue, collect the figure at the **right-hand front**, then draw
automatically. After three days, the highest score wins. Tied players compare
how many figures they collected. If that count is tied too, they share the win.

This is an unofficial, non-commercial fan adaptation of Paul Peterson's
*Guillotine* (Wizards of the Coast, 1998). The court titles and proceedings
are fiction. The real-name roster uses static editorial portraits and has
not had legal review. The seven People, the Chief of Staff and the five
Private Security cards stay generic.

## Play

[Play in your browser](https://guillotine.harm.org/) or
[host your own game](deploy/README.md).

- **Learn in 2 minutes** starts a six-figure practice day with a fixed hand.
  Use **Find card** to bring the highlighted card into view without
  choosing it. Follow the cues to move Larry Ellison to the front,
  collect him and draw. Then skip an Action and collect two figures
  at once. Normal days start with twelve figures. Replay the lesson
  anytime from Help.
- **Help** includes a searchable guide to all 50 tricks and 46 distinct
  figures. Open **Cards** or press **/** from the table to look up a name,
  title, category or effect. Filter for face-up tricks or the ones blocked
  by Locked Replies. In **Scoring**, change the number of Private Security
  cards to see what the set is worth.
- **Card gallery** lets you browse the 46 illustrations. Search by name or
  title, filter by category, then open a card to read its effect. Use the
  left and right arrows to browse the results. The shuffle button beside
  the gallery swaps the three portraits on the cover.
- **Play solo** runs locally against one to four bots. They plan from their own
  seat's view. Other hands become visible only when a played card grants a
  peek. The bot estimates unknown cards with a separate deal.
- **Pass & play** shares one device between named players. Use **Add player**
  for each extra seat and add bots if you like. Hand the device to the
  named player before tapping **Show my hand**. The handoff screen shows
  the front figure and up to three recent public moves. Another player
  may need to decide in the middle of a turn. Switching windows covers
  private information. Local games end on reload. A shared screen relies
  on players respecting the handoff.
- **Play online** seats two to five people and bots. Copy the four-character
  code or room link, or use **Share** on supported devices. Guests can open
  the link or paste it into the room code field, enter a name and choose
  **Join**. The host sees the seat count including bots. New guests take
  priority over bots until the game starts. Only the host can start play
  or replace a guest with a bot. Reload the same tab to reattach.
  Replacement retires the guest's seat permanently. If you lose your
  connection, the game holds your seat and tries to reconnect. If the
  room expired or the host replaced you while you were away, the game
  explains what happened and returns you home.
  The server holds rooms in memory, so a server restart ends them.
  Inactive lobbies and finished games expire after two hours, other
  inactive rooms after twelve.

Use **1–9** to pick a trick or a numbered card when the game asks
you to choose. Your pick stays marked until you confirm or cancel.
Use **S** to skip, arrow keys to move focus,
**Enter** to activate and **Esc** to dismiss a tip or cancel a move.
Open Help with
**H** or **?**, the Log with **L**, and Settings with **,**. Scroll the
hand and line sideways on smaller screens or use the arrow buttons.
**Front** returns to the next figure. Tap the line count or press **Q**
to see the full line in order from the front. Choose a name to jump to
that card without making a move. Tap the day to check the decks and read
discarded tricks. Tap a score to see which figures, sets and face-up
tricks count toward it. The arrows switch between players. From Day 2,
the score sheet also shows how many points each day added or cost you.

With **Opinionated Moderators**, tap a numbered portrait and then its
new position. You can also press the two position numbers. **Space**
picks up or drops a figure, and the arrows move it. **Review order**
shows your proposed line before you confirm.

With **Leaked from the Archive**, choose a numbered trick from the
discard pile or open **All discards**. The newest card comes first.
With four or more discards you can search by name, type or effect.
Use **↓** to move from the search box to the first match. The trick
joins your hand when you confirm. Its effect waits until you play it.

Tap **Your hand** or press **A** to see all your tricks in order. On
small screens, **Hand** in the top bar opens the same list without
scrolling. Each blocked card explains why. Use **Playable** to narrow
the list, then choose a trick to review on the table. You still
confirm each move.
If you must discard a card, choose it here or directly from your hand.

The draw step is automatic. Look for **New** on the tricks you receive
and in the hand list. A new card stays marked through other players’
turns until you act. Passing the device clears these private markers.

Before you confirm a collection, check the portraits and the score change
for each figure. The total includes changes to pairs, Security sets and
other cards already in the pile. If a hidden draw could change the result,
the preview shows the total up to that draw.

On a phone in landscape, the scores and line controls sit beside the
portraits. When scores appear in tabs, tap one or swipe across the
player's name to see their pile. The triangle marks the current turn.
A target marks a player with an available move. Switching players
leaves your move open. Tap the round score for a breakdown.

Open **Log** to catch up on the last 80 public events, newest first.
Filter by **Tricks** to see how the line changed or **Collections** to
check the points awarded at the time. The log updates while you read
in an online room. **Back to latest** returns to the newest event.

At the end of the game, select any player's name to see their breakdown.
In solo and pass-and-play games, **Play again** deals fresh cards to the
same players. **Main menu** lets you change players or switch modes.

### Card size and bot turns

**Settings → Larger cards** gives portraits, names and effects more space.
Use the arrows or scroll sideways to browse cards that no longer fit on
the table. When a row of choices extends off screen, its counter and
arrows help you reach the remaining cards without selecting one.

Solo and pass-and-play bots pause when a dialog is open or the tab is
hidden. **Local bot pace** lets you slow them down, speed them up or
choose **Step by step** to advance each decision yourself. **Next step**
advances one decision at any pace. With two or more bots, **Skip wait**
plays through to a human choice or the end of the day. If several
figures were collected, look for their portraits beside **Log**.
Online rooms keep their own timing.

### Tips and sound

Hover over a card, score or button, or move keyboard focus to it. Tips
show why a trick is blocked, who would be at the front after a move and
how a collection would change the score. On touchscreens, hold a card to
inspect it or hold a control for a hint. Hold **Confirm** to reread the
consequences. Only a tap commits the move on a touchscreen. Right-click
or press **I** on a focused card to inspect it. Inspection still works
with tooltips off.

Choose **Inspect** from the line or hand list to compare cards at full
size. The arrows follow the table order, with the front on the right.
On wide screens, choose a nearby portrait to jump to that figure.
**List** goes back to the overview. **Find on table** highlights the
card without playing it. Inspecting **Playable** keeps the filter and
the original hand numbers.

Use the speaker button or **M** to mute and unmute. Settings lets you
adjust the volume, preview a sound and switch tooltips on or off. Your
browser remembers these preferences when local storage is available.
The game generates short effects on your device after you interact with
the page. You can also follow the action on the table and in the Log.

## Rulings

- A Judge at the front blocks Step 1. Once an Action is played, Erik Prince
  slips to the back before targeting. Use the resulting order for movement
  distances, the first four positions and After You.
- **Algorithm Update** may also be played just after another player's
  Action finishes, including any required choices. The holder can privately
  pass. An interrupt leaves the original player's collection or bonus Action
  intact and costs no Action next turn. The Judge allows this reply. Locked
  Replies blocks line changes, including this reply, wherever it sits.
- Private Security scores 1, 4, 9, 16 or 25 for the set. Larry Page and
  Sergey Brin together score eight. The Whistleblower counts every grey
  figure in its pile, including itself, at −1. Numb Public makes each grey
  figure worth +1, including the Whistleblower. Click a score for the math.
- The Laid-Off Mascot shows its printed −2 in the line. The collector
  scores zero and must pass it on. Each rival's button shows the actual
  change to that rival's score, including other grey cards and effects.
- Peter Thiel takes the next figure with him even when collected indirectly.
  Sam Altman stops further collections and ends the day. The current player
  still draws. Hands, piles and face-up effects carry over to the next day.

The original [UX brief](direction-ux.md) and [art brief](direction-art.md)
describe design goals. [Playtest notes](playtest.md) track what was verified.

## Develop

Use Node.js 20 or later. The app and Node test suite have no package
dependencies. Run `npm start` and open the URL it prints. To have the
server pick an available loopback port, run `PORT=0 npm start`.

Solo, local play and online rooms use the same rules in `shared/`.
The client is in `public/`, and `server/server.js` serves the app and
manages online moves and personalized event streams.

Run the test suite with `npm test`. Each test server uses a disposable
loopback port. The optional second command plays 400 bot games.

```sh
npm test
BOT_GAME_SEEDS=100 node --test --test-name-pattern='progress and conserve' test/engine.test.js
```

### Optional browser checks

Install Playwright and Chromium from the repository root. The browser
checks use the local package by default.

```sh
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node test/menu.mjs
node test/layout.mjs
node test/browser-client.mjs
node test/feedback.mjs
node test/local-bots.mjs
node test/online-browser.mjs
node test/decisions.mjs
node test/playthrough.mjs
```

The layout check covers larger cards, switching between players,
and rotating a phone while a trick is selected. It checks the
instructions and the position of the next figure. To run it in all
three browser engines, install the additional browsers first.

```sh
npx playwright install firefox webkit
node test/layout.mjs chromium firefox webkit
```

To reuse an existing installation, set `PLAYWRIGHT_MODULE` to the absolute
path of Playwright's `index.mjs` and skip the install steps. Each script
starts its own server and closes its browser and rooms on exit.

The online browser test uses real local players and server events, including
replacement while a guest is away. It also simulates one unavailable event
stream and an expired room with local HTTP responses. No test needs a
public room.
