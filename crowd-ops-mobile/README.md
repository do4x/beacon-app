# Beacon (React Native)

> **What:** the Beacon staff app for phones. **Status:** built, on simulated demo data. **Entry points:** `App.js`,
> `src/session.js`, `src/screens/`. The same design runs in the browser at `/` (`apps/web/src/beacon/`).

Beacon is the staff phone app for NIBIRU 2026, built with Expo. It talks to the same Express server as the web app
(`apps/server`, port 8787): tasks from the dispatcher, the staff chat (incident, zone, department and DM channels,
broadcasts with read receipts) and the AI assistant. Staff, tasks and the crowd heatmap are **simulated demo data**;
the app labels them as such.

Four tabs:

| Tab | What it does |
| --- | --- |
| **Sarcină** | Your current task: zone, distance, walking time, team. One action per step (Pornesc spre loc, Am ajuns, slide to resolve). Each step posts to the incident chat. Coordinators supervise and close incidents. When idle: availability, pause, report an incident. |
| **Hartă** | The official 2026 map, day or night, with the crowd heatmap (simulated), your team, the incident and the walking route. Pinch and pan; the locate button frames you and the incident. |
| **Chat** | All your channels by kind; broadcasts with "Am citit"; closed incidents read-only; new DM. |
| **Asistent** | The staff assistant from `apps/server` (Claude). It can answer about tasks, colleagues and messages, and act for you (resolve, pause, report). |

A new task makes the phone vibrate, drops a banner and opens the Sarcină tab.

## Run it

1. Start the server at the repo root (in-memory demo data, no Supabase needed):

   ```bash
   npm run dev:server
   ```

   The assistant needs `ANTHROPIC_API_KEY` in the server's environment. Without it everything else works
   and the Asistent tab says the assistant is off.

2. Start the app here:

   ```bash
   npm install
   npm run phone
   ```

3. Phone: install **Expo Go** (latest), join the same Wi-Fi as the laptop, scan the QR code
   (iPhone Camera app, or from inside Expo Go on Android). Simulator: press `i` / `a`. Browser: `w`.

The app finds the server by itself: the laptop that serves the bundle, port 8787. Set `EXPO_PUBLIC_API_URL`
in `.env.local` when the server runs elsewhere, or with `npm run phone:tunnel` (a tunnel does not forward :8787).
Venue or campus Wi-Fi often blocks phone-to-laptop traffic: use a phone hotspot for both.

## Demo

You start as Lucian Popa, medic at the Central Stage (`stf-021`). Profile (top right of Sarcină) → **Cont de test**
switches to anyone on the team, for example a coordinator (Alexandra Stan, Andreea Ciobanu).

Send Lucian an urgent task from another terminal:

```bash
curl -s -X POST localhost:8787/api/staff/tasks -H 'content-type: application/json' \
  -d '{"type":"medical","description":"Leșin lângă scenă","x":3060,"y":820,"severity":3,"source":"staff","reporter_id":"stf-009","simulated":true}'
```

## Map assets

`assets/map/` holds the day map, a night version and the heatmap overlay with its legend (`heat.json`),
all in the image pixels of `apps/web/public/map/nibiru-map-2026.webp`. Rebuild them after the map or the
camera snapshot changes:

```bash
npm run map:build
```

It needs Node ≥ 22, `cwebp` and ImageMagick 7 on PATH. The heat comes from the simulated camera snapshot,
through the same code as the web cameras layer (`packages/shared/cameras/heatmap.ts`).

## Look

Typography follows nibiru.net: their display face is Helvetica Now Display (licensed), so the app uses
Inter Tight in heavy uppercase for headlines and Inter for text. Black, pink `#FFA0D1` and sky `#ADE2FF`.
Light and dark follow the phone; Profile → Aspect overrides it. The tab bar is Liquid Glass where iOS 26 offers it, a blur on
other iPhones and a solid bar on Android.

## What is where

| File | What |
| --- | --- |
| `App.js` | Fonts, providers, tabs, new-task banner |
| `src/session.js` | Who you are, polling, your tasks and steps, unread counts, actions |
| `src/api/` | Server client: endpoints, polling hooks, server clock |
| `src/screens/` | Task, Map, Chat, Assistant |
| `src/components/` | Festival map, profile and report sheets, task banner |
| `src/ui/` | Design system: text, buttons, cards, sheet, tab bar, slide-to-confirm, icons |
| `src/theme.js` | Light and dark palettes, type scale, easing curves |
| `src/labels.js` | Romanian labels for task types, departments, statuses, steps |
| `scripts/build-map-assets.ts` | Builds `assets/map/` |
