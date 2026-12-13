# AGENTS.md: Beacon for AI coding agents

Read this first. It tells you what the project is, where each part lives, and how to change it safely.
The binding code rules are in [`CLAUDE.md`](CLAUDE.md); this file does not repeat them all, it points to them.

## The project in 6 lines

- **Beacon** is a crowd-safety copilot for festival staff (NIBIRU 2026 resort, Costinești, Romania), built at a 24-hour hackathon.
- It shows a crowd heatmap (people/m²) with a forecast, turns crowding into incidents, assigns each incident to the nearest suitable staff member, and gives staff a chat and a Claude assistant.
- **All data is simulated** (cameras, crowd, 51 mock staff, forecast models). Keep it labelled as simulated.
- Monorepo: `apps/web` (Next.js 16, React 19), `apps/server` (Express 5, Node runs `.ts` directly), `packages/shared`, two Expo apps, and a Python forecast in `beacon-model/`.
- The UI is Romanian first (English toggle). Code, comments and docs are English.
- Default branch: `nibiru-staff-mobile` (there is no `main`).

## Where things are

| You want to change | Look in |
|---|---|
| Staff app at `/` (phone tabs Sarcină, Hartă, Chat, Asistent) | `apps/web/src/beacon/`: `Shell.tsx` tabs, `store.ts` all data and actions, `screens/`, `sheets/`, `css/` |
| Laptop layout of `/` (≥ 900 px) | `apps/web/src/beacon/web/`: `WebShell.tsx`, `*Page.tsx`, `kit.tsx`, `DemoMenu.tsx` (`?scenarii=1`) |
| Control room `/operatiuni` (Alerte, Incidente, Camere, Semnale) | `apps/web/src/beacon/ops/`: `state.tsx`, `OpsMap.tsx`, `cards.tsx`, `*Sheets.tsx` |
| Heatmap time slider and forecast | `apps/web/src/beacon/HeatTime.tsx`, `lib/useForecast.ts`, `lib/heatMotion.ts` |
| Dispatch: who gets a task | `apps/server/src/staff/dispatch.ts`, rules in `data/staff/routing-rules.json` |
| Staff chat channels | `apps/server/src/staff/channels.ts`, API in `apps/server/src/routes/staffchat.ts` |
| Staff assistant (Claude) | `apps/server/src/staff/assistant.ts` |
| Fan-message alerts | `apps/server/src/signals/engine.ts`, classification in `apps/server/src/classify.ts` |
| Crowd incidents and forecast alerts | `apps/server/src/signals/crowd.ts` (rules), `apps/server/src/forecast.ts` (client of the forecast server) |
| Tools shared by MCP and the assistant | `apps/server/src/agent/tools.ts`, MCP server in `apps/server/src/mcp.ts` |
| Forecast model and server | `beacon-model/predictie/` (Python; change it in the `do4x/beacon-model` repo first) |
| Map geometry, routes, coverage | `packages/shared/` (`route.ts` A*, `cameras/`, `pressure.ts`) |
| Design rules | `design/beacon-redesign/DESIGN.md`; prototype `index.html` (phone) and `web.html` (laptop) |
| Beacon phone app (Expo) | `crowd-ops-mobile/` (the current one; own `node_modules`, see its README). `apps/mobile/` is the older Expo app |

Full design decisions and every API: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Run and check

```bash
npm install
npm run dev                              # server :8787, web :5173, forecast :8770 if set up (npm run predict:setup)
npm run typecheck && npm run build       # required before every commit
npm run staff:demo                       # dispatch scenarios with assertions, after changing apps/server/src/staff
```

No keys are needed to run: without Supabase the server uses `data/*.json` and memory; without `ANTHROPIC_API_KEY`
classification falls back to keyword rules and the assistant reports that it is off.

## Rules that break things if ignored

- Server TypeScript must be **erasable**: no `enum`, no namespaces, no parameter properties, `import type`, relative imports end in `.ts`.
- `apps/web/src/beacon/` uses plain CSS from its own `css/`. **No Tailwind there**: `globals.css` is only for `/embed/ops` and `/map3d`, and its class names collide.
- Map coordinates are **image pixels** `{x, y}` on `apps/web/public/map/nibiru-map-2026.webp` (3840×2016, origin top-left), never lat/lon.
- Every write goes through the server API. The browser only sees `NEXT_PUBLIC_*` variables.
- Ask before adding a dependency. Don't change the stack.
- Mock data stays labelled as mock (`simulated` flag, "Date simulate" in the UI).
- After UI changes, compare screenshots with the prototype in `design/beacon-redesign/`.
- `apps/mobile` and `crowd-ops-mobile` are standalone Expo projects, not npm workspaces.

## Glossary (Romanian UI words)

| Word | Meaning |
|---|---|
| Sarcină / sarcini | Task(s) assigned to a staff member |
| Hartă | Map |
| Asistent | The Claude staff assistant |
| Operațiuni | Operations, the control-room view |
| Alerte, Incidente, Camere, Semnale | Alerts, incidents (cases), cameras, signals (fan messages) |
| Aglomerație | Crowding (the heatmap layer) |
| Raportează | Report an incident |
| Preia cazul / Deleagă | Take the case / delegate it |
| Rezolvă | Resolve |
| liber, ocupat, pauză | Free, busy, on break (staff status) |
| în coadă | Queued (no suitable person free yet) |
| Trimite echipa | Send a team (turns a forecast alert into an incident) |
| Programul serii | The night's concert programme |
| Date simulate | Simulated data |
