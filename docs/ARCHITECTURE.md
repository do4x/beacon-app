# Architecture

> **What changed on 12–13 Dec:** the fan app (`/app`) and its visitor chat were removed. Staff are the users: the staff app
> is `/` (`apps/web/src/beacon/`), the control room is `/operatiuni`. Fan messages now come from the simulator or from
> outside agents through the MCP endpoint, and the visitor assistant lives outside the app (`agents/nibiru-visitor/`).
> The tool set in `agent/tools.ts` stays, shared by the MCP endpoint and the staff assistant. The sections on fan questions
> below describe those tools.

```
 Simulated cameras ──> Crowd watch ──┐        Forecast server (beacon-model/predictie, LightGBM, :8770)
 Fan messages (simulator / MCP) ─┐   │                  │  now, +10/+20/+30 min, any hour
 Staff reports (app / assistant) │   │                  v
                                 v   v
 +------------------------------ apps/server (Express 5) -------------------------------+
 | Classifier      claude-haiku-5-5 -> fan_messages(intent, urgency, zone)               |
 | Signal engine   every 30 s, 5-min window: rules -> Haiku copy -> alerts                |
 | Crowd watch     camera >= 5 pers/m2 -> incident; forecast -> alert "Trimite echipa"    |
 | Dispatcher      incident -> task -> nearest eligible staff (walking distance), queue,  |
 |                 escalation, one lock for all writes                                    |
 | Staff chat      incident / zone / department / DM channels, broadcasts with receipts   |
 | Staff assistant claude-sonnet-5-5, tool use, acts as the signed-in person              |
 | MCP endpoint    /api/mcp: schedule, places, KB, report_incident for outside agents     |
 | Routing         A* on a walk grid derived from the map image                           |
 | Demo simulator  scripted fan-message timeline                                          |
 +--------------------------------------+------------------------------------------------+
            |  JSON API under /api (Next rewrites /api -> Express)
            v
 apps/web (Next.js 16): / staff app (phone tabs, or the laptop layout >= 900 px), /operatiuni control room,
 /embed/ops (map for the Expo app's WebView), /map3d.   Expo apps: crowd-ops-mobile (Beacon), apps/mobile.
            |
 Supabase Postgres + Realtime: zones, pois, events, kb_chunks, fan_messages, incidents, alerts
 (optional: without it the server reads data/*.json and keeps writes in memory)
```

## Decision: tool use over structured data, light RAG only for free text

Most fan questions are **exact lookups**: "când cântă X?", "cea mai apropiată toaletă", "ce e acum pe Arena?".
Vector search is bad at these. Embeddings blur "Arena" and "Central Stage", can't compute "nearest to where I'm standing",
and will happily return a set time from the wrong day. So the agent answers them by **calling tools over structured data**:

| question | tool | data |
|---|---|---|
| when does X play / what's on now | `search_events`, `whats_on_now` | `events` + demo clock |
| where is X | `get_poi` (fuzzy, diacritics-insensitive) | `pois` |
| nearest toilet / bar / medical point | `find_nearest` (straight-line shortlist, re-ranked by walking distance) | `pois` + user position + walk grid |
| who sells pizza / coffee | `search_pois` (name + tags) | `pois` |
| rules, transport, prices, lockers… | `search_kb` | `kb_chunks` |
| show it on the map | `show_on_map` (map card + walking route) | `pois` + walk grid |
| report a problem | `report_incident` | writes `incidents` (`source = fan_report`) |

Only genuinely free-text knowledge (FAQ, rules, transport, prices, accessibility) goes through retrieval. That corpus is
small (a few dozen chunks), so we use **Postgres full-text search** (`tsvector` + `unaccent`, prefix terms OR-ed together,
words truncated to 5 characters as cheap Romanian stemming) through the `search_kb()` SQL function. No embeddings, no extra
infrastructure, fully explainable. `pgvector` is the upgrade path if the KB grows or paraphrase recall becomes a problem.

What this buys us for the pitch: answers are **grounded** (the system prompt forbids inventing times; the agent must call a
tool), **cheap** (small tool results instead of stuffed context) and **auditable** (every answer traces back to a row).

## Fan messages are sensors

1. A fan sends a message. The agent answers (streaming) **and**, asynchronously, Haiku classifies it into
   `{intent, urgency 0-3, lang}`. The zone comes from the user's map position (point-in-polygon), not from the LLM.
2. The row lands in `fan_messages`, and Realtime pushes it to the staff dashboard (messages/min, top intents, zone heat).
3. Every 30 s the signal engine aggregates per zone over a sliding 5-minute window using deterministic thresholds:
   water, toilet, queue, crowd, safety and medical intent counts, fan-reported incidents, and spikes against the zone's
   baseline. Rules decide *whether* to alert, so alerts are explainable and testable.
