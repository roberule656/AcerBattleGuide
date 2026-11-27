# Homeserver Hosting for iPhone Safari over Tailscale

Serve the Expo web export of `AcerBattleGuide` (`apps/mobile`) privately over your Tailscale tailnet so it runs directly in iPhone Safari — no App Store build required, while keeping the codebase standard React Native + Expo.

## Why HTTPS + COOP/COEP Are Required

`expo-sqlite` on Web runs `wa-sqlite.wasm` in a Web Worker backed by OPFS (`AccessHandlePoolVFS`) and uses `SharedArrayBuffer` for synchronous queries. iPhone Safari **requires both**:

1. A **Secure Context (`https://`)** — plain `http://<tailscale-ip>:8080` will fail to initialize local SQLite.
2. Cross-origin isolation headers on the HTML, JS worker, and `.wasm` responses:
   - `Cross-Origin-Opener-Policy: same-origin`
   - `Cross-Origin-Embedder-Policy: require-corp` (`require-corp` is used instead of `credentialless` for iPhone Safari compatibility)
   - `Cross-Origin-Resource-Policy: same-origin`

The included `Caddyfile` sets all of these headers plus `Content-Type: application/wasm` for `.wasm` assets.

## Prerequisites

1. Homeserver and iPhone are connected to the same Tailscale tailnet.
2. In the **Tailscale Admin Console → DNS**, enable **MagicDNS** and **HTTPS Certificates** so your homeserver has `https://<host>.<tailnet>.ts.net`.
3. Choose either **Docker** (Option A) or **bare-metal Node + Caddy** (Option B).

---

## Option A — Docker Compose + Tailscale Serve (Recommended)

From the repository root on your homeserver:

```bash
docker compose -f deploy/homeserver/compose.yaml up -d --build
```

This builds the content pack (`npm run build:content`), exports the Expo web bundle (`expo export --platform web`), and starts Caddy bound to `127.0.0.1:8080` (override host port with `ACER_PORT=8085`).

Expose it privately over automatic Tailscale HTTPS:

```bash
tailscale serve --bg http://127.0.0.1:8080
```

> If HTTPS port `443` on your homeserver is already used by another Tailscale Serve app, publish on a dedicated HTTPS port instead:
>
> ```bash
> tailscale serve --bg --https=8443 http://127.0.0.1:8080
> ```

---

## Option B — Bare-Metal Node + Caddy + Tailscale Serve

From the repository root on your homeserver (requires Node.js 20+ and Caddy v2):

```bash
npm ci
npm run build:web
caddy run --config deploy/homeserver/Caddyfile
```

By default, `deploy/homeserver/Caddyfile` listens on `http://127.0.0.1:8080` and serves `./apps/mobile/dist`. You can override either with environment variables (useful for a `systemd` unit):

```bash
ACER_LISTEN_ADDR=http://127.0.0.1:8080 \
ACER_WEB_ROOT=/path/to/AcerBattleGuide/apps/mobile/dist \
caddy run --config /path/to/AcerBattleGuide/deploy/homeserver/Caddyfile
```

In a separate shell (or once as a persistent background service), expose it via Tailscale Serve:

```bash
tailscale serve --bg http://127.0.0.1:8080
```

---

## Verify Before Opening on iPhone

```bash
tailscale serve status
curl -I https://<host>.<tailnet>.ts.net/
```

Confirm the response includes:
- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: require-corp`
- `Cross-Origin-Resource-Policy: same-origin`

## Open on iPhone Safari

1. Connect your iPhone to Tailscale.
2. Open `https://<host>.<tailnet>.ts.net` (or `:8443` if you used `--https=8443`) in **Safari**.
3. Tap **Share → Add to Home Screen** for a full-screen launch icon and to reduce Safari's ~7-day storage eviction risk on unpinned sites (local `content.sqlite` and `user.sqlite` live in Safari's OPFS).

## Updating & Stopping

- **Rebuild after pulling new content/code:**
  - Docker: `git pull && docker compose -f deploy/homeserver/compose.yaml up -d --build`
  - Bare-metal: `git pull && npm ci && npm run build:web` (Caddy serves the updated `apps/mobile/dist/` immediately)
- **Stop Tailscale Serve:** `tailscale serve --https=443 off` (or `tailscale serve reset`)
- **Stop Docker container:** `docker compose -f deploy/homeserver/compose.yaml down`
