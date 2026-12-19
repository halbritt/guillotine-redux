# Playtest & gate log — Guillotine Redux

Budget: one extended session build (direction → playable → critic round →
fixes → deploy). The full gamedev AAA process (multi-wave art production,
trailer, repeated 8/10 critic gates) was not run; scores below are the
honest round-1 result, and the game ships as a playable v1 with known gaps.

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

### Known gaps (ship anyway, tracked here)

- No scripted tutorial or pass-and-play mode (direction §3/§5.3).
- No off-turn interrupt window for Algorithm Update (own-turn-only ruling
  is published in Help).
- No universal Confirm step before irreversible plays; the big Depose
  button collects in one press from the action step.
- Card art is typographic (name/title/emblem), not commissioned caricature;
  no photographic likenesses.
- Guard/Tragic pile faces show ★/−? (computed values live in the breakdown).
- Tie-break is implemented but not narrated on the results screen.

## Post-fix verification

- `npm test`: 14/14 pass (incl. 6 critic regression tests).
- Browser playtest re-run: all checks PASS; start screenshot re-inspected.
- Critics were not re-run after fixes; treat 5/10 as the last fresh score,
  with blockers addressed and the remaining majors listed above.