4. Haiku only writes the human copy (Romanian message + suggested action). A partial unique index enforces one open alert
   per (zone, kind). While an alert is open, its evidence is refreshed each run (no new LLM call).

### Signal rules (`apps/server/src/signals/engine.ts`, window = `SIGNAL_WINDOW_MIN`, default 5 min)

| kind | fires when (per zone, inside the window) |
|---|---|
| `water` | ≥ 6 messages with intent `water` (thirst, heat) |
| `toilet` | ≥ 6 `toilet` |
| `queue` | ≥ 5 `queue` |
| `crowd` | ≥ 4 `crowd` |
| `safety` | ≥ 3 `safety` |
| `medical` | ≥ 2 `medical`, **or** any fan-reported medical incident with severity 3 |
| `fan_reports` | ≥ 2 fan-reported incidents in the zone |
| `spike` | ≥ 15 messages **and** ≥ 3× the zone's own baseline (previous 30 min) |
| `transport_surge` | ≥ 10 `transport` messages resort-wide → crowding *predicted* at the bus stop zone |

The suggested action names the calmest large zone (lowest live pressure) as the place to pull staff from. If Haiku is
unavailable, deterministic templates produce the same structure.

Zone pressure (heat map) = `1 − exp(−w/12)`, where `w` sums intent weights (crowd/safety/medical 3, water/queue 1.5,
toilet 1 …) × (1 + 0.5·urgency) over the window, plus 2.5 × severity per open incident (`packages/shared/pressure.ts`).

### Crowd watch (`apps/server/src/signals/crowd.ts`, every `SIGNAL_INTERVAL_SEC`)
Asks the prediction server (`FORECAST_URL`, `beacon-model/predictie/server.py`) for now, +10, +20 and +30 min, on the app's clock.
A place = 5 m cells at or above `prag_alerta_pers_m2` (5), at least 100 m².
- **Now, from a camera reading** → `insertIncident` (crowd, severity 3, `ai_alert`) → auto-assigned. One per place (60 m), not
  again for 10 min after it is resolved. If there is no fresh reading, "now" is a forecast too and sends nobody.
- **Forecast** → alert `crowd_forecast`, one per zone, closed by itself when no longer predicted. `POST /api/alerts/:id/dispatch`
  ("Trimite echipa") turns it into an incident for 3 people; pressing twice sends one team.
- `GET /api/cameras/forecast?plus=|ts=` and `/forecast/status` feed the heatmap's time control (503 when the server is off).

### Model settings
- Staff assistant: `claude-sonnet-5-5`, tool loop in `apps/server/src/staff/assistant.ts`, `effort: "low"`, server-side
  refusal fallback (`fallbacks: "default"`), prompt caching, per-person history in server memory.
- Classification and alert copy: `claude-haiku-5-5`, structured output (zod), thinking off, `effort: "low"`.
- Without a key or when the API fails: keyword rules classify, templates write alert copy, the assistant reports that it is off.

## Map
`CRS.Simple` + the stitched official 2D map as an `ImageOverlay`. Coordinates are image pixels and nothing is
geo-referenced (deliberate: 24 h, simulated positions). POI positions were estimated from the screenshots and are
corrected by editing `data/pois.json` (zones: `data/zones.json`) and re-running `npm run seed`.

### Walking routes
`scripts/build-walkgrid.py` classifies the map image into a 4-px grid (`data/walkgrid.bin`, 603×340): beige alleys and
grey plazas = walkway (cost 1), lawns = walkable but costly (cost 4), stalls / trees / water / labels = blocked. Only the
largest connected region is kept, so endpoints never snap into isolated pockets; the rail crossing is forced open.
`packages/shared/route.ts` runs A* (octile heuristic, no corner cutting) and then line-of-sight smoothing, which takes
2–11 ms per route. The server attaches the route to every map card, and all quoted distances are walking distances.

### 3D view (experimental)
`apps/web/src/components/Map3D.tsx` (three.js, lazy-loaded) drapes the same map image on a ground plane and derives the
3D layer from its colours: pink/purple stall areas become instanced boxes (taller near the stages), dark-green tree
areas become instanced low-poly trees. Pins, the route tube and the user marker use the same pixel coordinates
(`x − W/2, y − H/2` in world units). It is procedural, not the official OMNIS model.

Only the chat's destination (pink tag) and the route are highlighted by default. The `FILTERS` list in `Map3D.tsx`
defines a top filter bar (icon + RO/EN name); each filter toggles a hidden `THREE.Group` of pins, so switching is instant.
Place names are HTML tags drawn by three's `CSS2DRenderer`, decluttered every few frames (nearest first, overlapping
or > 1500 units away hidden).

