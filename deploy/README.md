# proximal/guillotine — Guillotine Redux (`guillotine.harm.org`)

Node app (static web client + authoritative multiplayer rooms over SSE/POST)
served on loopback `127.0.0.1:8884` on `proximal`, exposed publicly at
`https://guillotine.harm.org/` via [`../cloudflared/`](../cloudflared/)
(wildcard `*.harm.org` DNS already points at the tunnel). Source:
[halbritt/guillotine-redux](https://github.com/halbritt/guillotine-redux).

Unlike mtc180 (static via Caddy), the app itself listens: solo-vs-AI runs in
the browser, but online rooms need the server as rules authority. The
release pattern (clean-HEAD archive, tests, atomic `current` symlink,
systemd `--user` unit) follows mtc180.

## Files -> install paths

| repo file | installed path | notes |
|---|---|---|
| `guillotine.service` | `~/.config/systemd/user/guillotine.service` | runs `current/server/server.js`, `PORT=8884` |
| `build-site` | run from this dir | builds clean `HEAD` of `halbritt/guillotine-redux` into `~/.local/share/guillotine-redux/releases/<rev>` |

## Deploy / Update

```bash
cd ~/git/infra/hosts/proximal/config
./guillotine/build-site
install -Dm 0644 guillotine/guillotine.service ~/.config/systemd/user/guillotine.service
systemctl --user daemon-reload
systemctl --user enable --now guillotine.service
systemctl --user restart guillotine.service   # pick up a new release
```

Ingress (`guillotine.harm.org -> http://127.0.0.1:8884`) lives in
[`../cloudflared/`](../cloudflared/) (`config.yml` **and** `config.user.yml`,
installed to `/etc/cloudflared/config.yml` and `~/.cloudflared/config.yml`,
then `sudo systemctl restart cloudflared.service`).

## Verify

```bash
curl -fsS http://127.0.0.1:8884/healthz
curl -fsSI https://guillotine.harm.org/
systemctl --user status guillotine.service --no-pager
```
