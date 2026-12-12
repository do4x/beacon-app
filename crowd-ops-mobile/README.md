# Nibiru Staff (React Native)

The staff phone app from `crowd-ops/` (`/staff`), rebuilt for iOS and Android with Expo.
It reuses crowd-ops' incident and chat state (`IncidentsProvider`, `ChatProvider`, labels, mock data)
straight from `../crowd-ops/src`, so the rules stay in one place. All incidents, staff and chat are mock data.

## Run it on your phone

1. Install **Expo Go** from the App Store or Google Play (it must be the latest version).
2. Put the phone on the same Wi-Fi as the laptop.
3. On the laptop:

   ```bash
   npm install
   npm run phone
   ```

4. Scan the QR code: with the iPhone Camera app, or from inside Expo Go on Android.

Edits on the laptop reload on the phone. Shake the phone for the Expo menu.

**Venue Wi-Fi blocks it?** Many event and campus networks stop devices from reaching each other.
Use a phone hotspot for the laptop and the phones, or run `npm run phone:tunnel`
(it routes through Expo's servers; live sync with the dashboard then does not reach the phone).

Also: `npx expo start` then press `i` / `a` for a simulator, `w` for the browser.

## Live sync with the web dashboard

Run `npm run dev` in `../crowd-ops` on the same laptop. The phone finds it by itself (port 5173 on the
computer Expo runs on) and the header shows **Live**. Incidents, status changes, availability and chat then
move both ways between phones and the dashboard. Without it the app runs on its own mock data and shows no badge.
To point at a dashboard elsewhere, set `EXPO_PUBLIC_SYNC_URL` in `.env.local` (see `.env.example`).

## Dark mode

The app follows the phone's light or dark setting. The sun/moon button in the header switches by hand,
for example to keep it dark on a night shift. Dark mode uses the festival's night map.

## What is where

| File | What |
| --- | --- |
| `src/StaffScreen.js` | Header (availability, Task/Chat, staff profile), task sheet, actions, new-task banner |
| `src/components/VenueMap.js` | Official map with pan and pinch, route line, incident pin, your position |
| `src/components/ChatView.js` | Channels, threads, broadcast read receipts |
| `src/components/Controls.js` | Press feedback, step track, slide-to-resolve, pickers, banner |
| `src/theme.js` | Light and dark palettes, theme provider and toggle state |
| `src/sync.js` | WebSocket bridge to the crowd-ops dev server (replaces its browser-only sync) |
| `metro.config.js` | Lets Metro import `../crowd-ops/src` and swaps in `src/sync.js` |