## Staff chat & dispatch

JSON API under `/api/staff/*` (`apps/server/src/routes/staffchat.ts`). UI: the staff app at `/` (`apps/web/src/beacon/`:
**Sarcină** with the current task and its steps, **Hartă** with staff and the route, **Chat** with channels, unread counts,
DMs and broadcast "Am citit" receipts, **Asistent**), and the cases on `/operatiuni` (**Incidente**: assignees, queue and
escalation badges, Preia / Deleagă / Rezolvă). `store.ts` polls the server every few seconds.
Runtime state lives in server memory (`apps/server/src/staff/`), seeded from MOCK files in `data/staff/`
(`coordinators.json`, `employees.json` from `python scripts/gen-staff.py`, plus `departments.json`, `routing-rules.json`,
`zone-aliases.json`). No Supabase tables; a debounced debug snapshot goes to `data/staff/runtime-state.json` (gitignored,
never read back). `POST /api/staff/reset` reloads the seeds. `npm run staff:demo` runs every scenario below with assertions.

**People and zones.** 1 head coordinator + 4 zone coordinators (each of the 12 map zones has exactly one) and 46 employees.
Effective zone = `manual_zone_id` when a coordinator pinned the person, otherwise `zoneForPoint(last_gps)`. When it
changes, the open `zone_history` entry is closed, a new one is opened and the person auto-leaves/joins the zone channels.
Zone adjacency is computed once from the polygons (min vertex-to-edge distance < 60 px).

**Channels.** `broadcast` (one; only coordinators post, everyone acknowledges with "Am citit"; receipts list who has *not*
read among on-shift staff), `zone` (one per zone, membership = on-shift staff whose effective zone it is + the zone's
coordinator + the head), `department` (one per department), `incident` (one per task, created on its first assignee:
reporter incl. `fan:<session>`, assignees, zone coordinator; every event is a system message; archived on resolve), `dm`
(1:1 plus the `coordonatori` group). `GET /api/staff/report/night` turns the incident channels into the end-of-night report.

### Routing (`data/staff/routing-rules.json`)

| task type | pool | extras |
|---|---|---|
| `toaleta`, `curatenie` | curatenie | |
| `medical` (always urgent) | anyone with `prim_ajutor`; only the medical department at severity 3 or when the text mentions a fracture / bleeding (`escalation_keywords`) | + nearest 1 securitate |
| `copil_pierdut` (always urgent) | securitate, bonus `comunicare_copii` | system message in the zone channel, the neighbour zone channels and the securitate channel |
| `securitate`, `aglomeratie` | securitate | |
| `tehnic` | tehnic, bonus `electrician` | |
| `bar_logistica` | bar_logistica | |
| `altele` | the zone coordinator (then the head) | |

Incidents map as medical→medical, security→securitate, crowd→aglomeratie, lost_person→copil_pierdut,
technical→tehnic, cleanliness→curatenie (→toaleta when the text mentions toilets), other→altele. Severity 3 or an
always-urgent type → `urgent`. **Every `insertIncident`** (chat `report_incident`, `POST /api/incidents`, simulator)
creates a task fire-and-forget; the incident's `status` / `assigned_to` (assignee names) are kept in sync.

### Assignment (no accept step)
Eligible = on shift at `now()`, status `liber`, active tasks < capacity, right department/skills. Shortlist the 10
nearest by straight line, then score with the real walking distance (lower is better, constants `SCORE` in `dispatch.ts`):

```
score = walking_m × 1.0 + active_tasks × 80 − (same zone ? 60 : 0) − (has a required/bonus skill ? 50 : 0)
```

Normal → the best 1. Urgent → the top 3 at once, plus the zone coordinator as a `coordinator` assignee (doesn't count
against capacity). A worker becomes `ocupat` when active tasks reach capacity.

**The reporter goes first**: a staff member who reports a case (`reporter_id` on `POST /api/incidents` / `/api/staff/tasks`)
takes one place if they are eligible and within `STAFF_QUEUE_MAX_M`. The rest of the team is chosen as above.

### Manual assignment
`POST /api/incidents/:id/assign` or `/api/staff/tasks/:id/assign` with `{staff_id, by}`: "Preia cazul" (`by` = `staff_id`) or
"Deleagă cazul". It fills one open place. The person must be on shift, free and under capacity (409 otherwise, also when
no place is left); department and skills are only a warning (`packages/shared/assign.ts`), because a case waits exactly when
nobody suitable is free. An open incident whose task was lost in a restart gets its task back first. The cards show
"Rezolvă" only once somebody is assigned; this is a UI rule, the API and the assistant can still resolve unassigned tasks.

