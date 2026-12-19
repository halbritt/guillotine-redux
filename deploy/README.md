# Host Guillotine Redux

The Node.js server delivers the web client and manages online rooms. For
a local game, run `npm start` from the repository root and open the URL
it prints. Set `HOST` and `PORT` to change the default `127.0.0.1:8884`.

## Install as a systemd user service

This example uses Linux with Bash, Git, GNU coreutils, tar, `flock`,
Node.js 20 or later and npm.

From the root of a clean checkout, run the build first.

```sh
./deploy/build-site
```

The [build script](build-site) runs `npm test` on an archive of `HEAD`,
then publishes the tested files under
`~/.local/share/guillotine-redux/releases/<commit>`. It switches the
`current` symlink atomically and keeps the old target as `previous`.
It finds the checkout relative to the script. You can also pass a
checkout directory as its first argument.

Install the [user service](guillotine.service) in your account.

```sh
install -Dm 0644 deploy/guillotine.service "$HOME/.config/systemd/user/guillotine.service"
```

The unit uses the default release directory and looks up `node` in
systemd's executable search path. If you set `GUILLOTINE_STATE_DIR`
for the build or use a Node version manager, adjust `ExecStart` in
the installed copy to match. Use `command -v node` to find the executable.

Start the service and check that the health endpoint returns `ok`.

```sh
systemctl --user daemon-reload
systemctl --user enable --now guillotine.service
curl --fail --retry 5 --retry-connrefused http://127.0.0.1:8884/healthz
```

For public play, point your HTTPS reverse proxy at the loopback server.
Forward the whole site, including `/api/`, and allow server-sent events
to stream without buffering.

## Update and verify

Run `./deploy/build-site` from the updated checkout. Once it succeeds,
wait for players to finish before restarting. **Restarting clears all
rooms**, including those with disconnected players.

```sh
systemctl --user restart guillotine.service
systemctl --user status guillotine.service --no-pager
curl --fail --retry 5 --retry-connrefused http://127.0.0.1:8884/healthz
```
