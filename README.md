# guillotine-redux

A web-based reskin of the card game *Guillotine* (Wizards of the Coast, 1998,
designed by Paul Peterson) for the age of billionaire oligarchs and their
puppets. Rival executioners collect the nobles at the front of the line over
three days; the most valuable heads win. In Redux, the line is tech
billionaires, media moguls, political puppets, and their enablers.

This is an unofficial, non-commercial fan adaptation. Game mechanics mirror
the original (50-card Noble deck, 60-card Action deck, three days of twelve);
names, art, and text are new satire.

## Direction

- [direction-ux.md](direction-ux.md) — verified rules baseline, core loop,
  onboarding, failure hints, turn flow, scoring, accessibility, and open
  rules ambiguities with a proposed ruling for each.
- [direction-art.md](direction-art.md) — original deck composition, 1:1
  reskin mapping with point values preserved, real-names vs parody-names
  rosters, action-card reskin, visual direction, and tone guardrails.

## Decided (owner, 2026-12-18)

- **Players:** solo vs AI **and** online multiplayer rooms.
- **Naming:** real names (the real-names roster in direction-art.md §3; grey
  "People" cards stay generic). Card faces are typographic caricature —
  name, title and category emblem; no photographic likenesses ship.
- **Address:** [guillotine.harm.org](https://guillotine.harm.org/).

## Play

Held on `proximal`, wired like the other public harm.org apps: a Node
service on loopback (`127.0.0.1:8884`) serving the static client and acting
as rules authority for online rooms (SSE + POST, zero dependencies), behind
the proximal Cloudflare Tunnel. Releases are clean-HEAD archives swapped
atomically into `~/.local/share/guillotine-redux/current` under a systemd
`--user` unit — see [deploy/README.md](deploy/README.md). No GitHub Pages.

Solo games run the same shared engine entirely in your browser; bots never
see hidden information. Online rooms seat 2–5 by 4-character code or link,
with optional bot fill.

## Develop

```bash
npm test     # engine rules (20 full bot games), deck math, server rooms
npm start    # http://127.0.0.1:8884
```

Layout: `shared/` pure engine + cards + bot (browser and server run the
identical rules), `server/` rooms and static hosting, `public/` the client,
`test/` the suite, `deploy/` proximal service files. House rulings for the
original's ambiguous corners are documented in direction-ux.md §9 and in the
in-game Help.
