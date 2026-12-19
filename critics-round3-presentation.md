# Round 3 independent presentation and robustness review

I tested frozen main `d9b6e7b8625fbfd0c7355239aa47bbdaaf4b7fb1` as the documentarian, observed model gpt-6.2-astra. I found no release blocker. The pile now answers a question that required opening cards in round 2: which member of a scoring pair did I collect, and what is it worth?

## Reading the table

I played the opening tutorial sequence independently with mouse at 1440×844 and touch at 390×844. I chose Larry Ellison, canceled the two-place move, checked that the grey card stayed at the front, then confirmed the move and collected him. At both sizes the pile showed his full name beneath a measured 60-pixel portrait without name overflow. Pressing I on that miniature opened the enlarged card. On the phone the complete sailboat, face, name, three-point seal, role glyph and subtitle fit inside the dialog together. In a separate two-human deal, the Brin and Page miniatures each showed their own name and four points. The breakdown agreed at eight.

I inspected all 46 distinct illustrations at 60 pixels. Color, costume and emblem distinguish categories, and monochrome People stand apart. Some gold props and the two magnifiers remain similar at that size. Visible names now resolve the ambiguity. In the desktop queue, plain figures use the spare space for their italic titles while figures with rules keep their effects there. On the phone I could read Thiel’s extra-collection effect alongside two plain cards without opening any of them. The same-device game and title both display the original static artwork. The art records describe 50 slots and document the outstanding legal and human illustration reviews.

I repeated the scrolled-title solo entry. At 390×844 the board opened at scrollY zero with no document-width overflow. Three hit tests at 10%, 50% and 90% of the front card’s height reached that card. The same checks passed on desktop. The portrait loaded with a 512-pixel intrinsic width.

## Choices, privacy and recovery

Fresh Chromium runs at 1280×844 and 390×844 exercised the guided day, real draw, Help replay, keyboard selection and restoration, named-seat blur cover, a private interrupt and transfer back to the active seat. The decision scenarios covered legal post-Spy targets, absent-target reasons, lock and spent-action precedence, hand swap, compulsory cancellation, scoring sets and day-ending warnings. The IPO chooser could inspect a private arrival's computed value, cancel, and confirm. The three choices then disappeared before the bot's reply. With Numb Public in play, the Mascot showed a pass-on instruction, charged the chooser zero and quoted the actual recipient. The engine tests also cover a recipient holding the Whistleblower.

Two local Chromium clients joined by room code, played through confirmations and an interrupt, and recovered their personalized hands on refresh. The day summary appeared for both clients on transition and did not recur after a later day-two reload. A one-request 503 on the event stream preserved the seat. A returning offline guest saw the replacement outcome, a connected guest received the live replacement, and a fixture 404 cleared the expired room. Those two simulated responses test the client handling; no production outage or real expiry wait was involved.

My separate probe played seeds 129–168 with two through five bots. All 160 games finished in 10,705 decisions, including 191 interrupt windows and 94 Mascot transfers. At every decision I counted 50 unique nobles across deck, line, discard, piles and pending custody. No chooser held the Mascot during the transfer. I also opened a new local API room, compared the two authenticated SSE views, verified that each player had five visible cards and the rival hand was null, and used host rescue. HTML, app and versioned shared modules returned private, no-store; the portrait returned image/webp with revalidation. Source inspection confirmed that private IPO options use the common quote function, pending Mascot custody lives in the choice, and the client distinguishes terminal seat loss from an interrupted stream.

## Remaining friction

At 390 pixels the inspect hint offers long-press, right-click and I together. A touch player has to pick the applicable instruction. Desktop hover on a showcase card for 650 ms did not open inspect, despite the hover option in UX direction §3.3. Right-click and the keyboard inspect shortcut provide alternatives. The two- to three-card phone viewport makes horizontal exploration necessary, especially once piles grow. These are usability costs; I could complete the checked decisions and read their outcomes.

## Reproduction and scope

- `npm test` passed 48/48, zero skipped. The fixed engine rulings and the new score and transfer cases passed.
- Ran `node test/browser-client.mjs`, `node test/online-browser.mjs` and `node test/decisions.mjs` with the supplied Playwright 1.63.0, loopback port-zero servers, the requested Chromium flags and one admitted host slot. All three printed passing results at both sizes.
- The first browser bundle exited 143 during the full-game portion. I reran `node test/playthrough.mjs` in a fresh admitted slot and it exited zero. Desktop solo finished after two day transitions. The 390-pixel mixed table reached a shared 33-point win with 23 private reveals, one interrupt reply and two day transitions.
- Separate scratch drivers `node inspect.mjs` and `node probe.mjs` produced the interactive, geometry, engine and API observations above. I inspected the resulting captures and a 60×60 contact sheet of the shipped WebPs.
- Coverage is headless Chromium with emulated touch. Physical phones, other engines, screen-reader speech and legal clearance were outside this review. No public rooms or deployments were involved.

Presentation 9/10. Robustness 9/10.

Overall: 9/10
