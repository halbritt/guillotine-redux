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

## Open owner decisions

1. **Players** — solo vs AI + pass-and-play (static site), online multiplayer
   rooms (needs a stateful server), or solo vs AI only.
2. **Naming** — thinly-veiled parody, real names and likenesses, or fictional
   archetypes only. Both rosters are drafted in direction-art.md §4.
3. **Address** — `guillotine.harm.org` or `guillotine-redux.harm.org`.

## Hosting (planned)

On `proximal`, wired like the other public harm.org apps (see mtc180 in
`halbritt/infra`, `hosts/proximal/config/mtc180/`): Caddy on loopback serving
an atomic `~/.local/share/guillotine-redux/current` release under a systemd
`--user` unit, exposed through the proximal Cloudflare Tunnel with matching
ingress entries in both `cloudflared/config.yml` and `config.user.yml`.
No GitHub Pages.

## Status

Direction phase. No game code yet.