### Concurrency
- **One critical section**: `withDispatchLock(fn)` is a promise-chain mutex. Every read+write of staff/task state
  (dispatch, resolve, status, GPS, escalation, queue drain) runs inside it, so async DB writes can't interleave.
- **Batches**: reports arriving within `STAFF_BATCH_MS` (300 ms), plus anything pending when the lock is acquired, are
  dispatched together (`POST /api/staff/tasks/batch` forces one batch). Phase 1 scores candidates for every task
  against the same state; phase 2 goes in rank order (urgent, then severity, then `created_at`).
- **Optimistic check**: each staff record has a `version` (bumped on every assignment/release). A task takes a
  candidate only if the version is unchanged and they are still free. Otherwise it's a **concurrency move**:
  `concurrency.conflicted = true`, `moves++`, `lost_to += {staff_id, winning_task_id, at}`, the list is recomputed and
  the task tries the next best person.

### Queue and escalation
- Team size = `staff_required` (optional on `POST /api/staff/tasks` and `POST /api/incidents`, 1–20), otherwise 3 for urgent
  and 1 for normal. `staff_still_needed` counts who is missing; a short team starts working (`asignat`) but the task keeps its
  place in the queue until the team is complete. Extras (the security person on `medical`) are not counted.
- `required_skills`, `required_departments` (empty list = any) and `has_concurrency` on a task override the routing rule.
- No eligible person left → `in_coada` (priority queue: urgent first, then contested tasks, severity, oldest). Whenever someone becomes free
  (task resolved, break over, shift start detected by the 15 s ticker), they take the first queued task they're eligible
  for within `STAFF_QUEUE_MAX_M` (600 m walking; no limit for urgent). Marked `from_queue`.
- Resolving (`PATCH /api/staff/tasks/:id {status:"rezolvat"}`, or resolving the linked incident) frees every worker,
  archives the incident channel and drains the queue for the freed people.
- The 15 s ticker escalates tasks not resolved within `STAFF_ESCALATE_MIN` (10 min; urgent 5): `escalated = true`, the
  zone coordinator is added (the head coordinator if the zone coordinator is already on it); one more period → head
  coordinator. Each escalation is a system message in the incident channel and in the `coordonatori` group.

### Staff chatbot ("Asistent staff")
`POST /api/staff/assistant {staff_id, session_id, message}` → `{reply, actions[]}` (`apps/server/src/staff/assistant.ts`;
UI: the **Asistent** tab or page of `/`). claude-sonnet-5-5 with tool use, acting as the signed-in person (profile → test account to switch): `my_status`, `list_tasks`, `get_task`, `create_task` (place/zone name → position, then the normal
dispatcher), `resolve_task` (assignees or coordinators only), `set_my_status`, `find_staff` (walking distance, like the
dispatcher), `read_messages`, `send_message` (membership and broadcast rules enforced by `postMessage`),
`queue_and_report`, `search_procedures` (the KB). Writes go through the same functions as the JSON API, so they take
the dispatch lock. History is in memory per `staff_id:session_id` (4 h idle TTL).

## MCP endpoint for external agents

`POST /api/mcp` (also `/mcp` on the Express port; apps/server/src/mcp.ts) is a stateless Streamable HTTP MCP server so other people's agents
(Claude Managed Agents, the Agent SDK, Claude apps) can use NIBIRU data. It exposes the visitor chat's tools
from `src/agent/tools.ts` (same schemas and implementations): `search_events`, `whats_on_now`, `get_poi`,
`find_nearest`, `search_pois`, `search_kb`, `report_incident`. `show_on_map` is left out (it drives our own map UI).
MCP callers have no user position, so location-based tools take image-pixel `x, y`.
If `MCP_TOKEN` is set, clients must send `Authorization: Bearer <MCP_TOKEN>`; otherwise the endpoint is open,
and `report_incident` from it creates real (fan_report) incidents.

## Cameras: what is built and what is not
- **Built:** a simulated plan of 120 cameras on the official map (`data/cameras/`, `packages/shared/cameras/`): coverage,
  blind zones, camera-down simulation, and a simulated density snapshot that feeds the heatmap. The forecast server
  (`beacon-model/predictie`) predicts the heatmap from the programme, ticket sales, artist popularity and the latest
  reading (with `--live-simulat`, a simulated reading every 10 minutes). Crowd watch turns readings and forecasts into
  incidents and alerts (above).
- **Not connected:** counting people in real video. `beacon-model/beacon/` has a ZIP head counter tested on public crowd
  datasets; it is not wired to the app. The original plan is `docs/PLAN-camera-analytics.md`.
