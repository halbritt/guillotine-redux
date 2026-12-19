# Independent presentation and robustness review, round 2

I tested local main at `1e58800ad2738ce8f97d22b46a9de003b99137c6`, including portrait commit `57af5196d71e51b36401a48126d9f8cf40496b93`. I reviewed as the documentarian, Codex with observed model gpt-6.2-astra. I found no release blocker in the tested flows.

## The phone regression

I set the title page to scrollY 409 at 390×844 and tapped Play solo. The board opened at scrollY 0. The front card occupied x 257–364 and y 299–588, with the header ending at y 58. Hit tests near the top, center and bottom all reached the card. In the same test on the baseline, only the bottom hit reached it. The new phone hand showed two readable cards and the edge of a third, with a scroll cue. None of the sampled name or effect containers overflowed their own bounds. At 1440×900 the front portrait measured 116×116 and at 390×844 it measured 93×93. Both views fit horizontally.

## What the art communicates

I inspected the title and board captures, all 46 distinct illustrations in a 60-pixel contact sheet, and the rocket-crown figure enlarged to 360 pixels. The three illustrated title cards explain the look before setup. At thumbnail size the microphone, rocket, padlock and apple survive reduction. Thick silhouettes, different role glyphs and point seals do distinct jobs. Magnification reveals ink hatching and costume detail. The anonymous People use neutral, monochrome portraits. The shared Security image is deliberate. All 50 slots are tested. The card constructor uses the bare ID, attaches descriptive alternative text and supplies the full name, effect and points to the button. Inspection uses that same constructor. Portraits are static, same-origin WebPs.

Two costs remain. At 60 pixels the two magnifying-glass props are hard to distinguish, and some of the small gold objects read as similar blobs. In the pile, CSS hides the visible name, effect and category text on mini cards. A sighted player comparing similar portraits must open them individually or consult the score breakdown. The full-size board has the opposite tradeoff. It stretches every card in a row to the longest effect. On the desktop opening I saw several plain figures with a large blank band between the category and the valuation. The points and faces remain legible in both cases.

## Interaction and state

My independent Chromium driver exercised mouse input at 1440×900 and touch input at 390×844. On both, I selected Posted Through It in the tutorial, targeted Larry Ellison, chose two places and canceled the confirmation. It explicitly named positions 3 and 1 and the new front. The hand stayed at five. I started a same-device game with a named second seat. The covered board contained zero hand cards and reveal showed five. Neither run emitted a page error.

I also ran the repository’s Chromium user-input scenarios with Playwright 1.63.0 and Chromium 153.0.8010.12. The guided day, real collection and draw, replay, keyboard focus, private handoff after blur, interrupt pass and resumption, two-client code join and seat refresh passed at 1280×844 and 390×844. The scripted rare branches use controlled deals.
The dedicated online scenarios also passed off-turn play on desktop, off-turn pass on the phone, refresh, resume and host rescue. At both sizes the decision scenarios passed swap-hand and gift previews, compulsory discard cancellation, set pricing, day-end warning, global lock and keyboard return. All browser runs exited cleanly. The local rooms disappeared with their servers.

My separate engine probe played seeds 71–100 at each of two through five seats. All 120 games finished in 8,214 decisions, with 165 interrupt choices, nine ties broken by figure count and one shared win. I checked card conservation, hidden rival hands, choice visibility and winner ordering. My separate port-zero API probe compared the first personalized SSE event against each seat’s snapshot, played ordinary pass and collect payloads, and verified host rescue. Both seats advanced to the same version. I inspected the engine's post-Spy preview, pending interrupt views and pile values, the server's personalized broadcasts and seat retirement, and the client’s focus restoration and handoff rendering against both directions.

## Commands and limits

- `npm test` passed 44/44 with zero skips. This includes A5 with a Judge at front, global Locked Replies, entry summons, post-Spy exact movement, Robespierre and Thiel chains, Numb Public, pair scoring and tie narration.
- `node probe.mjs .` ran my independent in-memory engine and local API checks. `node geometry.mjs . <capture-directory>` drove the two viewport checks described above. Both drivers used disposable state.
- The browser entry points were `node test/browser-client.mjs`, `node test/online-browser.mjs` and `node test/decisions.mjs`, run with the host Playwright module through `mise run host:exec --timeout 3m --weight 1`. Servers bound to 127.0.0.1 port zero. Early admission waits expired before the browsers started.
- This review covers Chromium with emulated touch. I did not test physical phones, Safari, a screen reader or production. The art records expressly leave legal review of the real-name roster outstanding. My visual score does not address rights clearance.

Presentation and art 8/10. Robustness 9/10. The remaining presentation friction is concentrated in identifying miniature pile cards and comparing long rows.

Overall: 8/10
