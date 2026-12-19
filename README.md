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

- **Learn in 2 minutes** starts a six-figure practice day with a fixed hand.
  Follow the cues to move Larry Ellison to the front, collect him, draw,
  skip an Action and see a chained collection. Normal days start with twelve
  figures. Help lets you replay the lesson.
- **Solo** runs locally against one to four bots. They plan from their own
  seat's view. Other hands become visible only when a played card grants a
  peek. The bot estimates unknown cards with a separate deal.
- **Pass and play** shares one device between named players, with optional
  bots. Hand the device to the named player before revealing a hand. A
  different person may need to decide in the middle of a turn. Changing
  windows covers private information. Local games live in the page and
  end on reload. A shared screen relies on players respecting the handoff.
- **Online** seats two to five people and bots. Share the four-character
  code or room link. Only the host starts play and can replace a guest
  with a bot. Reload the same tab to reattach. Replacement retires the
  guest's seat permanently. A temporary connection failure keeps your
  seat and retries. If the room expired or the host replaced you while
  you were away, the game explains what happened and returns you home.
  The server holds rooms in memory, so a server restart ends them.
  Inactive lobbies and finished games expire after two hours, other
  inactive rooms after twelve.

The [hosted game](https://guillotine.harm.org/) runs on proximal. See the
[deployment runbook](deploy/README.md) for the release layout.

Use **1–9** to pick a trick, **S** to skip, arrow keys to move focus,
**Enter** to activate and **Esc** to dismiss a tip or cancel a move.
**Space** picks up and drops a card during a reorder. Open Help with
**H** or **?**, the Log with **L**, and Settings with **,**. Scroll the
hand and line sideways on smaller screens. Tap a score for the breakdown.

### Tips and sound

Hover over a card, score or button, or move keyboard focus to it. Tips
show why a trick is blocked, who would be at the front after a move and
how a collection would change the score. On touchscreens, hold a card to
inspect it or hold a control for a hint. Hold **Confirm** to reread the
consequences. Only a tap commits the move on a touchscreen. Right-click
or press **I** on a focused card to inspect it. Inspection still works
with tooltips off.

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

Use Node.js 20 or later. The app and Node test suite have no package dependencies.

```sh
npm test
PORT=0 npm start
BOT_GAME_SEEDS=100 node --test --test-name-pattern='progress and conserve' test/engine.test.js
```

The server prints its assigned loopback port. Solo, local play and online
rooms use the same rules in `shared/`. The client is in `public/`, and
`server/server.js` serves the app and owns online moves and personalized
event streams. Each test server listens on a disposable loopback port.

The browser checks use a separately installed Playwright and Chromium.
On the campaign host, run the following from the checkout.

```sh
export PLAYWRIGHT_MODULE="$HOME/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs"
mise run host:exec --timeout 3m --weight 1 -- node test/browser-client.mjs
mise run host:exec --timeout 3m --weight 1 -- node test/feedback.mjs
mise run host:exec --timeout 3m --weight 1 -- node test/online-browser.mjs
mise run host:exec --timeout 3m --weight 1 -- node test/decisions.mjs
mise run host:exec --timeout 3m --weight 1 -- node test/playthrough.mjs
```

On other hosts, set `PLAYWRIGHT_MODULE` to the absolute path of Playwright's
`index.mjs` or let Node resolve the package locally. Each browser script starts
its own server and closes its browser and rooms on exit.

The online browser test uses real local players and server events, including
replacement while a guest is away. It also simulates one unavailable event
stream and an expired room with local HTTP responses. No test needs a
public room.
