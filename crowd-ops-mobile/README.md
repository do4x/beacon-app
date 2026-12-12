# Nibiru Staff (React Native)

The staff phone app from `crowd-ops/` (`/staff`), rebuilt for iOS and Android with Expo.
It reuses crowd-ops' incident and chat state (`IncidentsProvider`, `ChatProvider`, labels, mock data)
straight from `../crowd-ops/src`, so the rules stay in one place. All incidents, staff and chat are mock data.

## Run

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go (or press `i` / `a` for a simulator, `w` for the browser).

## Live sync with the web dashboard (optional)

1. In `../crowd-ops`, run `npm run dev` (Vite listens on the local network, port 5173).
2. Copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_SYNC_URL=http://<laptop IP>:5173`.
3. Restart `npx expo start`. The header shows **Live** once the phone is linked.

Incidents, status changes, availability and chat then move both ways between the phone and the dashboard.
Without the variable the app runs on its own mock state.

## What is where

| File | What |
| --- | --- |
| `src/StaffScreen.js` | Header (availability, Task/Chat, staff profile), task sheet, actions, new-task banner |
| `src/components/VenueMap.js` | Official map with pan and pinch, route line, incident pin, your position |
| `src/components/ChatView.js` | Channels, threads, broadcast read receipts |
| `src/components/Controls.js` | Press feedback, step track, slide-to-resolve, pickers, banner |
| `src/sync.js` | WebSocket bridge to the crowd-ops dev server (replaces its browser-only sync) |
| `metro.config.js` | Lets Metro import `../crowd-ops/src` and swaps in `src/sync.js` |
