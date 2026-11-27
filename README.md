# DEAR DEER

**DEAR DEER** is a playable low-poly Appalachian hunting sandbox built with Three.js and Vite. The art direction is deliberately faithful to the supplied construction-paper reference sheet: chunky faceted geometry, red plaid ranger, blue jeans, toy-like red jeep, green dirt bike, warm paper materials, and a quiet blue-green mountain palette.

This repository contains the game source rather than a render or a static mockup. It currently includes:

- A procedural 3D Blue Ridge wilderness with layered mountains, paper-textured terrain, lake, river, dirt roads, cabin, watch tower, bridge, signs, campfire, reeds, clouds, fog, a moving sun, and a full day/night cycle.
- Complete in-game procedural models for the player, bucks, does, fawns, moose, elk, jeep, dirt bike, five weapons, trees, props, and landmarks. They are real Three.js meshes with depth, shadows, materials, articulated parts, and animation groups rather than billboards.
- A third-person arcade hunting loop: walk, sprint, jump, aim, shoot, reload, smoke, drive, skid, collide with and topple trees, use RPGs and dynamite, and launch wildlife into exaggerated ragdolls.
- Lightweight generated sound effects for weapons, impacts, jump, engine, camp ambience, and interaction. No external asset licensing or audio download is required.
- A polished field-office lobby with callsign, public session browser, private trail codes, all gear unlocked, and an offline solo fallback.
- A real WebSocket multiplayer relay at `functions/api/room.js` for Cloudflare Pages. Player transforms, party size, sessions, join/leave messages, and explosive event pulses are synchronized. The relay is intentionally ephemeral and free: a room exists while its players are connected.

## Run locally

```bash
npm install
npm run dev
```

Open the Vite URL shown in the terminal. Local Vite does not run Cloudflare Pages Functions, so the field radio will show `LOCAL TRAIL // RADIO SEARCHING` and the game will automatically remain playable as a solo expedition. To test the WebSocket relay locally, run it through a Cloudflare Pages dev environment with Wrangler or deploy a preview:

```bash
npm run build
npx wrangler pages dev dist
```

`npx wrangler` downloads the CLI on demand; it is not required for the normal Vite build.

## Controls

- **WASD / arrow keys** — move; **Shift** — sprint; **Space** — jump
- **Mouse** — look after clicking the game; **left mouse** — fire; **right mouse** — aim
- **1–5 / mouse wheel** — switch between shotgun, rifle, sniper, RPG, and dynamite
- **R** — reload; **E** — enter or leave a vehicle; **Q** — smoke
- **Esc** — pause and return to the field office

Everything is unlocked immediately. There is no account, premium currency, progression gate, or paid asset.

## Cloudflare Pages deployment

1. Push this repository to GitHub.
2. Create a Cloudflare Pages project connected to that repository.
3. Select **Vite** if Cloudflare asks for a framework. Use:
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version: `22` (or the current default)
4. Deploy. Cloudflare Pages automatically serves the Vite build and detects the `functions/` directory, so `/api/room` is live on the same origin and the browser uses a same-origin WebSocket (`wss://`) without a localhost dependency.

The included `wrangler.toml` documents the Pages build directory and compatibility date. No environment variables are needed. The in-memory relay is intended for casual friend sessions and is reset if Cloudflare retires an idle edge isolate; if a future deployment needs durable rooms, the function can be moved behind a Durable Object without changing the client protocol.

## Project layout

```text
index.html              lobby, HUD, pause screen
src/main.js             game loop, procedural models, world, weapons, vehicles, network client
src/style.css           field-office and in-game UI
functions/api/room.js   Cloudflare Pages WebSocket relay
public/_headers         safe static response headers
vite.config.js          Vite configuration
wrangler.toml           Cloudflare Pages metadata
```
