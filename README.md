# AcerBattleGuide

Unofficial, unclassified CAF dismounted infantry section & platoon tactics study aid built with React Native + Expo (`apps/mobile`) and a Git-backed Content-as-Code pipeline (`packages/content-schema`, `packages/content-pipeline`, `content/`).

## Quick Commands

```bash
npm install
npm run validate:content
npm run build:content
npm run typecheck
npm run test

# Start Expo dev server (Expo Go / iOS / Android)
npm run app:start

# Start Expo web dev server (with COOP/COEP headers for expo-sqlite)
npm run app:web

# Build content pack + export static Expo web bundle to apps/mobile/dist/
npm run build:web
```

## Homeserver Hosting (iPhone Safari over Tailscale)

See [`deploy/homeserver/README.md`](deploy/homeserver/README.md) for ready-to-run Caddy, Docker Compose, and `tailscale serve` instructions with the COOP/COEP headers required by `expo-sqlite` (`wa-sqlite.wasm`).

## License

Copyright (C) 2026 roberule656

This project is free software licensed under the GNU General Public License v3.0 or later (`GPL-3.0-or-later`). See [`LICENSE`](LICENSE) for the full license text.
