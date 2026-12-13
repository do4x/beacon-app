<div align="center">

# Beacon

**See the crush coming. Send the team first.**

AI crowd-safety copilot for festival staff, built for NIBIRU 2026 (HACKSTAGE 2026 · Live & Festivals).
A live crowd heatmap with forecasts, incidents that assign themselves to the nearest qualified person,
team chat and a Claude assistant, on a laptop and on a phone.

[Live demo](https://beacon.andreitutea.com) (password protected: ask the team) · [Architecture](docs/ARCHITECTURE.md) · [Demo script](docs/DEMO.md) · [For AI agents](AGENTS.md)

![Node 22.18+](https://img.shields.io/badge/node-%E2%89%A522.18-3c873a) ![Next.js 16](https://img.shields.io/badge/Next.js-16-000) ![Express 5](https://img.shields.io/badge/Express-5-444) ![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-1b1f23) ![LightGBM](https://img.shields.io/badge/forecast-LightGBM-9c27b0) ![Claude](https://img.shields.io/badge/AI-Claude-d97757) ![Simulated data](https://img.shields.io/badge/data-simulated-orange)

<img src="docs/media/laptop-map.jpg" alt="Beacon on a laptop: the festival map with the crowd heatmap, 81,000 people, a 6.2 people/m² peak at the Central Stage, and the nearest staff listed by walking distance" width="100%">

</div>

## Why

Dangerous crowds build up over minutes, and control rooms usually find out from a radio call when it is already late.
Beacon gives the staff on the ground the same picture as the control room: where it is getting full **now**, where it
**will be** full in 10 to 30 minutes, and who is closest to help. Every case becomes a task for the right people,
with a chat, a walking route and a deadline, without anyone dispatching it by hand.

> **Everything here runs on simulated data**: the cameras, the crowd, the staff (51 mock people) and the forecast models.
> The app says so on every screen ("Date simulate"). No real people, phones or GPS are tracked.

## What it does

| Feature | How | Status |
|---|---|---|
| **Crowd heatmap** | 120 simulated cameras on the official 2026 map, density in people/m², five levels from *liber* to *risc* (5+) | Built, simulated |
| **Forecast** | LightGBM predicts the heatmap at +10 / +20 / +30 min or any hour of a festival night up to 14 days ahead, from the programme, ticket sales, artist popularity and the latest camera reading. Drag the slider and the heat follows. | Built, models trained on simulated nights |
| **Crowding becomes action** | A camera reading ≥ 5 people/m² opens an incident that is assigned at once. A forecast opens an alert with **Trimite echipa** (send a team). | Built |
| **Auto-dispatch** | Every incident becomes a task for the nearest free person with the right department and skills, scored by real walking distance. Urgent cases get 3 people plus the zone coordinator. Queue, escalation after 5–10 min, safe under concurrent reports. | Built, tested (`npm run staff:demo`) |
| **Staff chat** | Channels per incident, zone, department and DM, plus broadcasts with read receipts | Built |
| **Staff assistant** | Claude (`claude-sonnet-5-5`) with tools: my tasks, colleagues, messages, report, resolve, pause | Built |
| **Fan signals** | Fan messages are classified by Claude Haiku (intent, urgency, zone). Spikes per zone raise alerts. | Built, messages from the simulator |
| **Programme of the night** | Concerts per stage with start and end times, stages coloured on the map | Built |
| **CCTV planner** | Coverage %, blind zones, camera-down simulation | Built, simulated camera plan |
| **MCP endpoint** | `POST /api/mcp` lets outside agents query the schedule, places and rules and file reports. A visitor agent for Claude Managed Agents is in `agents/nibiru-visitor/`. | Built |
| **People counting in video** | ZIP (a zero-inflated crowd-counting neural network) in `beacon-model/`, tested on public crowd video | Exists, **not connected** to the app |

## Screens

| Laptop: Sarcină (your task) | Phone: Hartă | `/operatiuni`: control room |
|---|---|---|
| <img src="docs/media/laptop-task.jpg" alt="Laptop task page: shift ring, status, shortcuts and a live map" width="420"> | <img src="docs/media/phone-map.jpg" alt="Phone map with the heatmap and the nearest crowd risk" width="160"> | <img src="docs/media/operatiuni.jpg" alt="Four phone screens: alerts, incidents, cameras and signals" width="420"> |

- **`/`** is the staff app. On a laptop (≥ 900 px wide) it is a website with a side menu; on a phone it is one full-screen app with four tabs: **Sarcină** (task), **Hartă** (map), **Chat**, **Asistent** (assistant).
- **`/operatiuni`** is the control room: four phone screens, **Alerte**, **Incidente**, **Camere**, **Semnale**.
- The UI is Romanian first, with an English toggle.

## How it works

```mermaid
flowchart LR
  subgraph Inputs
    CAM[Simulated cameras<br/>people/m²]
    FAN[Fan messages<br/>simulator or MCP]
    STAFF[Staff reports<br/>app or assistant]
  end
  subgraph Server["apps/server · Express 5"]
    CROWD[Crowd watch<br/>every 30 s]
    SIG[Signal engine<br/>rules + Haiku copy]
    DISP[Dispatcher<br/>walking distance, queue,<br/>escalation, lock]
    ASSIST[Staff assistant<br/>Claude Sonnet + tools]
    MCP[MCP endpoint]
  end
  PRED[beacon-model/predictie<br/>LightGBM forecast :8770]
  DB[(Supabase<br/>Postgres + Realtime)]
  WEB["apps/web · Next.js 16<br/>/ and /operatiuni"]
  PHONE[Expo apps<br/>crowd-ops-mobile, apps/mobile]

  CAM --> CROWD
  PRED --> CROWD
  CROWD -->|incident / alert| DISP
  FAN --> SIG --> DB
  STAFF --> DISP
  MCP --> DISP
  ASSIST --> DISP
  DISP --> DB
  DB --> WEB
  Server <-->|/api| WEB
  Server <-->|/api| PHONE
```

Rules decide **whether** to alert and **who** goes. The language models only classify free text, write alert copy and
power the assistant, so every alert and assignment can be explained and tested. Details: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Quick start

Requires **Node ≥ 22.18** (Node runs the server's TypeScript directly). Python 3.11+ only for the forecast.

```bash
npm install
cp .env.example .env        # optional: keys for Supabase and Anthropic, see below
npm run predict:setup       # optional, once: Python packages for the forecast server
npm run dev                 # server :8787, web :5173, forecast :8770 (if set up)
```

Check: <http://localhost:5173/api/health> returns `"ok": true`, and <http://127.0.0.1:8770/> answers when the forecast is running.

| Open | What |
|---|---|
| <http://localhost:5173/> | The staff app (laptop or phone layout) |
| `/?scenarii=1` | Same, with a demo menu of scenarios that run on the live server data |
| `/operatiuni` | Control room · `/operatiuni?demo=1` adds the simulator (layers button, then "Mai multe") |
| `/embed/ops` | The ops map for the Expo app's WebView |
| `/map3d` | Experimental 3D map |

**Works without keys.** No Supabase: data comes from `data/*.json` and writes stay in server memory. No `ANTHROPIC_API_KEY`:
classification uses keyword rules, alert copy uses templates, and the assistant says it is off. No forecast server:
the heatmap uses the fixed camera snapshot.

Environment variables are listed with comments in [`.env.example`](.env.example). Server-only: `ANTHROPIC_API_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`. The browser only gets `NEXT_PUBLIC_*` (read-only through row-level security).

## Commands

| Command | What |
|---|---|
| `npm run dev` | Server, web and forecast server in watch mode |
| `npm run typecheck && npm run build` | Checks to run before every commit |
| `npm run seed` | Load zones, places, events and the knowledge base into Supabase |
| `npm run simulate -- --speed 2 --reset` | Scripted 3-minute fan-message timeline on the running server |
| `npm run staff:demo` | Dispatch and staff chat scenarios with assertions (in memory) |
| `npm run predict` | Forecast server alone |
| `npm run cameras:build` / `cameras:snapshot` | Rebuild the camera plan / the heatmap snapshot (with checks) |
| `python scripts/build-walkgrid.py` | Rebuild the walking grid after the map image changes |

## Repository map

```
apps/web               Next.js 16 + React 19. src/beacon/ = the staff app (/), src/beacon/ops/ = /operatiuni,
                       src/beacon/web/ = the laptop layout. Leaflet and Tailwind only for /embed/ops and /map3d
apps/server            Express 5, TypeScript run directly by Node. staff/ (dispatch, chat, assistant), signals/
                       (fan rules, crowd watch), agent/tools.ts (shared tools), mcp.ts, demo/simulator.ts
packages/shared        Types, geometry, A* walking routes, zone pressure, camera coverage. Used by both apps
crowd-ops-mobile       Beacon phone app (use this one), Expo / React Native, native screens (Sarcină, Hartă, Chat, Asistent)
apps/mobile            Older Expo app: staff screens with the ops map in a WebView. Both are outside the npm workspaces
beacon-model           Python, imported from do4x/beacon-model: predictie/ (LightGBM forecast server),
                       beacon/ (ZIP people counting, not connected). Update with git subtree, see below
data                   Mock and seed data: zones, places, events, staff, cameras, kb/*.md, walking grid
timetables, artists    Programme, ticket sales and artist popularity the forecast reads
supabase/migrations    SQL schema, full-text search, row-level security, Realtime
agents/nibiru-visitor  Visitor assistant definition for Claude Managed Agents (uses the MCP endpoint)
design/beacon-redesign Clickable HTML prototype and DESIGN.md: the design reference for the app
docs                   ARCHITECTURE.md, DEMO.md, PLAN-camera-analytics.md, media/ (README images)
crowd-ops              Earlier standalone dashboard prototype (Vite), not used by the app
scripts                Dev runner, map and walking-grid builders, mock data generators, camera tools
```

## What it could become

Ideas the heatmap makes possible. **None of these is built yet.**

- **Real cameras.** Connect the ZIP counter in `beacon-model/` to camera streams, so the heatmap and the forecast run on measured density instead of simulated readings.
- **Incidents that report themselves.** Detect sudden changes on the map (a crowd backing away, a flow reversing), open the incident, assign it and predict its severity.
- **Staffing ahead of time.** Use the 14-day forecast to plan how many people each zone needs, and when.
- **Other venues.** The map is just an image with pixel coordinates, so any venue with a map and camera positions can run it.

## Known limits

- All crowd, camera, staff and forecast data is simulated. The forecast models are trained on 60 simulated nights.
- Place positions on the map are estimated, and distances are approximate (0.338 m per map pixel).
- Chat history and staff state live in server memory and are lost on restart.
- `/map3d` and the demo endpoints have no login. The MCP endpoint is open unless `MCP_TOKEN` is set.
- The 3D map is tested on desktop Chrome only.

## Deploy

- **Server (Railway or any VPS):** `npm run start`, with the server variables and `CORS_ORIGINS`. It must be a long-running process (signal engine, simulator, dispatcher).
- **Web (Netlify):** `netlify.toml` builds `apps/web`. Set `NEXT_PUBLIC_SUPABASE_*` and either `NEXT_PUBLIC_API_URL` (direct) or `API_PROXY_TARGET` (same-origin `/api`).
- **Forecast:** run `beacon-model/predictie/server.py` next to the server, or set `FORECAST_URL`.

Changes to the Python code go to [do4x/beacon-model](https://github.com/do4x/beacon-model) first, then:
`git subtree pull --prefix=beacon-model https://github.com/do4x/beacon-model.git predictie-lightgbm --squash`

## Credits

Built during the 24-hour HACKSTAGE 2026 hackathon, with Claude Code. The base map is the official NIBIRU 2026
festival map (© NIBIRU), used for the hackathon.
