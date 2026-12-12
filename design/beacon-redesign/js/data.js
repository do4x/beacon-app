// Beacon redesign prototype: mock data for the HTML/JS prototype (classic script, sets window.BEACON_DATA).
// SIMULATED DEMO DATA (simulated: true). Staff, tasks, messages and the crowd heatmap are not real.
//
// How it was produced (2026-12-12):
//  - apps/server was started without .env (in memory, no Supabase, no Anthropic key) on its demo clock
//    (Saturday 2026-07-18, Europe/Bucharest). A Saturday-night scenario was scripted through the server's own
//    HTTP API (POST /api/demo/clock to set the hour, POST /api/staff/tasks, /channels/:id/messages, /dm,
//    /messages/:id/read, PATCH /api/staff/tasks/:id ...). Dispatch, escalations (by the server's 15 s ticker),
//    ids, timestamps, read_by and unread counts are exactly what the server produced.
//  - Captured with GET /api/staff/ops, /api/staff/channels?staff_id=, /api/staff/channels/:id/messages,
//    /api/staff/broadcast/receipts, /api/staff/report/night, /api/staff/departments and /api/route (walking routes).
//  - From repo files: zones (data/zones.json + computed centroid), pois (selection of data/pois.json),
//    heat (crowd-ops-mobile/assets/map/heat.json), schedule (data/events.json, mock program),
//    assistant copy (crowd-ops-mobile/src/screens/AssistantScreen.js). assistant.sample is hand-written (mock: true).
// Times are ISO UTC: show them in Europe/Bucharest (UTC+3 in July). "Now" is meta.serverNow (22:39:40 local).
// Coordinates are image pixels on the 3840x2016 map (origin top-left), as in the app.
window.BEACON_DATA = {
  "meta": {
    "capturedAt": "2026-12-12T19:40:00.236Z",
    "simulated": true,
    "note": "Date simulate capturate de la serverul Beacon în memorie (demo).",
    "serverNow": "2026-07-18T19:39:40.002Z",
    "meId": "stf-021",
    "timezone": "Europe/Bucharest",
    "pxToM": 0.338,
    "mapSize": {"width": 3840, "height": 2016},
    "walkMetersPerMin": 75,
    "source": "apps/server (Express 5) pornit fără .env: fără Supabase, fără ANTHROPIC_API_KEY, ceas demo. Scenariul a fost scris prin API-ul serverului (POST /api/demo/clock pentru oră, /api/staff/*), apoi capturat.",
    "scenario": {
      "mainTaskId": "tsk-012",
      "openTaskIds": ["tsk-005", "tsk-006", "tsk-007", "tsk-008", "tsk-009", "tsk-010", "tsk-011", "tsk-012"],
      "resolvedTaskIds": ["tsk-001", "tsk-002", "tsk-003", "tsk-004"],
      "escalatedTaskIds": ["tsk-005", "tsk-006", "tsk-009"],
      "queuedTaskIds": [],
      "broadcastMessageIds": ["msg-00012", "msg-00045", "msg-00092"],
      "unreadFor": {
        "stf-021": {
          "ch-inc-tsk-012": 2,
          "ch-zone-central-stage": 2,
          "dm-stf-021-stf-024": 1,
          "ch-dept-medical": 1,
          "ch-broadcast": 1,
          "dm-stf-003-stf-021": 0
        },
        "stf-008": {"ch-inc-tsk-006": 1, "ch-zone-central-stage": 3, "ch-dept-securitate": 3, "ch-broadcast": 1},
        "stf-003": {
          "dm-coordonatori": 5,
          "ch-inc-tsk-012": 1,
          "ch-inc-tsk-006": 6,
          "ch-inc-tsk-011": 3,
          "ch-zone-central-stage": 2,
          "ch-broadcast": 0,
          "ch-zone-food-corner": 2,
          "ch-zone-promenada-est": 1,
          "dm-stf-003-stf-021": 0
        },
        "stf-001": {
          "dm-coordonatori": 4,
          "ch-inc-tsk-009": 12,
          "ch-inc-tsk-006": 0,
          "ch-zone-arena": 2,
          "ch-zone-central-stage": 9,
          "ch-zone-piateta": 2,
          "ch-broadcast": 0,
          "ch-zone-food-corner": 4,
          "ch-zone-fashion-street": 1,
          "ch-zone-promenada-nord": 2,
          "ch-zone-sport": 1,
          "ch-zone-hype-acces-est": 2,
          "ch-zone-promenada-est": 1,
          "ch-zone-berarie-parc": 2,
          "ch-zone-parcul-planetelor": 1,
          "ch-zone-parcare-autobuz": 1
        }
      },
      "hand_written": ["assistant.sample"],
      "from_repo_files": {
        "zones": "data/zones.json",
        "pois": "data/pois.json (selecție)",
        "heat": "crowd-ops-mobile/assets/map/heat.json",
        "schedule": "data/events.json (program MOCK)",
        "assistant": "crowd-ops-mobile/src/screens/AssistantScreen.js"
      }
    }
  },
  "demoIdentities": ["stf-021", "stf-008", "stf-003", "stf-001"],
  "ops": {
    "now": "2026-07-18T19:39:40.002Z",
    "note": "Personal și sarcini MOCK (simulated: true).",
    "config": {
      "score": {"PER_WALKING_M": 1, "PER_ACTIVE_TASK": 80, "SAME_ZONE_BONUS": 60, "SKILL_BONUS": 50},
      "batch_window_ms": 300,
      "escalate_min": 10,
      "queue_max_m": 600
    },
    "departments": [
      {
        "id": "securitate",
        "name": "Securitate",
        "icon": "🛡️",
        "description": "Pază, control acces, gestionarea mulțimii, copii pierduți, intervenții la conflicte.",
        "default_skills": ["stingator", "gestionare_multimi", "comunicare_radio"]
      },
      {
        "id": "medical",
        "name": "Medical",
        "icon": "🩺",
        "description": "Prim ajutor, echipaje mobile, legătura cu punctul medical principal (Spital).",
        "default_skills": ["prim_ajutor", "defibrilator"]
      },
      {
        "id": "curatenie",
        "name": "Curățenie",
        "icon": "🧹",
        "description": "Toalete, deșeuri, curățenie pe alei și în zonele de mâncare.",
        "default_skills": ["curatenie_sanitare", "gestionare_deseuri"]
      },
      {
        "id": "bar_logistica",
        "name": "Bar/Logistică",
        "icon": "🍹",
        "description": "Aprovizionare baruri, apă, transport marfă, stocuri.",
        "default_skills": ["stoc_bar", "transport_marfa"]
      },
      {
        "id": "tehnic",
        "name": "Tehnic",
        "icon": "🔧",
        "description": "Electricitate, sunet, lumini, rețea, generatoare.",
        "default_skills": ["electrician", "sunet", "lumini"]
      },
      {
        "id": "coordonare",
        "name": "Coordonare",
        "icon": "🎧",
        "description": "Coordonatori de zonă și coordonatorul șef. Primesc escaladările și scriu pe canalul de anunțuri.",
        "default_skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor"]
      }
    ],
    "zones": [
      {
        "id": "arena",
        "name": "NIBIRU Arena",
        "neighbours": ["parcul-planetelor", "piateta", "hype-acces-est"]
      },
      {
        "id": "central-stage",
        "name": "Central Stage",
        "neighbours": ["food-corner", "promenada-nord", "promenada-est"]
      },
      {
        "id": "food-corner",
        "name": "Food Corner",
        "neighbours": ["central-stage", "promenada-nord", "sport", "piateta", "hype-acces-est", "promenada-est", "fashion-street"]
      },
      {
        "id": "fashion-street",
        "name": "Fashion Street",
        "neighbours": ["food-corner", "sport", "piateta"]
      },
      {
        "id": "promenada-nord",
        "name": "Promenada Nord",
        "neighbours": ["central-stage", "food-corner", "sport", "berarie-parc"]
      },
      {
        "id": "sport",
        "name": "Terenuri sport & parteneri",
        "neighbours": ["food-corner", "fashion-street", "promenada-nord", "berarie-parc", "parcul-planetelor"]
      },
      {
        "id": "berarie-parc",
        "name": "Berăria & Parc de distracții",
        "neighbours": ["promenada-nord", "sport", "parcul-planetelor"]
      },
      {
        "id": "parcul-planetelor",
        "name": "Parcul Planetelor & Experiențe",
        "neighbours": ["arena", "berarie-parc", "sport", "piateta"]
      },
      {
        "id": "piateta",
        "name": "Piațeta NIBIRU & Space Theatre",
        "neighbours": ["arena", "food-corner", "fashion-street", "parcul-planetelor", "hype-acces-est"]
      },
      {
        "id": "hype-acces-est",
        "name": "Hype Play & Acces Est",
        "neighbours": ["arena", "food-corner", "piateta", "promenada-est"]
      },
      {
        "id": "promenada-est",
        "name": "Promenada Est (Str. Emil Costinescu)",
        "neighbours": ["central-stage", "food-corner", "hype-acces-est"]
      },
      {
        "id": "parcare-autobuz",
        "name": "Parcare & Stația de autobuz",
        "neighbours": []
      }
    ],
    "people": [
      {
        "id": "stf-001",
        "name": "Andreea Ciobanu",
        "role": "coordinator",
        "department": "coordonare",
        "skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor", "comunicare_presa"],
        "languages": ["ro", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "piateta"},
        "status": "liber",
        "capacity": 3,
        "active_task_ids": [],
        "last_gps": {"x": 2911, "y": 1083, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "piateta", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 2},
        "simulated": true,
        "coordinator_zone_ids": [
          "arena", "central-stage", "food-corner", "fashion-street", "promenada-nord", "sport", "berarie-parc",
          "parcul-planetelor", "piateta", "hype-acces-est", "promenada-est", "parcare-autobuz"
        ],
        "coordinator_level": "head",
        "zone_name": "Piațeta NIBIRU & Space Theatre",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-002",
        "name": "Bianca Radu",
        "role": "coordinator",
        "department": "coordonare",
        "skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "liber",
        "capacity": 3,
        "active_task_ids": [],
        "last_gps": {"x": 2695, "y": 1418, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "coordinator_zone_ids": ["arena", "piateta", "hype-acces-est"],
        "coordinator_level": "zone",
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-003",
        "name": "Alexandra Stan",
        "role": "coordinator",
        "department": "coordonare",
        "skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor"],
        "languages": ["ro", "it", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "food-corner"},
        "status": "liber",
        "capacity": 3,
        "active_task_ids": [],
        "last_gps": {"x": 2938, "y": 949, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "food-corner",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 2},
        "simulated": true,
        "coordinator_zone_ids": ["central-stage", "food-corner", "promenada-est"],
        "coordinator_level": "zone",
        "zone_name": "Food Corner",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-004",
        "name": "Daniel Matei",
        "role": "coordinator",
        "department": "coordonare",
        "skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "promenada-nord"},
        "status": "liber",
        "capacity": 3,
        "active_task_ids": [],
        "last_gps": {"x": 2496, "y": 660, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "promenada-nord",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "coordinator_zone_ids": ["fashion-street", "promenada-nord", "sport"],
        "coordinator_level": "zone",
        "zone_name": "Promenada Nord",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-005",
        "name": "Simona Dobre",
        "role": "coordinator",
        "department": "coordonare",
        "skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcul-planetelor"},
        "status": "liber",
        "capacity": 3,
        "active_task_ids": [],
        "last_gps": {"x": 1653, "y": 1171, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcul-planetelor",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "coordinator_zone_ids": ["berarie-parc", "parcul-planetelor", "parcare-autobuz"],
        "coordinator_level": "zone",
        "zone_name": "Parcul Planetelor & Experiențe",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-006",
        "name": "Roxana Cojocaru",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro", "en", "fr"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-009"],
        "last_gps": {"x": 2524, "y": 1557, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-007",
        "name": "Tudor Nistor",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro", "en", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "manual", "manual_zone_id": "arena", "current_zone_id": "arena"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2405, "y": 1439, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "manual", "by": "stf-002"}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-008",
        "name": "Gabriel Marin",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "central-stage"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-006"],
        "last_gps": {"x": 3105, "y": 664, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-009",
        "name": "Marius Preda",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "central-stage"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-012"],
        "last_gps": {"x": 3248, "y": 664, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-010",
        "name": "Tudor Gheorghe",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio"],
        "languages": ["ro", "es", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "hype-acces-est"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-007"],
        "last_gps": {"x": 3421, "y": 1653, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "hype-acces-est",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Hype Play & Acces Est",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-011",
        "name": "Adrian Neagu",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "berarie-parc"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1964, "y": 497, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "berarie-parc",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Berăria & Parc de distracții",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-012",
        "name": "Bianca Rusu",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro", "fr", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcare-autobuz"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 648, "y": 207, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcare-autobuz",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Parcare & Stația de autobuz",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-013",
        "name": "Andrei Oprea",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "comunicare_copii"],
        "languages": ["ro", "fr", "hu"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "piateta"},
        "status": "pauza",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2667, "y": 1274, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "piateta", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Piațeta NIBIRU & Space Theatre",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-014",
        "name": "Florin Stoica",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio"],
        "languages": ["ro", "it", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "food-corner"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-006"],
        "last_gps": {"x": 2995, "y": 962, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "food-corner",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Food Corner",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-015",
        "name": "Corina Munteanu",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor", "comunicare_copii"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "promenada-nord"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-006"],
        "last_gps": {"x": 2501, "y": 607, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "promenada-nord",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 1, "tasks_received": 2},
        "simulated": true,
        "zone_name": "Promenada Nord",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-016",
        "name": "Mădălina Sandu",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor"],
        "languages": ["ro", "en", "hu"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcul-planetelor"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1565, "y": 1762, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcul-planetelor",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Parcul Planetelor & Experiențe",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-017",
        "name": "Florin Gheorghe",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "prim_ajutor", "comunicare_copii"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "sport"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-010"],
        "last_gps": {"x": 2023, "y": 863, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "sport", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Terenuri sport & parteneri",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-018",
        "name": "Bogdan Marin",
        "role": "employee",
        "department": "securitate",
        "skills": ["stingator", "gestionare_multimi", "comunicare_radio", "comunicare_copii"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T23:00:00+03:00", "end": "2026-07-19T07:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "promenada-est"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 3296, "y": 1044, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "promenada-est",
            "from": "2026-07-18T23:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Promenada Est (Str. Emil Costinescu)",
        "on_shift": false,
        "available": false
      },
      {
        "id": "stf-019",
        "name": "Ana Cojocaru",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator"],
        "languages": ["ro", "hu", "de"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-009"],
        "last_gps": {"x": 2754, "y": 1577, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-020",
        "name": "Alina Toma",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator", "paramedic"],
        "languages": ["ro", "en", "fr"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-009"],
        "last_gps": {"x": 2615, "y": 1631, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-021",
        "name": "Lucian Popa",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "manual", "manual_zone_id": "central-stage", "current_zone_id": "central-stage"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-012"],
        "last_gps": {"x": 3228, "y": 534, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "manual",
            "by": "stf-003"
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-022",
        "name": "Simona Stoica",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator", "paramedic"],
        "languages": ["ro", "de"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcul-planetelor"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-012"],
        "last_gps": {"x": 2284, "y": 1011, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcul-planetelor",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Parcul Planetelor & Experiențe",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-023",
        "name": "Andreea Oprea",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator", "paramedic"],
        "languages": ["ro", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcul-planetelor"},
        "status": "pauza",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1908, "y": 1213, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcul-planetelor",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Parcul Planetelor & Experiențe",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-024",
        "name": "Vlad Lungu",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "piateta"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-009"],
        "last_gps": {"x": 2465, "y": 1161, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "piateta", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Piațeta NIBIRU & Space Theatre",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-025",
        "name": "Ștefan Dumitru",
        "role": "employee",
        "department": "medical",
        "skills": ["prim_ajutor", "defibrilator", "paramedic"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T23:00:00+03:00", "end": "2026-07-19T07:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "berarie-parc"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1979, "y": 586, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "berarie-parc",
            "from": "2026-07-18T23:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Berăria & Parc de distracții",
        "on_shift": false,
        "available": false
      },
      {
        "id": "stf-026",
        "name": "Andrei Voicu",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "food-corner"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2808, "y": 861, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "food-corner",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Food Corner",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-027",
        "name": "Diana Stoica",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "food-corner"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2742, "y": 911, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "food-corner",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Food Corner",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-028",
        "name": "Paul Toma",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "fashion-street"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2697, "y": 983, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "fashion-street",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Fashion Street",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-029",
        "name": "Paul Constantin",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro", "en", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2443, "y": 1575, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 1, "tasks_received": 1},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-030",
        "name": "Denisa Tudose",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "central-stage"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 3438, "y": 553, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-031",
        "name": "Marius Florea",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "piateta"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2576, "y": 1076, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "piateta", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Piațeta NIBIRU & Space Theatre",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-032",
        "name": "Raluca Dumitru",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "berarie-parc"},
        "status": "pauza",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1819, "y": 789, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "berarie-parc",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Berăria & Parc de distracții",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-033",
        "name": "Simona Voicu",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro", "hu", "en"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcul-planetelor"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1847, "y": 1377, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcul-planetelor",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Parcul Planetelor & Experiențe",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-034",
        "name": "Bogdan Preda",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "promenada-nord"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-005"],
        "last_gps": {"x": 2611, "y": 606, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "promenada-nord",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Promenada Nord",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-035",
        "name": "Cristina Stoica",
        "role": "employee",
        "department": "curatenie",
        "skills": ["curatenie_sanitare", "gestionare_deseuri"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T23:00:00+03:00", "end": "2026-07-19T07:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "hype-acces-est"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 3255, "y": 1346, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "hype-acces-est",
            "from": "2026-07-18T23:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Hype Play & Acces Est",
        "on_shift": false,
        "available": false
      },
      {
        "id": "stf-036",
        "name": "Răzvan Sandu",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro", "de", "fr"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "manual", "manual_zone_id": "berarie-parc", "current_zone_id": "berarie-parc"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2010, "y": 681, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "berarie-parc",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "manual",
            "by": "stf-005"
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Berăria & Parc de distracții",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-037",
        "name": "Teodora Stan",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "berarie-parc"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 1878, "y": 785, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "berarie-parc",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 1, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Berăria & Parc de distracții",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-038",
        "name": "Ionuț Cojocaru",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro", "it"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2662, "y": 1479, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-039",
        "name": "Daniel Florea",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro", "fr"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "food-corner"},
        "status": "pauza",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2967, "y": 877, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "food-corner",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Food Corner",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-040",
        "name": "Denisa Popescu",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro", "fr"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "promenada-nord"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2799, "y": 665, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "promenada-nord",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Promenada Nord",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-041",
        "name": "Adrian Toma",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa", "permis_motostivuitor"],
        "languages": ["ro", "es", "hu"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "manual", "manual_zone_id": "piateta", "current_zone_id": "piateta"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2716, "y": 1188, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "piateta", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "manual", "by": "stf-002"}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Piațeta NIBIRU & Space Theatre",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-042",
        "name": "Răzvan Voicu",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "central-stage"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-011"],
        "last_gps": {"x": 3265, "y": 705, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-043",
        "name": "Ionuț Nistor",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa"],
        "languages": ["ro", "en", "fr"],
        "shift": {"start": "2026-07-19T00:00:00+03:00", "end": "2026-07-19T08:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "promenada-est"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 3435, "y": 855, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "promenada-est",
            "from": "2026-07-19T00:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Promenada Est (Str. Emil Costinescu)",
        "on_shift": false,
        "available": false
      },
      {
        "id": "stf-044",
        "name": "Florin Mihăilescu",
        "role": "employee",
        "department": "bar_logistica",
        "skills": ["stoc_bar", "transport_marfa", "permis_motostivuitor"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcare-autobuz"},
        "status": "offline",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 179, "y": 133, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcare-autobuz",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Parcare & Stația de autobuz",
        "on_shift": false,
        "available": false
      },
      {
        "id": "stf-045",
        "name": "Radu Tudose",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini", "it_retea"],
        "languages": ["ro", "hu", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "manual", "manual_zone_id": "arena", "current_zone_id": "arena"},
        "status": "liber",
        "capacity": 2,
        "active_task_ids": [],
        "last_gps": {"x": 2389, "y": 1763, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "manual", "by": "stf-002"}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-046",
        "name": "Ana Gheorghe",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini", "electrician"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "arena"},
        "status": "liber",
        "capacity": 2,
        "active_task_ids": [],
        "last_gps": {"x": 2501, "y": 1528, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "arena", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "NIBIRU Arena",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-047",
        "name": "Ioana Preda",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini"],
        "languages": ["ro", "es", "it"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "central-stage"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 3023, "y": 631, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-048",
        "name": "Tudor Tudose",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini", "electrician"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "central-stage"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 3436, "y": 687, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "central-stage",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 1, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Central Stage",
        "on_shift": true,
        "available": true
      },
      {
        "id": "stf-049",
        "name": "Tudor Popescu",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini", "electrician"],
        "languages": ["ro"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "piateta"},
        "status": "ocupat",
        "capacity": 1,
        "active_task_ids": ["tsk-008"],
        "last_gps": {"x": 2607, "y": 1275, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {"zone_id": "piateta", "from": "2026-07-18T18:00:00+03:00", "to": null, "source": "shift_start", "by": null}
        ],
        "stats": {"tasks_done": 0, "tasks_received": 1},
        "simulated": true,
        "zone_name": "Piațeta NIBIRU & Space Theatre",
        "on_shift": true,
        "available": false
      },
      {
        "id": "stf-050",
        "name": "Bogdan Lungu",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini", "electrician"],
        "languages": ["ro", "en", "hu"],
        "shift": {"start": "2026-07-18T23:00:00+03:00", "end": "2026-07-19T07:00:00+03:00"},
        "zone_assignment": {"mode": "manual", "manual_zone_id": "berarie-parc", "current_zone_id": "berarie-parc"},
        "status": "liber",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2006, "y": 460, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "berarie-parc",
            "from": "2026-07-18T23:00:00+03:00",
            "to": null,
            "source": "manual",
            "by": "stf-005"
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Berăria & Parc de distracții",
        "on_shift": false,
        "available": false
      },
      {
        "id": "stf-051",
        "name": "Bianca Moldovan",
        "role": "employee",
        "department": "tehnic",
        "skills": ["sunet", "lumini", "electrician"],
        "languages": ["ro", "en", "es"],
        "shift": {"start": "2026-07-18T18:00:00+03:00", "end": "2026-07-19T04:00:00+03:00"},
        "zone_assignment": {"mode": "location", "manual_zone_id": null, "current_zone_id": "parcul-planetelor"},
        "status": "pauza",
        "capacity": 1,
        "active_task_ids": [],
        "last_gps": {"x": 2240, "y": 1088, "at": "2026-07-18T22:25:00+03:00"},
        "zone_history": [
          {
            "zone_id": "parcul-planetelor",
            "from": "2026-07-18T18:00:00+03:00",
            "to": null,
            "source": "shift_start",
            "by": null
          }
        ],
        "stats": {"tasks_done": 0, "tasks_received": 0},
        "simulated": true,
        "zone_name": "Parcul Planetelor & Experiențe",
        "on_shift": true,
        "available": false
      }
    ],
    "tasks": [
      {
        "id": "tsk-012",
        "source": "staff",
        "reporter_id": "stf-009",
        "type": "medical",
        "priority": "urgent",
        "severity": 3,
        "description": "Leșin lângă scenă",
        "x": 3120,
        "y": 760,
        "zone_id": "central-stage",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-021",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": 152,
            "score": 42,
            "reason": "152 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
            "role": "worker",
            "name": "Lucian Popa",
            "department": "medical"
          },
          {
            "staff_id": "stf-022",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": 309,
            "score": 259,
            "reason": "309 m pe jos · 0 sarcini active · skill prim_ajutor",
            "role": "worker",
            "name": "Simona Stoica",
            "department": "medical"
          },
          {
            "staff_id": "stf-009",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": 63,
            "score": 3,
            "reason": "extra securitate · 63 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Marius Preda",
            "department": "securitate"
          },
          {
            "staff_id": "stf-003",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": null,
            "score": null,
            "reason": "sarcină urgentă în zona lui",
            "role": "coordinator",
            "name": "Alexandra Stan",
            "department": "coordonare"
          }
        ],
        "required_count": 3,
        "required_skills": ["prim_ajutor"],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:36:20.003Z",
        "events": [
          {
            "at": "2026-07-18T19:36:20.003Z",
            "text": "Sarcină creată (medical, urgent, sev. 3) în Central Stage: Leșin lângă scenă"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "✅ Lucian Popa (medical) asignat automat: 152 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "✅ Simona Stoica (medical) asignat automat: 309 m pe jos · 0 sarcini active · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "✅ Marius Preda (securitate) asignat automat: extra securitate · 63 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "🎧 Coordonator Alexandra Stan adăugat și notificat: sarcină urgentă în zona lui"
          },
          {"at": "2026-07-18T19:36:20.304Z", "text": "ℹ️ Echipă incompletă: 3 oameni disponibili."}
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-012",
        "zone_name": "Central Stage"
      },
      {
        "id": "tsk-011",
        "source": "staff",
        "reporter_id": "stf-039",
        "type": "bar_logistica",
        "priority": "normal",
        "severity": 1,
        "description": "Barul Food Corner (nord) a rămas fără gheață și apă plată.",
        "x": 2960,
        "y": 954,
        "zone_id": "food-corner",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-042",
            "assigned_at": "2026-07-18T19:35:10.304Z",
            "distance_m": 146,
            "score": 146,
            "reason": "146 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Răzvan Voicu",
            "department": "bar_logistica"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:35:10.003Z",
        "events": [
          {
            "at": "2026-07-18T19:35:10.003Z",
            "text": "Sarcină creată (bar_logistica, normal, sev. 1) în Food Corner: Barul Food Corner (nord) a rămas fără gheață și apă plată."
          },
          {
            "at": "2026-07-18T19:35:10.304Z",
            "text": "✅ Răzvan Voicu (bar_logistica) asignat automat: 146 m pe jos · 0 sarcini active"
          }
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-011",
        "zone_name": "Food Corner"
      },
      {
        "id": "tsk-010",
        "source": "staff",
        "reporter_id": "stf-037",
        "type": "securitate",
        "priority": "normal",
        "severity": 2,
        "description": "Un bărbat agresiv la barul Berăriei refuză să plece și se ia de barmani.",
        "x": 1838,
        "y": 737,
        "zone_id": "berarie-parc",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-017",
            "assigned_at": "2026-07-18T19:34:40.304Z",
            "distance_m": 128,
            "score": 128,
            "reason": "128 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Florin Gheorghe",
            "department": "securitate"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:34:40.003Z",
        "events": [
          {
            "at": "2026-07-18T19:34:40.003Z",
            "text": "Sarcină creată (securitate, normal, sev. 2) în Berăria & Parc de distracții: Un bărbat agresiv la barul Berăriei refuză să plece și se ia de barmani."
          },
          {
            "at": "2026-07-18T19:34:40.304Z",
            "text": "✅ Florin Gheorghe (securitate) asignat automat: 128 m pe jos · 0 sarcini active"
          }
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-010",
        "zone_name": "Berăria & Parc de distracții"
      },
      {
        "id": "tsk-009",
        "source": "staff",
        "reporter_id": "stf-007",
        "type": "medical",
        "priority": "urgent",
        "severity": 3,
        "description": "Bărbat căzut pe scările din tribuna Arenei, lovitură la cap, e conștient dar confuz.",
        "x": 2650,
        "y": 1560,
        "zone_id": "arena",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-020",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 30,
            "score": -80,
            "reason": "30 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
            "role": "worker",
            "name": "Alina Toma",
            "department": "medical"
          },
          {
            "staff_id": "stf-019",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 65,
            "score": -45,
            "reason": "65 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
            "role": "worker",
            "name": "Ana Cojocaru",
            "department": "medical"
          },
          {
            "staff_id": "stf-024",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 168,
            "score": 118,
            "reason": "168 m pe jos · 0 sarcini active · skill prim_ajutor",
            "role": "worker",
            "name": "Vlad Lungu",
            "department": "medical"
          },
          {
            "staff_id": "stf-006",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 44,
            "score": -16,
            "reason": "extra securitate · 44 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Roxana Cojocaru",
            "department": "securitate"
          },
          {
            "staff_id": "stf-002",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": null,
            "score": null,
            "reason": "sarcină urgentă în zona lui",
            "role": "coordinator",
            "name": "Bianca Radu",
            "department": "coordonare"
          },
          {
            "staff_id": "stf-001",
            "assigned_at": "2026-07-18T19:39:25.198Z",
            "distance_m": null,
            "score": null,
            "reason": "escaladare",
            "role": "coordinator",
            "name": "Andreea Ciobanu",
            "department": "coordonare"
          }
        ],
        "required_count": 3,
        "required_skills": ["prim_ajutor"],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": true,
        "escalation_level": 1,
        "created_at": "2026-07-18T19:34:10.002Z",
        "events": [
          {
            "at": "2026-07-18T19:34:10.002Z",
            "text": "Sarcină creată (medical, urgent, sev. 3) în NIBIRU Arena: Bărbat căzut pe scările din tribuna Arenei, lovitură la cap, e conștient dar confuz."
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Alina Toma (medical) asignat automat: 30 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Ana Cojocaru (medical) asignat automat: 65 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Vlad Lungu (medical) asignat automat: 168 m pe jos · 0 sarcini active · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Roxana Cojocaru (securitate) asignat automat: extra securitate · 44 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "🎧 Coordonator Bianca Radu adăugat și notificat: sarcină urgentă în zona lui"
          },
          {"at": "2026-07-18T19:39:25.198Z", "text": "🎧 Coordonator Andreea Ciobanu adăugat și notificat: escaladare"},
          {
            "at": "2026-07-18T19:39:25.198Z",
            "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea."
          }
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-009",
        "escalated_at": "2026-07-18T19:39:25.198Z",
        "zone_name": "NIBIRU Arena"
      },
      {
        "id": "tsk-008",
        "source": "staff",
        "reporter_id": "stf-002",
        "type": "tehnic",
        "priority": "normal",
        "severity": 2,
        "description": "Laserul principal de la Space Theatre nu pornește, show-ul începe la 23:00.",
        "x": 2870,
        "y": 1076,
        "zone_id": "piateta",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-049",
            "assigned_at": "2026-07-18T19:32:40.303Z",
            "distance_m": 128,
            "score": 18,
            "reason": "128 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
            "role": "worker",
            "name": "Tudor Popescu",
            "department": "tehnic"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:32:40.002Z",
        "events": [
          {
            "at": "2026-07-18T19:32:40.002Z",
            "text": "Sarcină creată (tehnic, normal, sev. 2) în Piațeta NIBIRU & Space Theatre: Laserul principal de la Space Theatre nu pornește, show-ul începe la 23:00."
          },
          {
            "at": "2026-07-18T19:32:40.303Z",
            "text": "✅ Tudor Popescu (tehnic) asignat automat: 128 m pe jos · 0 sarcini active · aceeași zonă · skill electrician"
          }
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-008",
        "zone_name": "Piațeta NIBIRU & Space Theatre"
      },
      {
        "id": "tsk-007",
        "source": "ai_alert",
        "reporter_id": "ai",
        "type": "aglomeratie",
        "priority": "normal",
        "severity": 2,
        "description": "Coadă foarte mare la Acces Rapid Est, oamenii se împing la turnicheți (alertă de la camere).",
        "x": 3370,
        "y": 1760,
        "zone_id": "hype-acces-est",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-010",
            "assigned_at": "2026-07-18T19:31:30.305Z",
            "distance_m": 46,
            "score": -14,
            "reason": "46 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Tudor Gheorghe",
            "department": "securitate"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:31:30.004Z",
        "events": [
          {
            "at": "2026-07-18T19:31:30.004Z",
            "text": "Sarcină creată (aglomeratie, normal, sev. 2) în Hype Play & Acces Est: Coadă foarte mare la Acces Rapid Est, oamenii se împing la turnicheți (alertă de la camere)."
          },
          {
            "at": "2026-07-18T19:31:30.305Z",
            "text": "✅ Tudor Gheorghe (securitate) asignat automat: 46 m pe jos · 0 sarcini active · aceeași zonă"
          }
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-007",
        "zone_name": "Hype Play & Acces Est"
      },
      {
        "id": "tsk-006",
        "source": "staff",
        "reporter_id": "stf-027",
        "type": "copil_pierdut",
        "priority": "urgent",
        "severity": 3,
        "description": "Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.",
        "x": 2770,
        "y": 860,
        "zone_id": "food-corner",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-015",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": 131,
            "score": 81,
            "reason": "131 m pe jos · 0 sarcini active · skill comunicare_copii",
            "role": "worker",
            "name": "Corina Munteanu",
            "department": "securitate"
          },
          {
            "staff_id": "stf-014",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": 153,
            "score": 93,
            "reason": "153 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Florin Stoica",
            "department": "securitate"
          },
          {
            "staff_id": "stf-008",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": 168,
            "score": 168,
            "reason": "168 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Gabriel Marin",
            "department": "securitate"
          },
          {
            "staff_id": "stf-003",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": null,
            "score": null,
            "reason": "sarcină urgentă în zona lui",
            "role": "coordinator",
            "name": "Alexandra Stan",
            "department": "coordonare"
          },
          {
            "staff_id": "stf-001",
            "assigned_at": "2026-07-18T19:36:14.223Z",
            "distance_m": null,
            "score": null,
            "reason": "escaladare",
            "role": "coordinator",
            "name": "Andreea Ciobanu",
            "department": "coordonare"
          }
        ],
        "required_count": 3,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": true,
        "escalation_level": 1,
        "created_at": "2026-07-18T19:31:00.003Z",
        "events": [
          {
            "at": "2026-07-18T19:31:00.003Z",
            "text": "Sarcină creată (copil_pierdut, urgent, sev. 3) în Food Corner: Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC."
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "📢 Notificate canalele: ch-zone-food-corner, ch-zone-central-stage, ch-zone-promenada-nord, ch-zone-sport, ch-zone-piateta, ch-zone-hype-acces-est, ch-zone-promenada-est, ch-zone-fashion-street, ch-dept-securitate"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "✅ Corina Munteanu (securitate) asignat automat: 131 m pe jos · 0 sarcini active · skill comunicare_copii"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "✅ Florin Stoica (securitate) asignat automat: 153 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "✅ Gabriel Marin (securitate) asignat automat: 168 m pe jos · 0 sarcini active"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "🎧 Coordonator Alexandra Stan adăugat și notificat: sarcină urgentă în zona lui"
          },
          {"at": "2026-07-18T19:36:14.223Z", "text": "🎧 Coordonator Andreea Ciobanu adăugat și notificat: escaladare"},
          {
            "at": "2026-07-18T19:36:14.223Z",
            "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea."
          }
        ],
        "simulated": true,
        "notified_channel_ids": [
          "ch-zone-food-corner", "ch-zone-central-stage", "ch-zone-promenada-nord", "ch-zone-sport", "ch-zone-piateta",
          "ch-zone-hype-acces-est", "ch-zone-promenada-est", "ch-zone-fashion-street", "ch-dept-securitate"
        ],
        "channel_id": "ch-inc-tsk-006",
        "escalated_at": "2026-07-18T19:36:14.223Z",
        "zone_name": "Food Corner"
      },
      {
        "id": "tsk-005",
        "source": "staff",
        "reporter_id": "stf-011",
        "type": "curatenie",
        "priority": "normal",
        "severity": 2,
        "description": "Pahare sparte și bere vărsată pe aleea dintre Berărie și Parcul de distracții, alunecă lumea.",
        "x": 1950,
        "y": 640,
        "zone_id": "berarie-parc",
        "status": "asignat",
        "assignees": [
          {
            "staff_id": "stf-034",
            "assigned_at": "2026-07-18T19:22:00.304Z",
            "distance_m": 256,
            "score": 256,
            "reason": "256 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Bogdan Preda",
            "department": "curatenie"
          },
          {
            "staff_id": "stf-005",
            "assigned_at": "2026-07-18T19:32:13.746Z",
            "distance_m": null,
            "score": null,
            "reason": "escaladare",
            "role": "coordinator",
            "name": "Simona Dobre",
            "department": "coordonare"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": true,
        "escalation_level": 1,
        "created_at": "2026-07-18T19:22:00.003Z",
        "events": [
          {
            "at": "2026-07-18T19:22:00.003Z",
            "text": "Sarcină creată (curatenie, normal, sev. 2) în Berăria & Parc de distracții: Pahare sparte și bere vărsată pe aleea dintre Berărie și Parcul de distracții, alunecă lumea."
          },
          {
            "at": "2026-07-18T19:22:00.304Z",
            "text": "✅ Bogdan Preda (curatenie) asignat automat: 256 m pe jos · 0 sarcini active"
          },
          {"at": "2026-07-18T19:32:13.746Z", "text": "🎧 Coordonator Simona Dobre adăugat și notificat: escaladare"},
          {
            "at": "2026-07-18T19:32:13.746Z",
            "text": "⚠️ ESCALADAT: nerezolvat după 10 min. Simona Dobre preia urmărirea."
          }
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-005",
        "escalated_at": "2026-07-18T19:32:13.746Z",
        "zone_name": "Berăria & Parc de distracții"
      },
      {
        "id": "tsk-004",
        "source": "staff",
        "reporter_id": "stf-034",
        "type": "securitate",
        "priority": "normal",
        "severity": 2,
        "description": "Doi tineri se împing la coada de la Shaormeria Băneasa, gata să se ia la bătaie.",
        "x": 2592,
        "y": 747,
        "zone_id": "food-corner",
        "status": "rezolvat",
        "assignees": [
          {
            "staff_id": "stf-015",
            "assigned_at": "2026-07-18T19:05:30.304Z",
            "distance_m": 79,
            "score": 79,
            "reason": "79 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Corina Munteanu",
            "department": "securitate"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:05:30.003Z",
        "events": [
          {
            "at": "2026-07-18T19:05:30.003Z",
            "text": "Sarcină creată (securitate, normal, sev. 2) în Food Corner: Doi tineri se împing la coada de la Shaormeria Băneasa, gata să se ia la bătaie."
          },
          {
            "at": "2026-07-18T19:05:30.304Z",
            "text": "✅ Corina Munteanu (securitate) asignat automat: 79 m pe jos · 0 sarcini active"
          },
          {"at": "2026-07-18T19:13:00.004Z", "text": "🏁 Rezolvat de Corina Munteanu. Canal arhivat."}
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-004",
        "resolved_at": "2026-07-18T19:13:00.004Z",
        "resolved_by": "stf-015",
        "zone_name": "Food Corner"
      },
      {
        "id": "tsk-003",
        "source": "staff",
        "reporter_id": "stf-005",
        "type": "bar_logistica",
        "priority": "normal",
        "severity": 2,
        "description": "Barul Berăria (est) a rămas fără pahare reutilizabile, coada crește.",
        "x": 1838,
        "y": 737,
        "zone_id": "berarie-parc",
        "status": "rezolvat",
        "assignees": [
          {
            "staff_id": "stf-037",
            "assigned_at": "2026-07-18T19:02:10.304Z",
            "distance_m": 50,
            "score": -10,
            "reason": "50 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Teodora Stan",
            "department": "bar_logistica"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T19:02:10.003Z",
        "events": [
          {
            "at": "2026-07-18T19:02:10.003Z",
            "text": "Sarcină creată (bar_logistica, normal, sev. 2) în Berăria & Parc de distracții: Barul Berăria (est) a rămas fără pahare reutilizabile, coada crește."
          },
          {
            "at": "2026-07-18T19:02:10.304Z",
            "text": "✅ Teodora Stan (bar_logistica) asignat automat: 50 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {"at": "2026-07-18T19:09:50.004Z", "text": "🏁 Rezolvat de Teodora Stan. Canal arhivat."}
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-003",
        "resolved_at": "2026-07-18T19:09:50.004Z",
        "resolved_by": "stf-037",
        "zone_name": "Berăria & Parc de distracții"
      },
      {
        "id": "tsk-002",
        "source": "staff",
        "reporter_id": "stf-002",
        "type": "toaleta",
        "priority": "normal",
        "severity": 2,
        "description": "O cabină de la toaletele Arenei e înfundată, curge apă pe jos.",
        "x": 2786,
        "y": 1489,
        "zone_id": "arena",
        "status": "rezolvat",
        "assignees": [
          {
            "staff_id": "stf-029",
            "assigned_at": "2026-07-18T18:41:20.305Z",
            "distance_m": 191,
            "score": 131,
            "reason": "191 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Paul Constantin",
            "department": "curatenie"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T18:41:20.004Z",
        "events": [
          {
            "at": "2026-07-18T18:41:20.004Z",
            "text": "Sarcină creată (toaleta, normal, sev. 2) în NIBIRU Arena: O cabină de la toaletele Arenei e înfundată, curge apă pe jos."
          },
          {
            "at": "2026-07-18T18:41:20.305Z",
            "text": "✅ Paul Constantin (curatenie) asignat automat: 191 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {"at": "2026-07-18T18:50:40.004Z", "text": "🏁 Rezolvat de Paul Constantin. Canal arhivat."}
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-002",
        "resolved_at": "2026-07-18T18:50:40.004Z",
        "resolved_by": "stf-029",
        "zone_name": "NIBIRU Arena"
      },
      {
        "id": "tsk-001",
        "source": "staff",
        "reporter_id": "stf-021",
        "type": "tehnic",
        "priority": "normal",
        "severity": 2,
        "description": "Nu merge lumina în cortul medical de lângă Central Stage, lucrăm cu lanterna.",
        "x": 3100,
        "y": 600,
        "zone_id": "central-stage",
        "status": "rezolvat",
        "assignees": [
          {
            "staff_id": "stf-048",
            "assigned_at": "2026-07-18T18:36:00.304Z",
            "distance_m": 117,
            "score": 7,
            "reason": "117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
            "role": "worker",
            "name": "Tudor Tudose",
            "department": "tehnic"
          }
        ],
        "required_count": 1,
        "required_skills": [],
        "concurrency": {
          "conflicted": false,
          "moves": 0,
          "lost_to": []
        },
        "escalated": false,
        "escalation_level": 0,
        "created_at": "2026-07-18T18:36:00.003Z",
        "events": [
          {
            "at": "2026-07-18T18:36:00.003Z",
            "text": "Sarcină creată (tehnic, normal, sev. 2) în Central Stage: Nu merge lumina în cortul medical de lângă Central Stage, lucrăm cu lanterna."
          },
          {
            "at": "2026-07-18T18:36:00.304Z",
            "text": "✅ Tudor Tudose (tehnic) asignat automat: 117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician"
          },
          {"at": "2026-07-18T18:44:20.005Z", "text": "🏁 Rezolvat de Tudor Tudose. Canal arhivat."}
        ],
        "simulated": true,
        "channel_id": "ch-inc-tsk-001",
        "resolved_at": "2026-07-18T18:44:20.005Z",
        "resolved_by": "stf-048",
        "zone_name": "Central Stage"
      }
    ],
    "queue": [],
    "channels": [
      {
        "id": "ch-broadcast",
        "kind": "broadcast",
        "name": "📣 Anunțuri (coordonatori)",
        "member_ids": [
          "stf-001", "stf-002", "stf-003", "stf-004", "stf-005", "stf-006", "stf-007", "stf-008", "stf-009", "stf-010",
          "stf-011", "stf-012", "stf-013", "stf-014", "stf-015", "stf-016", "stf-017", "stf-018", "stf-019", "stf-020",
          "stf-021", "stf-022", "stf-023", "stf-024", "stf-025", "stf-026", "stf-027", "stf-028", "stf-029", "stf-030",
          "stf-031", "stf-032", "stf-033", "stf-034", "stf-035", "stf-036", "stf-037", "stf-038", "stf-039", "stf-040",
          "stf-041", "stf-042", "stf-043", "stf-044", "stf-045", "stf-046", "stf-047", "stf-048", "stf-049", "stf-050",
          "stf-051"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 3
      },
      {
        "id": "ch-zone-arena",
        "kind": "zone",
        "name": "📍 NIBIRU Arena",
        "zone_id": "arena",
        "member_ids": ["stf-002", "stf-006", "stf-007", "stf-019", "stf-020", "stf-029", "stf-038", "stf-045", "stf-046", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 2
      },
      {
        "id": "ch-zone-central-stage",
        "kind": "zone",
        "name": "📍 Central Stage",
        "zone_id": "central-stage",
        "member_ids": ["stf-008", "stf-009", "stf-021", "stf-030", "stf-042", "stf-047", "stf-048", "stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 9
      },
      {
        "id": "ch-zone-food-corner",
        "kind": "zone",
        "name": "📍 Food Corner",
        "zone_id": "food-corner",
        "member_ids": ["stf-003", "stf-014", "stf-026", "stf-027", "stf-039", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 4
      },
      {
        "id": "ch-zone-fashion-street",
        "kind": "zone",
        "name": "📍 Fashion Street",
        "zone_id": "fashion-street",
        "member_ids": ["stf-028", "stf-004", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 1
      },
      {
        "id": "ch-zone-promenada-nord",
        "kind": "zone",
        "name": "📍 Promenada Nord",
        "zone_id": "promenada-nord",
        "member_ids": ["stf-004", "stf-015", "stf-034", "stf-040", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 2
      },
      {
        "id": "ch-zone-sport",
        "kind": "zone",
        "name": "📍 Terenuri sport & parteneri",
        "zone_id": "sport",
        "member_ids": ["stf-017", "stf-004", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 1
      },
      {
        "id": "ch-zone-berarie-parc",
        "kind": "zone",
        "name": "📍 Berăria & Parc de distracții",
        "zone_id": "berarie-parc",
        "member_ids": ["stf-011", "stf-032", "stf-036", "stf-037", "stf-005", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 2
      },
      {
        "id": "ch-zone-parcul-planetelor",
        "kind": "zone",
        "name": "📍 Parcul Planetelor & Experiențe",
        "zone_id": "parcul-planetelor",
        "member_ids": ["stf-005", "stf-016", "stf-022", "stf-023", "stf-033", "stf-051", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 1
      },
      {
        "id": "ch-zone-piateta",
        "kind": "zone",
        "name": "📍 Piațeta NIBIRU & Space Theatre",
        "zone_id": "piateta",
        "member_ids": ["stf-001", "stf-013", "stf-024", "stf-031", "stf-041", "stf-049", "stf-002"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 2
      },
      {
        "id": "ch-zone-hype-acces-est",
        "kind": "zone",
        "name": "📍 Hype Play & Acces Est",
        "zone_id": "hype-acces-est",
        "member_ids": ["stf-010", "stf-002", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 2
      },
      {
        "id": "ch-zone-promenada-est",
        "kind": "zone",
        "name": "📍 Promenada Est (Str. Emil Costinescu)",
        "zone_id": "promenada-est",
        "member_ids": ["stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 1
      },
      {
        "id": "ch-zone-parcare-autobuz",
        "kind": "zone",
        "name": "📍 Parcare & Stația de autobuz",
        "zone_id": "parcare-autobuz",
        "member_ids": ["stf-012", "stf-005", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 1
      },
      {
        "id": "ch-dept-securitate",
        "kind": "department",
        "name": "🛡️ Securitate",
        "department": "securitate",
        "member_ids": [
          "stf-006", "stf-007", "stf-008", "stf-009", "stf-010", "stf-011", "stf-012", "stf-013", "stf-014", "stf-015",
          "stf-016", "stf-017", "stf-018"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 5
      },
      {
        "id": "ch-dept-medical",
        "kind": "department",
        "name": "🩺 Medical",
        "department": "medical",
        "member_ids": ["stf-019", "stf-020", "stf-021", "stf-022", "stf-023", "stf-024", "stf-025"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 6
      },
      {
        "id": "ch-dept-curatenie",
        "kind": "department",
        "name": "🧹 Curățenie",
        "department": "curatenie",
        "member_ids": ["stf-026", "stf-027", "stf-028", "stf-029", "stf-030", "stf-031", "stf-032", "stf-033", "stf-034", "stf-035"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 0
      },
      {
        "id": "ch-dept-bar_logistica",
        "kind": "department",
        "name": "🍹 Bar/Logistică",
        "department": "bar_logistica",
        "member_ids": ["stf-036", "stf-037", "stf-038", "stf-039", "stf-040", "stf-041", "stf-042", "stf-043", "stf-044"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 0
      },
      {
        "id": "ch-dept-tehnic",
        "kind": "department",
        "name": "🔧 Tehnic",
        "department": "tehnic",
        "member_ids": ["stf-045", "stf-046", "stf-047", "stf-048", "stf-049", "stf-050", "stf-051"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 0
      },
      {
        "id": "dm-coordonatori",
        "kind": "dm",
        "name": "🎧 Coordonatori",
        "member_ids": ["stf-001", "stf-002", "stf-003", "stf-004", "stf-005"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "message_count": 9
      },
      {
        "id": "dm-stf-003-stf-021",
        "kind": "dm",
        "name": "Alexandra Stan ↔ Lucian Popa",
        "member_ids": ["stf-003", "stf-021"],
        "archived": false,
        "created_at": "2026-07-18T18:31:00.004Z",
        "message_count": 4
      },
      {
        "id": "ch-inc-tsk-001",
        "kind": "incident",
        "name": "🚨 tsk-001 · tehnic · Central Stage",
        "zone_id": "central-stage",
        "task_id": "tsk-001",
        "member_ids": ["stf-021", "stf-048", "stf-003"],
        "archived": true,
        "created_at": "2026-07-18T18:36:00.304Z",
        "archived_at": "2026-07-18T18:44:20.005Z",
        "message_count": 7
      },
      {
        "id": "ch-inc-tsk-002",
        "kind": "incident",
        "name": "🚨 tsk-002 · toaleta · NIBIRU Arena",
        "zone_id": "arena",
        "task_id": "tsk-002",
        "member_ids": ["stf-002", "stf-029"],
        "archived": true,
        "created_at": "2026-07-18T18:41:20.305Z",
        "archived_at": "2026-07-18T18:50:40.004Z",
        "message_count": 6
      },
      {
        "id": "dm-stf-021-stf-024",
        "kind": "dm",
        "name": "Vlad Lungu ↔ Lucian Popa",
        "member_ids": ["stf-021", "stf-024"],
        "archived": false,
        "created_at": "2026-07-18T18:47:00.003Z",
        "message_count": 3
      },
      {
        "id": "ch-inc-tsk-003",
        "kind": "incident",
        "name": "🚨 tsk-003 · bar_logistica · Berăria & Parc de distracții",
        "zone_id": "berarie-parc",
        "task_id": "tsk-003",
        "member_ids": ["stf-005", "stf-037"],
        "archived": true,
        "created_at": "2026-07-18T19:02:10.304Z",
        "archived_at": "2026-07-18T19:09:50.004Z",
        "message_count": 5
      },
      {
        "id": "ch-inc-tsk-004",
        "kind": "incident",
        "name": "🚨 tsk-004 · securitate · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-004",
        "member_ids": ["stf-034", "stf-015", "stf-003"],
        "archived": true,
        "created_at": "2026-07-18T19:05:30.304Z",
        "archived_at": "2026-07-18T19:13:00.004Z",
        "message_count": 6
      },
      {
        "id": "ch-inc-tsk-005",
        "kind": "incident",
        "name": "🚨 tsk-005 · curatenie · Berăria & Parc de distracții",
        "zone_id": "berarie-parc",
        "task_id": "tsk-005",
        "member_ids": ["stf-011", "stf-034", "stf-005"],
        "archived": false,
        "created_at": "2026-07-18T19:22:00.304Z",
        "message_count": 8
      },
      {
        "id": "ch-inc-tsk-006",
        "kind": "incident",
        "name": "🚨 tsk-006 · copil_pierdut · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-006",
        "member_ids": ["stf-027", "stf-015", "stf-003", "stf-014", "stf-008", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T19:31:00.304Z",
        "message_count": 14
      },
      {
        "id": "ch-inc-tsk-007",
        "kind": "incident",
        "name": "🚨 tsk-007 · aglomeratie · Hype Play & Acces Est",
        "zone_id": "hype-acces-est",
        "task_id": "tsk-007",
        "member_ids": ["stf-010", "stf-002"],
        "archived": false,
        "created_at": "2026-07-18T19:31:30.305Z",
        "message_count": 4
      },
      {
        "id": "ch-inc-tsk-008",
        "kind": "incident",
        "name": "🚨 tsk-008 · tehnic · Piațeta NIBIRU & Space Theatre",
        "zone_id": "piateta",
        "task_id": "tsk-008",
        "member_ids": ["stf-002", "stf-049"],
        "archived": false,
        "created_at": "2026-07-18T19:32:40.303Z",
        "message_count": 4
      },
      {
        "id": "ch-inc-tsk-009",
        "kind": "incident",
        "name": "🚨 tsk-009 · medical · NIBIRU Arena",
        "zone_id": "arena",
        "task_id": "tsk-009",
        "member_ids": ["stf-007", "stf-020", "stf-002", "stf-019", "stf-024", "stf-006", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T19:34:10.303Z",
        "message_count": 12
      },
      {
        "id": "ch-inc-tsk-010",
        "kind": "incident",
        "name": "🚨 tsk-010 · securitate · Berăria & Parc de distracții",
        "zone_id": "berarie-parc",
        "task_id": "tsk-010",
        "member_ids": ["stf-037", "stf-017", "stf-005"],
        "archived": false,
        "created_at": "2026-07-18T19:34:40.304Z",
        "message_count": 3
      },
      {
        "id": "ch-inc-tsk-011",
        "kind": "incident",
        "name": "🚨 tsk-011 · bar_logistica · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-011",
        "member_ids": ["stf-039", "stf-042", "stf-003"],
        "archived": false,
        "created_at": "2026-07-18T19:35:10.304Z",
        "message_count": 3
      },
      {
        "id": "ch-inc-tsk-012",
        "kind": "incident",
        "name": "🚨 tsk-012 · medical · Central Stage",
        "zone_id": "central-stage",
        "task_id": "tsk-012",
        "member_ids": ["stf-009", "stf-021", "stf-003", "stf-022"],
        "archived": false,
        "created_at": "2026-07-18T19:36:20.304Z",
        "message_count": 14
      }
    ]
  },
  "channels": {
    "stf-021": [
      {
        "id": "ch-inc-tsk-012",
        "kind": "incident",
        "name": "🚨 tsk-012 · medical · Central Stage",
        "zone_id": "central-stage",
        "task_id": "tsk-012",
        "member_ids": ["stf-009", "stf-021", "stf-003", "stf-022"],
        "archived": false,
        "created_at": "2026-07-18T19:36:20.304Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00141",
          "channel_id": "ch-inc-tsk-012",
          "author_id": "stf-009",
          "text": "Recepționat. Deschide ochii și răspunde la întrebări.",
          "created_at": "2026-07-18T19:39:00.004Z",
          "kind": "text",
          "read_by": {"stf-009": "2026-07-18T19:39:00.004Z"}
        }
      },
      {
        "id": "ch-zone-central-stage",
        "kind": "zone",
        "name": "📍 Central Stage",
        "zone_id": "central-stage",
        "member_ids": ["stf-008", "stf-009", "stf-021", "stf-030", "stf-042", "stf-047", "stf-048", "stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00115",
          "channel_id": "ch-zone-central-stage",
          "author_id": "stf-042",
          "text": "Apa e la barieră, două baxuri.",
          "created_at": "2026-07-18T19:35:40.005Z",
          "kind": "text",
          "read_by": {"stf-042": "2026-07-18T19:35:40.005Z"}
        }
      },
      {
        "id": "dm-stf-021-stf-024",
        "kind": "dm",
        "name": "Vlad Lungu ↔ Lucian Popa",
        "member_ids": ["stf-021", "stf-024"],
        "archived": false,
        "created_at": "2026-07-18T18:47:00.003Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00114",
          "channel_id": "dm-stf-021-stf-024",
          "author_id": "stf-024",
          "text": "Am intrat pe un caz la Arena. S-ar putea să întârzii la schimbul de la 00:30, te anunț.",
          "created_at": "2026-07-18T19:35:30.005Z",
          "kind": "text",
          "read_by": {"stf-024": "2026-07-18T19:35:30.005Z"}
        }
      },
      {
        "id": "ch-dept-medical",
        "kind": "department",
        "name": "🩺 Medical",
        "department": "medical",
        "member_ids": ["stf-019", "stf-020", "stf-021", "stf-022", "stf-023", "stf-024", "stf-025"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00109",
          "channel_id": "ch-dept-medical",
          "author_id": "stf-019",
          "text": "Suntem trei pe cazul de la Arena, lovitură la cap. Cine mai e liber acoperă restul.",
          "created_at": "2026-07-18T19:35:00.004Z",
          "kind": "text",
          "read_by": {"stf-019": "2026-07-18T19:35:00.004Z"}
        }
      },
      {
        "id": "ch-broadcast",
        "kind": "broadcast",
        "name": "📣 Anunțuri (coordonatori)",
        "member_ids": [
          "stf-001", "stf-002", "stf-003", "stf-004", "stf-005", "stf-006", "stf-007", "stf-008", "stf-009", "stf-010",
          "stf-011", "stf-012", "stf-013", "stf-014", "stf-015", "stf-016", "stf-017", "stf-018", "stf-019", "stf-020",
          "stf-021", "stf-022", "stf-023", "stf-024", "stf-025", "stf-026", "stf-027", "stf-028", "stf-029", "stf-030",
          "stf-031", "stf-032", "stf-033", "stf-034", "stf-035", "stf-036", "stf-037", "stf-038", "stf-039", "stf-040",
          "stf-041", "stf-042", "stf-043", "stf-044", "stf-045", "stf-046", "stf-047", "stf-048", "stf-049", "stf-050",
          "stf-051"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00092",
          "channel_id": "ch-broadcast",
          "author_id": "stf-001",
          "text": "Acces Rapid Est se închide pentru intrări de la 22:45, coada e prea mare. Trimiteți publicul spre Acces Rapid Vest. Ieșirile rămân deschise.",
          "created_at": "2026-07-18T19:33:00.003Z",
          "kind": "text",
          "read_by": {
            "stf-001": "2026-07-18T19:33:00.003Z",
            "stf-003": "2026-07-18T19:33:40.002Z",
            "stf-002": "2026-07-18T19:33:50.004Z",
            "stf-010": "2026-07-18T19:34:05.003Z",
            "stf-011": "2026-07-18T19:34:15.003Z",
            "stf-005": "2026-07-18T19:34:45.003Z",
            "stf-004": "2026-07-18T19:35:05.003Z",
            "stf-012": "2026-07-18T19:35:25.002Z"
          }
        }
      },
      {
        "id": "dm-stf-003-stf-021",
        "kind": "dm",
        "name": "Alexandra Stan ↔ Lucian Popa",
        "member_ids": ["stf-003", "stf-021"],
        "archived": false,
        "created_at": "2026-07-18T18:31:00.004Z",
        "unread": 0,
        "last_message": {
          "id": "msg-00058",
          "channel_id": "dm-stf-003-stf-021",
          "author_id": "stf-021",
          "text": "Am văzut. Le iau acum de la bar.",
          "created_at": "2026-07-18T19:25:00.004Z",
          "kind": "text",
          "read_by": {"stf-021": "2026-07-18T19:25:00.004Z", "stf-003": "2026-07-18T19:26:30.002Z"}
        }
      },
      {
        "id": "ch-inc-tsk-001",
        "kind": "incident",
        "name": "🚨 tsk-001 · tehnic · Central Stage",
        "zone_id": "central-stage",
        "task_id": "tsk-001",
        "member_ids": ["stf-021", "stf-048", "stf-003"],
        "archived": true,
        "created_at": "2026-07-18T18:36:00.304Z",
        "archived_at": "2026-07-18T18:44:20.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00028",
          "channel_id": "ch-inc-tsk-001",
          "author_id": "system",
          "text": "🏁 Rezolvat de Tudor Tudose. Canal arhivat.",
          "created_at": "2026-07-18T18:44:20.005Z",
          "kind": "system",
          "read_by": {}
        }
      }
    ],
    "stf-008": [
      {
        "id": "ch-inc-tsk-006",
        "kind": "incident",
        "name": "🚨 tsk-006 · copil_pierdut · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-006",
        "member_ids": ["stf-027", "stf-015", "stf-003", "stf-014", "stf-008", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T19:31:00.304Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00140",
          "channel_id": "ch-inc-tsk-006",
          "author_id": "stf-001",
          "text": "Am anunțat Help Desk-ul și MAI. Dacă nu o găsim în 5 minute, anunțăm de pe scenă.",
          "created_at": "2026-07-18T19:38:50.004Z",
          "kind": "text",
          "read_by": {"stf-001": "2026-07-18T19:38:50.004Z"}
        }
      },
      {
        "id": "ch-zone-central-stage",
        "kind": "zone",
        "name": "📍 Central Stage",
        "zone_id": "central-stage",
        "member_ids": ["stf-008", "stf-009", "stf-021", "stf-030", "stf-042", "stf-047", "stf-048", "stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 3,
        "last_message": {
          "id": "msg-00115",
          "channel_id": "ch-zone-central-stage",
          "author_id": "stf-042",
          "text": "Apa e la barieră, două baxuri.",
          "created_at": "2026-07-18T19:35:40.005Z",
          "kind": "text",
          "read_by": {"stf-042": "2026-07-18T19:35:40.005Z"}
        }
      },
      {
        "id": "ch-dept-securitate",
        "kind": "department",
        "name": "🛡️ Securitate",
        "department": "securitate",
        "member_ids": [
          "stf-006", "stf-007", "stf-008", "stf-009", "stf-010", "stf-011", "stf-012", "stf-013", "stf-014", "stf-015",
          "stf-016", "stf-017", "stf-018"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 3,
        "last_message": {
          "id": "msg-00112",
          "channel_id": "ch-dept-securitate",
          "author_id": "stf-012",
          "text": "Plec spre Acces Vest, la parcare e liniște.",
          "created_at": "2026-07-18T19:35:15.005Z",
          "kind": "text",
          "read_by": {"stf-012": "2026-07-18T19:35:15.005Z"}
        }
      },
      {
        "id": "ch-broadcast",
        "kind": "broadcast",
        "name": "📣 Anunțuri (coordonatori)",
        "member_ids": [
          "stf-001", "stf-002", "stf-003", "stf-004", "stf-005", "stf-006", "stf-007", "stf-008", "stf-009", "stf-010",
          "stf-011", "stf-012", "stf-013", "stf-014", "stf-015", "stf-016", "stf-017", "stf-018", "stf-019", "stf-020",
          "stf-021", "stf-022", "stf-023", "stf-024", "stf-025", "stf-026", "stf-027", "stf-028", "stf-029", "stf-030",
          "stf-031", "stf-032", "stf-033", "stf-034", "stf-035", "stf-036", "stf-037", "stf-038", "stf-039", "stf-040",
          "stf-041", "stf-042", "stf-043", "stf-044", "stf-045", "stf-046", "stf-047", "stf-048", "stf-049", "stf-050",
          "stf-051"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00092",
          "channel_id": "ch-broadcast",
          "author_id": "stf-001",
          "text": "Acces Rapid Est se închide pentru intrări de la 22:45, coada e prea mare. Trimiteți publicul spre Acces Rapid Vest. Ieșirile rămân deschise.",
          "created_at": "2026-07-18T19:33:00.003Z",
          "kind": "text",
          "read_by": {
            "stf-001": "2026-07-18T19:33:00.003Z",
            "stf-003": "2026-07-18T19:33:40.002Z",
            "stf-002": "2026-07-18T19:33:50.004Z",
            "stf-010": "2026-07-18T19:34:05.003Z",
            "stf-011": "2026-07-18T19:34:15.003Z",
            "stf-005": "2026-07-18T19:34:45.003Z",
            "stf-004": "2026-07-18T19:35:05.003Z",
            "stf-012": "2026-07-18T19:35:25.002Z"
          }
        }
      }
    ],
    "stf-003": [
      {
        "id": "dm-coordonatori",
        "kind": "dm",
        "name": "🎧 Coordonatori",
        "member_ids": ["stf-001", "stf-002", "stf-003", "stf-004", "stf-005"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 5,
        "last_message": {
          "id": "msg-00144",
          "channel_id": "dm-coordonatori",
          "author_id": "system",
          "text": "⚠️ Escaladări: tsk-009 (medical, NIBIRU Arena)",
          "created_at": "2026-07-18T19:39:25.198Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-inc-tsk-012",
        "kind": "incident",
        "name": "🚨 tsk-012 · medical · Central Stage",
        "zone_id": "central-stage",
        "task_id": "tsk-012",
        "member_ids": ["stf-009", "stf-021", "stf-003", "stf-022"],
        "archived": false,
        "created_at": "2026-07-18T19:36:20.304Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00141",
          "channel_id": "ch-inc-tsk-012",
          "author_id": "stf-009",
          "text": "Recepționat. Deschide ochii și răspunde la întrebări.",
          "created_at": "2026-07-18T19:39:00.004Z",
          "kind": "text",
          "read_by": {"stf-009": "2026-07-18T19:39:00.004Z"}
        }
      },
      {
        "id": "ch-inc-tsk-006",
        "kind": "incident",
        "name": "🚨 tsk-006 · copil_pierdut · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-006",
        "member_ids": ["stf-027", "stf-015", "stf-003", "stf-014", "stf-008", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T19:31:00.304Z",
        "unread": 6,
        "last_message": {
          "id": "msg-00140",
          "channel_id": "ch-inc-tsk-006",
          "author_id": "stf-001",
          "text": "Am anunțat Help Desk-ul și MAI. Dacă nu o găsim în 5 minute, anunțăm de pe scenă.",
          "created_at": "2026-07-18T19:38:50.004Z",
          "kind": "text",
          "read_by": {"stf-001": "2026-07-18T19:38:50.004Z"}
        }
      },
      {
        "id": "ch-inc-tsk-011",
        "kind": "incident",
        "name": "🚨 tsk-011 · bar_logistica · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-011",
        "member_ids": ["stf-039", "stf-042", "stf-003"],
        "archived": false,
        "created_at": "2026-07-18T19:35:10.304Z",
        "unread": 3,
        "last_message": {
          "id": "msg-00133",
          "channel_id": "ch-inc-tsk-011",
          "author_id": "stf-042",
          "text": "Pornesc spre locul incidentului.",
          "created_at": "2026-07-18T19:37:35.006Z",
          "kind": "text",
          "read_by": {"stf-042": "2026-07-18T19:37:35.006Z"}
        }
      },
      {
        "id": "ch-zone-central-stage",
        "kind": "zone",
        "name": "📍 Central Stage",
        "zone_id": "central-stage",
        "member_ids": ["stf-008", "stf-009", "stf-021", "stf-030", "stf-042", "stf-047", "stf-048", "stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00115",
          "channel_id": "ch-zone-central-stage",
          "author_id": "stf-042",
          "text": "Apa e la barieră, două baxuri.",
          "created_at": "2026-07-18T19:35:40.005Z",
          "kind": "text",
          "read_by": {"stf-042": "2026-07-18T19:35:40.005Z"}
        }
      },
      {
        "id": "ch-broadcast",
        "kind": "broadcast",
        "name": "📣 Anunțuri (coordonatori)",
        "member_ids": [
          "stf-001", "stf-002", "stf-003", "stf-004", "stf-005", "stf-006", "stf-007", "stf-008", "stf-009", "stf-010",
          "stf-011", "stf-012", "stf-013", "stf-014", "stf-015", "stf-016", "stf-017", "stf-018", "stf-019", "stf-020",
          "stf-021", "stf-022", "stf-023", "stf-024", "stf-025", "stf-026", "stf-027", "stf-028", "stf-029", "stf-030",
          "stf-031", "stf-032", "stf-033", "stf-034", "stf-035", "stf-036", "stf-037", "stf-038", "stf-039", "stf-040",
          "stf-041", "stf-042", "stf-043", "stf-044", "stf-045", "stf-046", "stf-047", "stf-048", "stf-049", "stf-050",
          "stf-051"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 0,
        "last_message": {
          "id": "msg-00092",
          "channel_id": "ch-broadcast",
          "author_id": "stf-001",
          "text": "Acces Rapid Est se închide pentru intrări de la 22:45, coada e prea mare. Trimiteți publicul spre Acces Rapid Vest. Ieșirile rămân deschise.",
          "created_at": "2026-07-18T19:33:00.003Z",
          "kind": "text",
          "read_by": {
            "stf-001": "2026-07-18T19:33:00.003Z",
            "stf-003": "2026-07-18T19:33:40.002Z",
            "stf-002": "2026-07-18T19:33:50.004Z",
            "stf-010": "2026-07-18T19:34:05.003Z",
            "stf-011": "2026-07-18T19:34:15.003Z",
            "stf-005": "2026-07-18T19:34:45.003Z",
            "stf-004": "2026-07-18T19:35:05.003Z",
            "stf-012": "2026-07-18T19:35:25.002Z"
          }
        }
      },
      {
        "id": "ch-zone-food-corner",
        "kind": "zone",
        "name": "📍 Food Corner",
        "zone_id": "food-corner",
        "member_ids": ["stf-003", "stf-014", "stf-026", "stf-027", "stf-039", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00082",
          "channel_id": "ch-zone-food-corner",
          "author_id": "stf-026",
          "text": "O caut și eu pe aleea dinspre Fashion Street.",
          "created_at": "2026-07-18T19:31:55.006Z",
          "kind": "text",
          "read_by": {"stf-026": "2026-07-18T19:31:55.006Z"}
        }
      },
      {
        "id": "ch-zone-promenada-est",
        "kind": "zone",
        "name": "📍 Promenada Est (Str. Emil Costinescu)",
        "zone_id": "promenada-est",
        "member_ids": ["stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00069",
          "channel_id": "ch-zone-promenada-est",
          "author_id": "system",
          "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
          "created_at": "2026-07-18T19:31:00.304Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "dm-stf-003-stf-021",
        "kind": "dm",
        "name": "Alexandra Stan ↔ Lucian Popa",
        "member_ids": ["stf-003", "stf-021"],
        "archived": false,
        "created_at": "2026-07-18T18:31:00.004Z",
        "unread": 0,
        "last_message": {
          "id": "msg-00058",
          "channel_id": "dm-stf-003-stf-021",
          "author_id": "stf-021",
          "text": "Am văzut. Le iau acum de la bar.",
          "created_at": "2026-07-18T19:25:00.004Z",
          "kind": "text",
          "read_by": {"stf-021": "2026-07-18T19:25:00.004Z", "stf-003": "2026-07-18T19:26:30.002Z"}
        }
      },
      {
        "id": "ch-inc-tsk-004",
        "kind": "incident",
        "name": "🚨 tsk-004 · securitate · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-004",
        "member_ids": ["stf-034", "stf-015", "stf-003"],
        "archived": true,
        "created_at": "2026-07-18T19:05:30.304Z",
        "archived_at": "2026-07-18T19:13:00.004Z",
        "unread": 6,
        "last_message": {
          "id": "msg-00047",
          "channel_id": "ch-inc-tsk-004",
          "author_id": "system",
          "text": "🏁 Rezolvat de Corina Munteanu. Canal arhivat.",
          "created_at": "2026-07-18T19:13:00.004Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-inc-tsk-001",
        "kind": "incident",
        "name": "🚨 tsk-001 · tehnic · Central Stage",
        "zone_id": "central-stage",
        "task_id": "tsk-001",
        "member_ids": ["stf-021", "stf-048", "stf-003"],
        "archived": true,
        "created_at": "2026-07-18T18:36:00.304Z",
        "archived_at": "2026-07-18T18:44:20.005Z",
        "unread": 7,
        "last_message": {
          "id": "msg-00028",
          "channel_id": "ch-inc-tsk-001",
          "author_id": "system",
          "text": "🏁 Rezolvat de Tudor Tudose. Canal arhivat.",
          "created_at": "2026-07-18T18:44:20.005Z",
          "kind": "system",
          "read_by": {}
        }
      }
    ],
    "stf-001": [
      {
        "id": "dm-coordonatori",
        "kind": "dm",
        "name": "🎧 Coordonatori",
        "member_ids": ["stf-001", "stf-002", "stf-003", "stf-004", "stf-005"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 4,
        "last_message": {
          "id": "msg-00144",
          "channel_id": "dm-coordonatori",
          "author_id": "system",
          "text": "⚠️ Escaladări: tsk-009 (medical, NIBIRU Arena)",
          "created_at": "2026-07-18T19:39:25.198Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-inc-tsk-009",
        "kind": "incident",
        "name": "🚨 tsk-009 · medical · NIBIRU Arena",
        "zone_id": "arena",
        "task_id": "tsk-009",
        "member_ids": ["stf-007", "stf-020", "stf-002", "stf-019", "stf-024", "stf-006", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T19:34:10.303Z",
        "unread": 12,
        "last_message": {
          "id": "msg-00143",
          "channel_id": "ch-inc-tsk-009",
          "author_id": "system",
          "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea.",
          "created_at": "2026-07-18T19:39:25.198Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-inc-tsk-006",
        "kind": "incident",
        "name": "🚨 tsk-006 · copil_pierdut · Food Corner",
        "zone_id": "food-corner",
        "task_id": "tsk-006",
        "member_ids": ["stf-027", "stf-015", "stf-003", "stf-014", "stf-008", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T19:31:00.304Z",
        "unread": 0,
        "last_message": {
          "id": "msg-00140",
          "channel_id": "ch-inc-tsk-006",
          "author_id": "stf-001",
          "text": "Am anunțat Help Desk-ul și MAI. Dacă nu o găsim în 5 minute, anunțăm de pe scenă.",
          "created_at": "2026-07-18T19:38:50.004Z",
          "kind": "text",
          "read_by": {"stf-001": "2026-07-18T19:38:50.004Z"}
        }
      },
      {
        "id": "ch-zone-arena",
        "kind": "zone",
        "name": "📍 NIBIRU Arena",
        "zone_id": "arena",
        "member_ids": ["stf-002", "stf-006", "stf-007", "stf-019", "stf-020", "stf-029", "stf-038", "stf-045", "stf-046", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00129",
          "channel_id": "ch-zone-arena",
          "author_id": "stf-002",
          "text": "Ambulanța intră pe la poarta tehnică. Faceți loc pe culoarul din spatele tribunei.",
          "created_at": "2026-07-18T19:37:05.005Z",
          "kind": "text",
          "read_by": {"stf-002": "2026-07-18T19:37:05.005Z"}
        }
      },
      {
        "id": "ch-zone-central-stage",
        "kind": "zone",
        "name": "📍 Central Stage",
        "zone_id": "central-stage",
        "member_ids": ["stf-008", "stf-009", "stf-021", "stf-030", "stf-042", "stf-047", "stf-048", "stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 9,
        "last_message": {
          "id": "msg-00115",
          "channel_id": "ch-zone-central-stage",
          "author_id": "stf-042",
          "text": "Apa e la barieră, două baxuri.",
          "created_at": "2026-07-18T19:35:40.005Z",
          "kind": "text",
          "read_by": {"stf-042": "2026-07-18T19:35:40.005Z"}
        }
      },
      {
        "id": "ch-zone-piateta",
        "kind": "zone",
        "name": "📍 Piațeta NIBIRU & Space Theatre",
        "zone_id": "piateta",
        "member_ids": ["stf-001", "stf-013", "stf-024", "stf-031", "stf-041", "stf-049", "stf-002"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00093",
          "channel_id": "ch-zone-piateta",
          "author_id": "stf-002",
          "text": "Laserul de la Space Theatre nu pornește, e raportat la tehnic.",
          "created_at": "2026-07-18T19:33:10.005Z",
          "kind": "text",
          "read_by": {"stf-002": "2026-07-18T19:33:10.005Z"}
        }
      },
      {
        "id": "ch-broadcast",
        "kind": "broadcast",
        "name": "📣 Anunțuri (coordonatori)",
        "member_ids": [
          "stf-001", "stf-002", "stf-003", "stf-004", "stf-005", "stf-006", "stf-007", "stf-008", "stf-009", "stf-010",
          "stf-011", "stf-012", "stf-013", "stf-014", "stf-015", "stf-016", "stf-017", "stf-018", "stf-019", "stf-020",
          "stf-021", "stf-022", "stf-023", "stf-024", "stf-025", "stf-026", "stf-027", "stf-028", "stf-029", "stf-030",
          "stf-031", "stf-032", "stf-033", "stf-034", "stf-035", "stf-036", "stf-037", "stf-038", "stf-039", "stf-040",
          "stf-041", "stf-042", "stf-043", "stf-044", "stf-045", "stf-046", "stf-047", "stf-048", "stf-049", "stf-050",
          "stf-051"
        ],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 0,
        "last_message": {
          "id": "msg-00092",
          "channel_id": "ch-broadcast",
          "author_id": "stf-001",
          "text": "Acces Rapid Est se închide pentru intrări de la 22:45, coada e prea mare. Trimiteți publicul spre Acces Rapid Vest. Ieșirile rămân deschise.",
          "created_at": "2026-07-18T19:33:00.003Z",
          "kind": "text",
          "read_by": {
            "stf-001": "2026-07-18T19:33:00.003Z",
            "stf-003": "2026-07-18T19:33:40.002Z",
            "stf-002": "2026-07-18T19:33:50.004Z",
            "stf-010": "2026-07-18T19:34:05.003Z",
            "stf-011": "2026-07-18T19:34:15.003Z",
            "stf-005": "2026-07-18T19:34:45.003Z",
            "stf-004": "2026-07-18T19:35:05.003Z",
            "stf-012": "2026-07-18T19:35:25.002Z"
          }
        }
      },
      {
        "id": "ch-zone-food-corner",
        "kind": "zone",
        "name": "📍 Food Corner",
        "zone_id": "food-corner",
        "member_ids": ["stf-003", "stf-014", "stf-026", "stf-027", "stf-039", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 4,
        "last_message": {
          "id": "msg-00082",
          "channel_id": "ch-zone-food-corner",
          "author_id": "stf-026",
          "text": "O caut și eu pe aleea dinspre Fashion Street.",
          "created_at": "2026-07-18T19:31:55.006Z",
          "kind": "text",
          "read_by": {"stf-026": "2026-07-18T19:31:55.006Z"}
        }
      },
      {
        "id": "ch-zone-fashion-street",
        "kind": "zone",
        "name": "📍 Fashion Street",
        "zone_id": "fashion-street",
        "member_ids": ["stf-028", "stf-004", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00070",
          "channel_id": "ch-zone-fashion-street",
          "author_id": "system",
          "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
          "created_at": "2026-07-18T19:31:00.304Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-zone-promenada-nord",
        "kind": "zone",
        "name": "📍 Promenada Nord",
        "zone_id": "promenada-nord",
        "member_ids": ["stf-004", "stf-015", "stf-034", "stf-040", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00065",
          "channel_id": "ch-zone-promenada-nord",
          "author_id": "system",
          "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
          "created_at": "2026-07-18T19:31:00.304Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-zone-sport",
        "kind": "zone",
        "name": "📍 Terenuri sport & parteneri",
        "zone_id": "sport",
        "member_ids": ["stf-017", "stf-004", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00066",
          "channel_id": "ch-zone-sport",
          "author_id": "system",
          "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
          "created_at": "2026-07-18T19:31:00.304Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-zone-hype-acces-est",
        "kind": "zone",
        "name": "📍 Hype Play & Acces Est",
        "zone_id": "hype-acces-est",
        "member_ids": ["stf-010", "stf-002", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00068",
          "channel_id": "ch-zone-hype-acces-est",
          "author_id": "system",
          "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
          "created_at": "2026-07-18T19:31:00.304Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-zone-promenada-est",
        "kind": "zone",
        "name": "📍 Promenada Est (Str. Emil Costinescu)",
        "zone_id": "promenada-est",
        "member_ids": ["stf-003", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00069",
          "channel_id": "ch-zone-promenada-est",
          "author_id": "system",
          "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
          "created_at": "2026-07-18T19:31:00.304Z",
          "kind": "system",
          "read_by": {}
        }
      },
      {
        "id": "ch-zone-berarie-parc",
        "kind": "zone",
        "name": "📍 Berăria & Parc de distracții",
        "zone_id": "berarie-parc",
        "member_ids": ["stf-011", "stf-032", "stf-036", "stf-037", "stf-005", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 2,
        "last_message": {
          "id": "msg-00051",
          "channel_id": "ch-zone-berarie-parc",
          "author_id": "stf-011",
          "text": "Pahare sparte pe aleea spre Parcul de distracții. Raportez acum.",
          "created_at": "2026-07-18T19:21:30.005Z",
          "kind": "text",
          "read_by": {"stf-011": "2026-07-18T19:21:30.005Z"}
        }
      },
      {
        "id": "ch-zone-parcul-planetelor",
        "kind": "zone",
        "name": "📍 Parcul Planetelor & Experiențe",
        "zone_id": "parcul-planetelor",
        "member_ids": ["stf-005", "stf-016", "stf-022", "stf-023", "stf-033", "stf-051", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00022",
          "channel_id": "ch-zone-parcul-planetelor",
          "author_id": "stf-016",
          "text": "Muzeul Planetelor închide la 23:00, scoatem lumea treptat de la 22:45.",
          "created_at": "2026-07-18T18:40:00.005Z",
          "kind": "text",
          "read_by": {"stf-016": "2026-07-18T18:40:00.005Z"}
        }
      },
      {
        "id": "ch-zone-parcare-autobuz",
        "kind": "zone",
        "name": "📍 Parcare & Stația de autobuz",
        "zone_id": "parcare-autobuz",
        "member_ids": ["stf-012", "stf-005", "stf-001"],
        "archived": false,
        "created_at": "2026-07-18T15:00:05.005Z",
        "unread": 1,
        "last_message": {
          "id": "msg-00015",
          "channel_id": "ch-zone-parcare-autobuz",
          "author_id": "stf-012",
          "text": "Autobuzele spre Constanța pleacă din 20 în 20 de minute, coada e ok.",
          "created_at": "2026-07-18T18:25:00.005Z",
          "kind": "text",
          "read_by": {"stf-012": "2026-07-18T18:25:00.005Z"}
        }
      }
    ]
  },
  "messages": {
    "ch-inc-tsk-012": [
      {
        "id": "msg-00120",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "system",
        "text": "Sarcină creată (medical, urgent, sev. 3) în Central Stage: Leșin lângă scenă",
        "created_at": "2026-07-18T19:36:20.003Z",
        "kind": "system",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.002Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00121",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "system",
        "text": "✅ Lucian Popa (medical) asignat automat: 152 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
        "created_at": "2026-07-18T19:36:20.304Z",
        "kind": "system",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.002Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00122",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "system",
        "text": "✅ Simona Stoica (medical) asignat automat: 309 m pe jos · 0 sarcini active · skill prim_ajutor",
        "created_at": "2026-07-18T19:36:20.304Z",
        "kind": "system",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.002Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00123",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "system",
        "text": "✅ Marius Preda (securitate) asignat automat: extra securitate · 63 m pe jos · 0 sarcini active · aceeași zonă",
        "created_at": "2026-07-18T19:36:20.304Z",
        "kind": "system",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.002Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00124",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "system",
        "text": "🎧 Coordonator Alexandra Stan adăugat și notificat: sarcină urgentă în zona lui",
        "created_at": "2026-07-18T19:36:20.304Z",
        "kind": "system",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.002Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00125",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "system",
        "text": "ℹ️ Echipă incompletă: 3 oameni disponibili.",
        "created_at": "2026-07-18T19:36:20.304Z",
        "kind": "system",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.002Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00126",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-009",
        "text": "Bărbat de vreo 25 de ani, căzut lângă bariera din fața scenei, pe stânga. Respiră, dar nu răspunde clar.",
        "created_at": "2026-07-18T19:36:35.005Z",
        "kind": "text",
        "read_by": {
          "stf-009": "2026-07-18T19:36:35.005Z",
          "stf-021": "2026-07-18T19:36:50.003Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00128",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-021",
        "text": "Pornesc spre locul incidentului.",
        "created_at": "2026-07-18T19:36:50.004Z",
        "kind": "text",
        "read_by": {
          "stf-021": "2026-07-18T19:36:50.004Z",
          "stf-003": "2026-07-18T19:37:10.002Z",
          "stf-009": "2026-07-18T19:37:45.003Z",
          "stf-022": "2026-07-18T19:38:05.004Z"
        }
      },
      {
        "id": "msg-00130",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-003",
        "text": "Lucian, vino pe lângă cortul medical, prin față e prea aglomerat.",
        "created_at": "2026-07-18T19:37:10.004Z",
        "kind": "text",
        "read_by": {
          "stf-003": "2026-07-18T19:37:10.004Z",
          "stf-009": "2026-07-18T19:37:45.003Z",
          "stf-022": "2026-07-18T19:38:05.004Z",
          "stf-021": "2026-07-18T19:38:12.002Z"
        }
      },
      {
        "id": "msg-00132",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-021",
        "text": "Am defibrilatorul la mine, ajung imediat.",
        "created_at": "2026-07-18T19:37:25.003Z",
        "kind": "text",
        "read_by": {
          "stf-021": "2026-07-18T19:37:25.003Z",
          "stf-009": "2026-07-18T19:37:45.003Z",
          "stf-022": "2026-07-18T19:38:05.004Z",
          "stf-003": "2026-07-18T19:38:30.003Z"
        }
      },
      {
        "id": "msg-00134",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-009",
        "text": "L-am întors pe o parte. Prietenii lui zic că a băut și n-a mâncat nimic.",
        "created_at": "2026-07-18T19:37:45.004Z",
        "kind": "text",
        "read_by": {
          "stf-009": "2026-07-18T19:37:45.004Z",
          "stf-022": "2026-07-18T19:38:05.004Z",
          "stf-021": "2026-07-18T19:38:12.002Z",
          "stf-003": "2026-07-18T19:38:30.003Z"
        }
      },
      {
        "id": "msg-00136",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-022",
        "text": "Vin cu trusa mare de la Parcul Planetelor, ajung în 5 minute.",
        "created_at": "2026-07-18T19:38:05.005Z",
        "kind": "text",
        "read_by": {
          "stf-022": "2026-07-18T19:38:05.005Z",
          "stf-021": "2026-07-18T19:38:12.002Z",
          "stf-003": "2026-07-18T19:38:30.003Z",
          "stf-009": "2026-07-18T19:39:00.003Z"
        }
      },
      {
        "id": "msg-00138",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-003",
        "text": "Marius, ține un cerc liber în jurul lui până ajunge Lucian.",
        "created_at": "2026-07-18T19:38:30.004Z",
        "kind": "text",
        "read_by": {"stf-003": "2026-07-18T19:38:30.004Z", "stf-009": "2026-07-18T19:39:00.003Z"}
      },
      {
        "id": "msg-00141",
        "channel_id": "ch-inc-tsk-012",
        "author_id": "stf-009",
        "text": "Recepționat. Deschide ochii și răspunde la întrebări.",
        "created_at": "2026-07-18T19:39:00.004Z",
        "kind": "text",
        "read_by": {"stf-009": "2026-07-18T19:39:00.004Z"}
      }
    ],
    "ch-zone-central-stage": [
      {
        "id": "msg-00003",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-003",
        "text": "Bună seara, echipa Central Stage! Culoarul de evacuare din stânga scenei rămâne liber toată seara.",
        "created_at": "2026-07-18T15:25:00.004Z",
        "kind": "text",
        "read_by": {
          "stf-003": "2026-07-18T15:25:00.004Z",
          "stf-047": "2026-07-18T17:58:00.003Z",
          "stf-030": "2026-07-18T18:52:00.004Z",
          "stf-042": "2026-07-18T19:16:40.002Z",
          "stf-048": "2026-07-18T19:20:00.007Z",
          "stf-008": "2026-07-18T19:21:40.003Z",
          "stf-009": "2026-07-18T19:28:20.002Z",
          "stf-021": "2026-07-18T19:29:10.002Z"
        }
      },
      {
        "id": "msg-00011",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-047",
        "text": "Cablurile de pe culoarul tehnic sunt prinse și semnalizate.",
        "created_at": "2026-07-18T17:58:00.008Z",
        "kind": "text",
        "read_by": {
          "stf-047": "2026-07-18T17:58:00.008Z",
          "stf-030": "2026-07-18T18:52:00.004Z",
          "stf-003": "2026-07-18T19:14:30.003Z",
          "stf-042": "2026-07-18T19:16:40.002Z",
          "stf-048": "2026-07-18T19:20:00.007Z",
          "stf-008": "2026-07-18T19:21:40.003Z",
          "stf-009": "2026-07-18T19:28:20.002Z",
          "stf-021": "2026-07-18T19:29:10.002Z"
        }
      },
      {
        "id": "msg-00034",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-030",
        "text": "Am golit coșurile de lângă barul Central Stage. Revin după 23:00.",
        "created_at": "2026-07-18T18:52:00.006Z",
        "kind": "text",
        "read_by": {
          "stf-030": "2026-07-18T18:52:00.006Z",
          "stf-003": "2026-07-18T19:14:30.003Z",
          "stf-042": "2026-07-18T19:16:40.002Z",
          "stf-047": "2026-07-18T19:20:00.004Z",
          "stf-048": "2026-07-18T19:20:00.007Z",
          "stf-008": "2026-07-18T19:21:40.003Z",
          "stf-009": "2026-07-18T19:28:20.002Z",
          "stf-021": "2026-07-18T19:29:10.002Z"
        }
      },
      {
        "id": "msg-00048",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-003",
        "text": "Pentru Delia vine multă lume. Răzvan, poți duce două baxuri de apă la barieră?",
        "created_at": "2026-07-18T19:14:30.004Z",
        "kind": "text",
        "read_by": {
          "stf-003": "2026-07-18T19:14:30.004Z",
          "stf-042": "2026-07-18T19:16:40.002Z",
          "stf-030": "2026-07-18T19:20:00.003Z",
          "stf-047": "2026-07-18T19:20:00.004Z",
          "stf-048": "2026-07-18T19:20:00.007Z",
          "stf-008": "2026-07-18T19:21:40.003Z",
          "stf-009": "2026-07-18T19:28:20.002Z",
          "stf-021": "2026-07-18T19:29:10.002Z"
        }
      },
      {
        "id": "msg-00050",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-042",
        "text": "Da, le duc acum.",
        "created_at": "2026-07-18T19:16:40.004Z",
        "kind": "text",
        "read_by": {
          "stf-042": "2026-07-18T19:16:40.004Z",
          "stf-030": "2026-07-18T19:20:00.003Z",
          "stf-047": "2026-07-18T19:20:00.004Z",
          "stf-048": "2026-07-18T19:20:00.007Z",
          "stf-008": "2026-07-18T19:21:40.003Z",
          "stf-009": "2026-07-18T19:28:20.002Z",
          "stf-021": "2026-07-18T19:29:10.002Z",
          "stf-003": "2026-07-18T19:30:00.003Z"
        }
      },
      {
        "id": "msg-00052",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-008",
        "text": "Se strânge lumea la barieră. Stăm acolo cu Marius.",
        "created_at": "2026-07-18T19:21:40.004Z",
        "kind": "text",
        "read_by": {
          "stf-008": "2026-07-18T19:21:40.004Z",
          "stf-009": "2026-07-18T19:28:20.002Z",
          "stf-021": "2026-07-18T19:29:10.002Z",
          "stf-003": "2026-07-18T19:30:00.003Z",
          "stf-042": "2026-07-18T19:35:40.003Z"
        }
      },
      {
        "id": "msg-00060",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-009",
        "text": "Densitate mare în față, pe stânga. Se împing la fiecare drop.",
        "created_at": "2026-07-18T19:28:20.004Z",
        "kind": "text",
        "read_by": {
          "stf-009": "2026-07-18T19:28:20.004Z",
          "stf-021": "2026-07-18T19:29:10.002Z",
          "stf-003": "2026-07-18T19:30:00.003Z",
          "stf-042": "2026-07-18T19:35:40.003Z"
        }
      },
      {
        "id": "msg-00064",
        "channel_id": "ch-zone-central-stage",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {"stf-042": "2026-07-18T19:35:40.003Z"}
      },
      {
        "id": "msg-00115",
        "channel_id": "ch-zone-central-stage",
        "author_id": "stf-042",
        "text": "Apa e la barieră, două baxuri.",
        "created_at": "2026-07-18T19:35:40.005Z",
        "kind": "text",
        "read_by": {"stf-042": "2026-07-18T19:35:40.005Z"}
      }
    ],
    "dm-stf-021-stf-024": [
      {
        "id": "msg-00030",
        "channel_id": "dm-stf-021-stf-024",
        "author_id": "stf-024",
        "text": "Salut! La 00:30 te schimb eu pe Central Stage, să iei pauza de masă. E ok?",
        "created_at": "2026-07-18T18:47:00.006Z",
        "kind": "text",
        "read_by": {"stf-024": "2026-07-18T18:47:00.006Z", "stf-021": "2026-07-18T18:49:00.002Z"}
      },
      {
        "id": "msg-00031",
        "channel_id": "dm-stf-021-stf-024",
        "author_id": "stf-021",
        "text": "Perfect, mersi! Te aștept la cortul medical.",
        "created_at": "2026-07-18T18:49:00.004Z",
        "kind": "text",
        "read_by": {"stf-021": "2026-07-18T18:49:00.004Z", "stf-024": "2026-07-18T19:35:30.003Z"}
      },
      {
        "id": "msg-00114",
        "channel_id": "dm-stf-021-stf-024",
        "author_id": "stf-024",
        "text": "Am intrat pe un caz la Arena. S-ar putea să întârzii la schimbul de la 00:30, te anunț.",
        "created_at": "2026-07-18T19:35:30.005Z",
        "kind": "text",
        "read_by": {"stf-024": "2026-07-18T19:35:30.005Z"}
      }
    ],
    "ch-dept-medical": [
      {
        "id": "msg-00001",
        "channel_id": "ch-dept-medical",
        "author_id": "stf-022",
        "text": "Bună seara! Spitalul e deschis: două paturi, oxigen și trei truse mari. Cazurile grele le aduceți la noi.",
        "created_at": "2026-07-18T15:12:00.012Z",
        "kind": "text",
        "read_by": {
          "stf-022": "2026-07-18T15:12:00.012Z",
          "stf-020": "2026-07-18T17:40:00.002Z",
          "stf-021": "2026-07-18T17:41:30.004Z",
          "stf-023": "2026-07-18T19:16:10.003Z",
          "stf-019": "2026-07-18T19:35:00.003Z"
        }
      },
      {
        "id": "msg-00008",
        "channel_id": "ch-dept-medical",
        "author_id": "stf-020",
        "text": "Am verificat defibrilatoarele de la Arena, sunt încărcate.",
        "created_at": "2026-07-18T17:40:00.004Z",
        "kind": "text",
        "read_by": {
          "stf-020": "2026-07-18T17:40:00.004Z",
          "stf-021": "2026-07-18T17:41:30.004Z",
          "stf-022": "2026-07-18T18:58:00.005Z",
          "stf-023": "2026-07-18T19:16:10.003Z",
          "stf-019": "2026-07-18T19:35:00.003Z"
        }
      },
      {
        "id": "msg-00009",
        "channel_id": "ch-dept-medical",
        "author_id": "stf-021",
        "text": "Și cel de la Central Stage e încărcat, îl am la mine.",
        "created_at": "2026-07-18T17:41:30.005Z",
        "kind": "text",
        "read_by": {
          "stf-021": "2026-07-18T17:41:30.005Z",
          "stf-022": "2026-07-18T18:58:00.005Z",
          "stf-023": "2026-07-18T19:16:10.003Z",
          "stf-019": "2026-07-18T19:35:00.003Z"
        }
      },
      {
        "id": "msg-00035",
        "channel_id": "ch-dept-medical",
        "author_id": "stf-022",
        "text": "La Spital avem doi pacienți în observație, amândoi stabili. Mulți vin deshidratați, dați-le apă.",
        "created_at": "2026-07-18T18:58:00.006Z",
        "kind": "text",
        "read_by": {
          "stf-022": "2026-07-18T18:58:00.006Z",
          "stf-023": "2026-07-18T19:16:10.003Z",
          "stf-021": "2026-07-18T19:20:30.002Z",
          "stf-019": "2026-07-18T19:35:00.003Z"
        }
      },
      {
        "id": "msg-00049",
        "channel_id": "ch-dept-medical",
        "author_id": "stf-023",
        "text": "Intru în pauză 30 de minute. Simona rămâne pe Parcul Planetelor.",
        "created_at": "2026-07-18T19:16:10.004Z",
        "kind": "text",
        "read_by": {
          "stf-023": "2026-07-18T19:16:10.004Z",
          "stf-021": "2026-07-18T19:20:30.002Z",
          "stf-019": "2026-07-18T19:35:00.003Z"
        }
      },
      {
        "id": "msg-00109",
        "channel_id": "ch-dept-medical",
        "author_id": "stf-019",
        "text": "Suntem trei pe cazul de la Arena, lovitură la cap. Cine mai e liber acoperă restul.",
        "created_at": "2026-07-18T19:35:00.004Z",
        "kind": "text",
        "read_by": {"stf-019": "2026-07-18T19:35:00.004Z"}
      }
    ],
    "ch-broadcast": [
      {
        "id": "msg-00012",
        "channel_id": "ch-broadcast",
        "author_id": "stf-001",
        "text": "Meteo: după 23:30 vine o ploaie scurtă, cu vânt puternic. Securitatea pregătește pelerinele la porți, tehnicul verifică prelungitoarele și generatoarele din zonele deschise.",
        "created_at": "2026-07-18T18:05:00.002Z",
        "kind": "text",
        "read_by": {
          "stf-001": "2026-07-18T18:05:00.002Z",
          "stf-029": "2026-07-18T18:05:25.666Z",
          "stf-003": "2026-07-18T18:05:40.003Z",
          "stf-017": "2026-07-18T18:05:40.723Z",
          "stf-002": "2026-07-18T18:05:50.003Z",
          "stf-008": "2026-07-18T18:06:00.002Z",
          "stf-013": "2026-07-18T18:06:02.917Z",
          "stf-004": "2026-07-18T18:06:30.003Z",
          "stf-027": "2026-07-18T18:06:31.672Z",
          "stf-023": "2026-07-18T18:07:06.615Z",
          "stf-021": "2026-07-18T18:07:10.002Z",
          "stf-034": "2026-07-18T18:07:47.473Z",
          "stf-005": "2026-07-18T18:08:00.003Z",
          "stf-030": "2026-07-18T18:08:34.033Z",
          "stf-006": "2026-07-18T18:09:26.121Z",
          "stf-045": "2026-07-18T18:10:23.592Z",
          "stf-033": "2026-07-18T18:11:26.316Z",
          "stf-046": "2026-07-18T18:12:34.189Z",
          "stf-031": "2026-07-18T18:13:47.111Z",
          "stf-051": "2026-07-18T18:15:04.995Z",
          "stf-047": "2026-07-18T18:16:27.761Z",
          "stf-012": "2026-07-18T18:17:55.338Z",
          "stf-040": "2026-07-18T18:19:27.661Z",
          "stf-009": "2026-07-18T18:21:04.667Z",
          "stf-037": "2026-07-18T18:22:46.300Z",
          "stf-042": "2026-07-18T18:24:32.509Z",
          "stf-028": "2026-07-18T18:26:23.243Z",
          "stf-024": "2026-07-18T18:28:18.458Z",
          "stf-038": "2026-07-18T18:30:18.112Z",
          "stf-039": "2026-07-18T18:32:22.152Z",
          "stf-032": "2026-07-18T18:34:30.553Z",
          "stf-036": "2026-07-18T18:36:43.273Z",
          "stf-016": "2026-07-18T18:39:00.276Z",
          "stf-014": "2026-07-18T18:41:21.530Z",
          "stf-015": "2026-07-18T18:43:47.003Z"
        }
      },
      {
        "id": "msg-00045",
        "channel_id": "ch-broadcast",
        "author_id": "stf-003",
        "text": "Schimbare de program: Delia urcă pe Central Stage la 23:45, nu la 23:30. Topic cântă până la 23:30. Spuneți-le și oamenilor care întreabă.",
        "created_at": "2026-07-18T19:12:00.003Z",
        "kind": "text",
        "read_by": {
          "stf-003": "2026-07-18T19:12:00.003Z",
          "stf-033": "2026-07-18T19:12:30.083Z",
          "stf-001": "2026-07-18T19:12:40.003Z",
          "stf-041": "2026-07-18T19:12:56.107Z",
          "stf-002": "2026-07-18T19:13:10.002Z",
          "stf-009": "2026-07-18T19:13:30.003Z",
          "stf-027": "2026-07-18T19:13:34.834Z",
          "stf-008": "2026-07-18T19:14:00.003Z",
          "stf-026": "2026-07-18T19:14:25.241Z",
          "stf-039": "2026-07-18T19:15:26.665Z",
          "stf-042": "2026-07-18T19:15:50.002Z",
          "stf-005": "2026-07-18T19:16:38.617Z",
          "stf-017": "2026-07-18T19:18:00.721Z",
          "stf-036": "2026-07-18T19:19:32.663Z",
          "stf-023": "2026-07-18T19:21:14.188Z",
          "stf-049": "2026-07-18T19:23:05.068Z",
          "stf-022": "2026-07-18T19:25:05.111Z",
          "stf-021": "2026-07-18T19:25:20.003Z",
          "stf-004": "2026-07-18T19:27:14.140Z",
          "stf-029": "2026-07-18T19:29:32.002Z"
        }
      },
      {
        "id": "msg-00092",
        "channel_id": "ch-broadcast",
        "author_id": "stf-001",
        "text": "Acces Rapid Est se închide pentru intrări de la 22:45, coada e prea mare. Trimiteți publicul spre Acces Rapid Vest. Ieșirile rămân deschise.",
        "created_at": "2026-07-18T19:33:00.003Z",
        "kind": "text",
        "read_by": {
          "stf-001": "2026-07-18T19:33:00.003Z",
          "stf-003": "2026-07-18T19:33:40.002Z",
          "stf-002": "2026-07-18T19:33:50.004Z",
          "stf-010": "2026-07-18T19:34:05.003Z",
          "stf-011": "2026-07-18T19:34:15.003Z",
          "stf-005": "2026-07-18T19:34:45.003Z",
          "stf-004": "2026-07-18T19:35:05.003Z",
          "stf-012": "2026-07-18T19:35:25.002Z"
        }
      }
    ],
    "dm-stf-003-stf-021": [
      {
        "id": "msg-00016",
        "channel_id": "dm-stf-003-stf-021",
        "author_id": "stf-003",
        "text": "Lucian, rămâi pe Central Stage toată seara. Te mut doar dacă se aglomerează la Arena.",
        "created_at": "2026-07-18T18:31:00.007Z",
        "kind": "text",
        "read_by": {"stf-003": "2026-07-18T18:31:00.007Z", "stf-021": "2026-07-18T18:32:10.003Z"}
      },
      {
        "id": "msg-00017",
        "channel_id": "dm-stf-003-stf-021",
        "author_id": "stf-021",
        "text": "Am înțeles. Sunt în spatele scenei, lângă culoarul tehnic.",
        "created_at": "2026-07-18T18:32:10.005Z",
        "kind": "text",
        "read_by": {"stf-021": "2026-07-18T18:32:10.005Z", "stf-003": "2026-07-18T19:24:10.002Z"}
      },
      {
        "id": "msg-00056",
        "channel_id": "dm-stf-003-stf-021",
        "author_id": "stf-003",
        "text": "Ai văzut că Delia urcă la 23:45? Ia două sticle de apă în plus pentru cort, o să fie cald în față.",
        "created_at": "2026-07-18T19:24:10.004Z",
        "kind": "text",
        "read_by": {"stf-003": "2026-07-18T19:24:10.004Z", "stf-021": "2026-07-18T19:25:00.003Z"}
      },
      {
        "id": "msg-00058",
        "channel_id": "dm-stf-003-stf-021",
        "author_id": "stf-021",
        "text": "Am văzut. Le iau acum de la bar.",
        "created_at": "2026-07-18T19:25:00.004Z",
        "kind": "text",
        "read_by": {"stf-021": "2026-07-18T19:25:00.004Z", "stf-003": "2026-07-18T19:26:30.002Z"}
      }
    ],
    "ch-inc-tsk-001": [
      {
        "id": "msg-00018",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "system",
        "text": "Sarcină creată (tehnic, normal, sev. 2) în Central Stage: Nu merge lumina în cortul medical de lângă Central Stage, lucrăm cu lanterna.",
        "created_at": "2026-07-18T18:36:00.003Z",
        "kind": "system",
        "read_by": {"stf-048": "2026-07-18T18:36:30.004Z", "stf-021": "2026-07-18T18:43:50.002Z"}
      },
      {
        "id": "msg-00019",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "system",
        "text": "✅ Tudor Tudose (tehnic) asignat automat: 117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
        "created_at": "2026-07-18T18:36:00.304Z",
        "kind": "system",
        "read_by": {"stf-048": "2026-07-18T18:36:30.004Z", "stf-021": "2026-07-18T18:43:50.002Z"}
      },
      {
        "id": "msg-00020",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "stf-048",
        "text": "Pornesc spre locul incidentului.",
        "created_at": "2026-07-18T18:36:30.005Z",
        "kind": "text",
        "read_by": {"stf-048": "2026-07-18T18:36:30.005Z", "stf-021": "2026-07-18T18:43:50.002Z"}
      },
      {
        "id": "msg-00021",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "stf-048",
        "text": "Am ajuns la fața locului.",
        "created_at": "2026-07-18T18:38:40.005Z",
        "kind": "text",
        "read_by": {"stf-048": "2026-07-18T18:38:40.005Z", "stf-021": "2026-07-18T18:43:50.002Z"}
      },
      {
        "id": "msg-00026",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "stf-048",
        "text": "Era siguranța de la prelungitor. Am schimbat-o, aveți lumină.",
        "created_at": "2026-07-18T18:43:10.006Z",
        "kind": "text",
        "read_by": {"stf-048": "2026-07-18T18:43:10.006Z", "stf-021": "2026-07-18T18:43:50.002Z"}
      },
      {
        "id": "msg-00027",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "stf-021",
        "text": "Merge, mulțumim!",
        "created_at": "2026-07-18T18:43:50.004Z",
        "kind": "text",
        "read_by": {"stf-021": "2026-07-18T18:43:50.004Z"}
      },
      {
        "id": "msg-00028",
        "channel_id": "ch-inc-tsk-001",
        "author_id": "system",
        "text": "🏁 Rezolvat de Tudor Tudose. Canal arhivat.",
        "created_at": "2026-07-18T18:44:20.005Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-inc-tsk-006": [
      {
        "id": "msg-00072",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "Sarcină creată (copil_pierdut, urgent, sev. 3) în Food Corner: Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.",
        "created_at": "2026-07-18T19:31:00.003Z",
        "kind": "system",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.003Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00073",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "📢 Notificate canalele: ch-zone-food-corner, ch-zone-central-stage, ch-zone-promenada-nord, ch-zone-sport, ch-zone-piateta, ch-zone-hype-acces-est, ch-zone-promenada-est, ch-zone-fashion-street, ch-dept-securitate",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.003Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00074",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "✅ Corina Munteanu (securitate) asignat automat: 131 m pe jos · 0 sarcini active · skill comunicare_copii",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.003Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00075",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "✅ Florin Stoica (securitate) asignat automat: 153 m pe jos · 0 sarcini active · aceeași zonă",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.003Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00076",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "✅ Gabriel Marin (securitate) asignat automat: 168 m pe jos · 0 sarcini active",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.003Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00077",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "🎧 Coordonator Alexandra Stan adăugat și notificat: sarcină urgentă în zona lui",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.003Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00078",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "stf-027",
        "text": "Mama e cu mine la KFC. Sofia are părul prins în coadă și o brățară roz la mână.",
        "created_at": "2026-07-18T19:31:20.005Z",
        "kind": "text",
        "read_by": {
          "stf-027": "2026-07-18T19:31:20.005Z",
          "stf-003": "2026-07-18T19:31:45.004Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00081",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "stf-003",
        "text": "Diana, du-o pe mamă la Help Desk. Voi verificați cozile de la mâncare și culoarul spre Central Stage.",
        "created_at": "2026-07-18T19:31:45.006Z",
        "kind": "text",
        "read_by": {
          "stf-003": "2026-07-18T19:31:45.006Z",
          "stf-008": "2026-07-18T19:32:55.003Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00091",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "stf-008",
        "text": "Pornesc spre locul incidentului.",
        "created_at": "2026-07-18T19:32:55.004Z",
        "kind": "text",
        "read_by": {
          "stf-008": "2026-07-18T19:32:55.004Z",
          "stf-014": "2026-07-18T19:34:25.004Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00104",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "stf-014",
        "text": "Nimic la KFC și la Taco Bell. Merg spre Piațeta.",
        "created_at": "2026-07-18T19:34:25.006Z",
        "kind": "text",
        "read_by": {
          "stf-014": "2026-07-18T19:34:25.006Z",
          "stf-008": "2026-07-18T19:38:40.003Z",
          "stf-001": "2026-07-18T19:38:50.002Z"
        }
      },
      {
        "id": "msg-00117",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "🎧 Coordonator Andreea Ciobanu adăugat și notificat: escaladare",
        "created_at": "2026-07-18T19:36:14.223Z",
        "kind": "system",
        "read_by": {"stf-008": "2026-07-18T19:38:40.003Z", "stf-001": "2026-07-18T19:38:50.002Z"}
      },
      {
        "id": "msg-00118",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "system",
        "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea.",
        "created_at": "2026-07-18T19:36:14.223Z",
        "kind": "system",
        "read_by": {"stf-008": "2026-07-18T19:38:40.003Z", "stf-001": "2026-07-18T19:38:50.002Z"}
      },
      {
        "id": "msg-00139",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "stf-008",
        "text": "Verific culoarul dintre Food Corner și Central Stage.",
        "created_at": "2026-07-18T19:38:40.004Z",
        "kind": "text",
        "read_by": {"stf-008": "2026-07-18T19:38:40.004Z", "stf-001": "2026-07-18T19:38:50.002Z"}
      },
      {
        "id": "msg-00140",
        "channel_id": "ch-inc-tsk-006",
        "author_id": "stf-001",
        "text": "Am anunțat Help Desk-ul și MAI. Dacă nu o găsim în 5 minute, anunțăm de pe scenă.",
        "created_at": "2026-07-18T19:38:50.004Z",
        "kind": "text",
        "read_by": {"stf-001": "2026-07-18T19:38:50.004Z"}
      }
    ],
    "ch-dept-securitate": [
      {
        "id": "msg-00002",
        "channel_id": "ch-dept-securitate",
        "author_id": "stf-011",
        "text": "Acces Vest e deschis, controlul merge repede.",
        "created_at": "2026-07-18T15:20:30.007Z",
        "kind": "text",
        "read_by": {
          "stf-011": "2026-07-18T15:20:30.007Z",
          "stf-010": "2026-07-18T19:24:30.003Z",
          "stf-008": "2026-07-18T19:25:40.002Z",
          "stf-016": "2026-07-18T19:32:30.002Z",
          "stf-012": "2026-07-18T19:35:15.003Z"
        }
      },
      {
        "id": "msg-00057",
        "channel_id": "ch-dept-securitate",
        "author_id": "stf-010",
        "text": "Acces Est: coada trece de bariere. Mai trimiteți doi oameni la control?",
        "created_at": "2026-07-18T19:24:30.004Z",
        "kind": "text",
        "read_by": {
          "stf-010": "2026-07-18T19:24:30.004Z",
          "stf-008": "2026-07-18T19:25:40.002Z",
          "stf-016": "2026-07-18T19:32:30.002Z",
          "stf-012": "2026-07-18T19:35:15.003Z"
        }
      },
      {
        "id": "msg-00071",
        "channel_id": "ch-dept-securitate",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {"stf-016": "2026-07-18T19:32:30.002Z", "stf-012": "2026-07-18T19:35:15.003Z"}
      },
      {
        "id": "msg-00087",
        "channel_id": "ch-dept-securitate",
        "author_id": "stf-016",
        "text": "Eu verific Parcul Planetelor și Muzeul.",
        "created_at": "2026-07-18T19:32:30.004Z",
        "kind": "text",
        "read_by": {"stf-016": "2026-07-18T19:32:30.004Z", "stf-012": "2026-07-18T19:35:15.003Z"}
      },
      {
        "id": "msg-00112",
        "channel_id": "ch-dept-securitate",
        "author_id": "stf-012",
        "text": "Plec spre Acces Vest, la parcare e liniște.",
        "created_at": "2026-07-18T19:35:15.005Z",
        "kind": "text",
        "read_by": {"stf-012": "2026-07-18T19:35:15.005Z"}
      }
    ],
    "dm-coordonatori": [
      {
        "id": "msg-00005",
        "channel_id": "dm-coordonatori",
        "author_id": "stf-001",
        "text": "Sold-out în seara asta, peste 80.000 de oameni. Raport scurt de la fiecare zonă la 23:00, aici.",
        "created_at": "2026-07-18T16:40:00.006Z",
        "kind": "text",
        "read_by": {
          "stf-001": "2026-07-18T16:40:00.006Z",
          "stf-004": "2026-07-18T18:12:00.002Z",
          "stf-003": "2026-07-18T19:30:00.006Z",
          "stf-005": "2026-07-18T19:34:50.002Z",
          "stf-002": "2026-07-18T19:37:15.002Z"
        }
      },
      {
        "id": "msg-00013",
        "channel_id": "dm-coordonatori",
        "author_id": "stf-004",
        "text": "Promenada Nord și Sport: liniște, doar cozi la mâncare.",
        "created_at": "2026-07-18T18:12:00.004Z",
        "kind": "text",
        "read_by": {
          "stf-004": "2026-07-18T18:12:00.004Z",
          "stf-003": "2026-07-18T19:30:00.006Z",
          "stf-001": "2026-07-18T19:34:00.003Z",
          "stf-005": "2026-07-18T19:34:50.002Z",
          "stf-002": "2026-07-18T19:37:15.002Z"
        }
      },
      {
        "id": "msg-00085",
        "channel_id": "dm-coordonatori",
        "author_id": "system",
        "text": "⚠️ Escaladări: tsk-005 (curatenie, Berăria & Parc de distracții)",
        "created_at": "2026-07-18T19:32:13.746Z",
        "kind": "system",
        "read_by": {
          "stf-003": "2026-07-18T19:33:30.002Z",
          "stf-001": "2026-07-18T19:34:00.003Z",
          "stf-005": "2026-07-18T19:34:50.002Z",
          "stf-002": "2026-07-18T19:37:15.002Z"
        }
      },
      {
        "id": "msg-00096",
        "channel_id": "dm-coordonatori",
        "author_id": "stf-003",
        "text": "Copil pierdut la Food Corner, mama e la Help Desk cu poza. Avem trei oameni pe căutare.",
        "created_at": "2026-07-18T19:33:30.004Z",
        "kind": "text",
        "read_by": {
          "stf-003": "2026-07-18T19:33:30.004Z",
          "stf-001": "2026-07-18T19:34:00.003Z",
          "stf-005": "2026-07-18T19:34:50.002Z",
          "stf-002": "2026-07-18T19:37:15.002Z"
        }
      },
      {
        "id": "msg-00097",
        "channel_id": "dm-coordonatori",
        "author_id": "stf-001",
        "text": "Închidem Acces Est la 22:45, am dat anunț. Simona, pregătește oameni la Acces Vest pentru val.",
        "created_at": "2026-07-18T19:34:00.005Z",
        "kind": "text",
        "read_by": {
          "stf-001": "2026-07-18T19:34:00.005Z",
          "stf-005": "2026-07-18T19:34:50.002Z",
          "stf-002": "2026-07-18T19:37:15.002Z"
        }
      },
      {
        "id": "msg-00108",
        "channel_id": "dm-coordonatori",
        "author_id": "stf-005",
        "text": "Am doi oameni la Acces Vest, mai trimit unul de la parcare.",
        "created_at": "2026-07-18T19:34:50.004Z",
        "kind": "text",
        "read_by": {"stf-005": "2026-07-18T19:34:50.004Z", "stf-002": "2026-07-18T19:37:15.002Z"}
      },
      {
        "id": "msg-00119",
        "channel_id": "dm-coordonatori",
        "author_id": "system",
        "text": "⚠️ Escaladări: tsk-006 (copil_pierdut, Food Corner)",
        "created_at": "2026-07-18T19:36:14.223Z",
        "kind": "system",
        "read_by": {"stf-002": "2026-07-18T19:37:15.002Z"}
      },
      {
        "id": "msg-00131",
        "channel_id": "dm-coordonatori",
        "author_id": "stf-002",
        "text": "La Arena avem un caz medical serios, am chemat SMURD. Sunt trei medici acolo.",
        "created_at": "2026-07-18T19:37:15.003Z",
        "kind": "text",
        "read_by": {"stf-002": "2026-07-18T19:37:15.003Z"}
      },
      {
        "id": "msg-00144",
        "channel_id": "dm-coordonatori",
        "author_id": "system",
        "text": "⚠️ Escaladări: tsk-009 (medical, NIBIRU Arena)",
        "created_at": "2026-07-18T19:39:25.198Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-inc-tsk-011": [
      {
        "id": "msg-00110",
        "channel_id": "ch-inc-tsk-011",
        "author_id": "system",
        "text": "Sarcină creată (bar_logistica, normal, sev. 1) în Food Corner: Barul Food Corner (nord) a rămas fără gheață și apă plată.",
        "created_at": "2026-07-18T19:35:10.003Z",
        "kind": "system",
        "read_by": {"stf-042": "2026-07-18T19:37:35.004Z"}
      },
      {
        "id": "msg-00111",
        "channel_id": "ch-inc-tsk-011",
        "author_id": "system",
        "text": "✅ Răzvan Voicu (bar_logistica) asignat automat: 146 m pe jos · 0 sarcini active",
        "created_at": "2026-07-18T19:35:10.304Z",
        "kind": "system",
        "read_by": {"stf-042": "2026-07-18T19:37:35.004Z"}
      },
      {
        "id": "msg-00133",
        "channel_id": "ch-inc-tsk-011",
        "author_id": "stf-042",
        "text": "Pornesc spre locul incidentului.",
        "created_at": "2026-07-18T19:37:35.006Z",
        "kind": "text",
        "read_by": {"stf-042": "2026-07-18T19:37:35.006Z"}
      }
    ],
    "ch-zone-food-corner": [
      {
        "id": "msg-00004",
        "channel_id": "ch-zone-food-corner",
        "author_id": "stf-027",
        "text": "Am pus saci noi la toate coșurile din Food Corner.",
        "created_at": "2026-07-18T15:31:00.005Z",
        "kind": "text",
        "read_by": {
          "stf-027": "2026-07-18T15:31:00.005Z",
          "stf-003": "2026-07-18T18:20:00.003Z",
          "stf-026": "2026-07-18T19:31:55.003Z"
        }
      },
      {
        "id": "msg-00014",
        "channel_id": "ch-zone-food-corner",
        "author_id": "stf-003",
        "text": "De la 22:00 se umple zona de mâncare. Țineți aleile libere și coșurile goale.",
        "created_at": "2026-07-18T18:20:00.005Z",
        "kind": "text",
        "read_by": {"stf-003": "2026-07-18T18:20:00.005Z", "stf-026": "2026-07-18T19:31:55.003Z"}
      },
      {
        "id": "msg-00063",
        "channel_id": "ch-zone-food-corner",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {"stf-026": "2026-07-18T19:31:55.003Z"}
      },
      {
        "id": "msg-00082",
        "channel_id": "ch-zone-food-corner",
        "author_id": "stf-026",
        "text": "O caut și eu pe aleea dinspre Fashion Street.",
        "created_at": "2026-07-18T19:31:55.006Z",
        "kind": "text",
        "read_by": {"stf-026": "2026-07-18T19:31:55.006Z"}
      }
    ],
    "ch-zone-promenada-est": [
      {
        "id": "msg-00069",
        "channel_id": "ch-zone-promenada-est",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-inc-tsk-004": [
      {
        "id": "msg-00039",
        "channel_id": "ch-inc-tsk-004",
        "author_id": "system",
        "text": "Sarcină creată (securitate, normal, sev. 2) în Food Corner: Doi tineri se împing la coada de la Shaormeria Băneasa, gata să se ia la bătaie.",
        "created_at": "2026-07-18T19:05:30.003Z",
        "kind": "system",
        "read_by": {"stf-015": "2026-07-18T19:06:00.004Z"}
      },
      {
        "id": "msg-00040",
        "channel_id": "ch-inc-tsk-004",
        "author_id": "system",
        "text": "✅ Corina Munteanu (securitate) asignat automat: 79 m pe jos · 0 sarcini active",
        "created_at": "2026-07-18T19:05:30.304Z",
        "kind": "system",
        "read_by": {"stf-015": "2026-07-18T19:06:00.004Z"}
      },
      {
        "id": "msg-00041",
        "channel_id": "ch-inc-tsk-004",
        "author_id": "stf-015",
        "text": "Pornesc spre locul incidentului.",
        "created_at": "2026-07-18T19:06:00.006Z",
        "kind": "text",
        "read_by": {"stf-015": "2026-07-18T19:06:00.006Z"}
      },
      {
        "id": "msg-00042",
        "channel_id": "ch-inc-tsk-004",
        "author_id": "stf-015",
        "text": "Am ajuns la fața locului.",
        "created_at": "2026-07-18T19:07:30.005Z",
        "kind": "text",
        "read_by": {"stf-015": "2026-07-18T19:07:30.005Z"}
      },
      {
        "id": "msg-00046",
        "channel_id": "ch-inc-tsk-004",
        "author_id": "stf-015",
        "text": "I-am despărțit, s-au calmat. Unul a plecat spre ieșire, celălalt a rămas cu prietenii lui.",
        "created_at": "2026-07-18T19:12:20.005Z",
        "kind": "text",
        "read_by": {"stf-015": "2026-07-18T19:12:20.005Z"}
      },
      {
        "id": "msg-00047",
        "channel_id": "ch-inc-tsk-004",
        "author_id": "system",
        "text": "🏁 Rezolvat de Corina Munteanu. Canal arhivat.",
        "created_at": "2026-07-18T19:13:00.004Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-inc-tsk-009": [
      {
        "id": "msg-00098",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "Sarcină creată (medical, urgent, sev. 3) în NIBIRU Arena: Bărbat căzut pe scările din tribuna Arenei, lovitură la cap, e conștient dar confuz.",
        "created_at": "2026-07-18T19:34:10.002Z",
        "kind": "system",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.003Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00099",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "✅ Alina Toma (medical) asignat automat: 30 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
        "created_at": "2026-07-18T19:34:10.303Z",
        "kind": "system",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.003Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00100",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "✅ Ana Cojocaru (medical) asignat automat: 65 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
        "created_at": "2026-07-18T19:34:10.303Z",
        "kind": "system",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.003Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00101",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "✅ Vlad Lungu (medical) asignat automat: 168 m pe jos · 0 sarcini active · skill prim_ajutor",
        "created_at": "2026-07-18T19:34:10.303Z",
        "kind": "system",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.003Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00102",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "✅ Roxana Cojocaru (securitate) asignat automat: extra securitate · 44 m pe jos · 0 sarcini active · aceeași zonă",
        "created_at": "2026-07-18T19:34:10.303Z",
        "kind": "system",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.003Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00103",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "🎧 Coordonator Bianca Radu adăugat și notificat: sarcină urgentă în zona lui",
        "created_at": "2026-07-18T19:34:10.303Z",
        "kind": "system",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.003Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00105",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "stf-020",
        "text": "Pornesc spre locul incidentului.",
        "created_at": "2026-07-18T19:34:30.004Z",
        "kind": "text",
        "read_by": {
          "stf-020": "2026-07-18T19:34:30.004Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00116",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "stf-020",
        "text": "Am ajuns. Plagă la frunte, sângerează, dar e conștient. Îl stabilizăm.",
        "created_at": "2026-07-18T19:35:50.005Z",
        "kind": "text",
        "read_by": {
          "stf-020": "2026-07-18T19:35:50.005Z",
          "stf-002": "2026-07-18T19:36:45.003Z",
          "stf-019": "2026-07-18T19:38:00.003Z"
        }
      },
      {
        "id": "msg-00127",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "stf-002",
        "text": "Am chemat SMURD, intră pe la poarta tehnică a Arenei.",
        "created_at": "2026-07-18T19:36:45.005Z",
        "kind": "text",
        "read_by": {"stf-002": "2026-07-18T19:36:45.005Z", "stf-019": "2026-07-18T19:38:00.003Z"}
      },
      {
        "id": "msg-00135",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "stf-019",
        "text": "Vlad aduce targa. Îl ducem spre poartă când vine ambulanța.",
        "created_at": "2026-07-18T19:38:00.005Z",
        "kind": "text",
        "read_by": {"stf-019": "2026-07-18T19:38:00.005Z"}
      },
      {
        "id": "msg-00142",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "🎧 Coordonator Andreea Ciobanu adăugat și notificat: escaladare",
        "created_at": "2026-07-18T19:39:25.198Z",
        "kind": "system",
        "read_by": {}
      },
      {
        "id": "msg-00143",
        "channel_id": "ch-inc-tsk-009",
        "author_id": "system",
        "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea.",
        "created_at": "2026-07-18T19:39:25.198Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-zone-arena": [
      {
        "id": "msg-00007",
        "channel_id": "ch-zone-arena",
        "author_id": "stf-045",
        "text": "Ecranele de la Arena merg. Am verificat și generatorul de rezervă.",
        "created_at": "2026-07-18T17:15:00.004Z",
        "kind": "text",
        "read_by": {"stf-045": "2026-07-18T17:15:00.004Z", "stf-002": "2026-07-18T19:37:05.003Z"}
      },
      {
        "id": "msg-00129",
        "channel_id": "ch-zone-arena",
        "author_id": "stf-002",
        "text": "Ambulanța intră pe la poarta tehnică. Faceți loc pe culoarul din spatele tribunei.",
        "created_at": "2026-07-18T19:37:05.005Z",
        "kind": "text",
        "read_by": {"stf-002": "2026-07-18T19:37:05.005Z"}
      }
    ],
    "ch-zone-piateta": [
      {
        "id": "msg-00067",
        "channel_id": "ch-zone-piateta",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {"stf-002": "2026-07-18T19:33:10.003Z"}
      },
      {
        "id": "msg-00093",
        "channel_id": "ch-zone-piateta",
        "author_id": "stf-002",
        "text": "Laserul de la Space Theatre nu pornește, e raportat la tehnic.",
        "created_at": "2026-07-18T19:33:10.005Z",
        "kind": "text",
        "read_by": {"stf-002": "2026-07-18T19:33:10.005Z"}
      }
    ],
    "ch-zone-fashion-street": [
      {
        "id": "msg-00070",
        "channel_id": "ch-zone-fashion-street",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-zone-promenada-nord": [
      {
        "id": "msg-00010",
        "channel_id": "ch-zone-promenada-nord",
        "author_id": "stf-040",
        "text": "Barul de pe Promenada Nord are apă pe stoc până după miezul nopții.",
        "created_at": "2026-07-18T17:50:00.005Z",
        "kind": "text",
        "read_by": {"stf-040": "2026-07-18T17:50:00.005Z"}
      },
      {
        "id": "msg-00065",
        "channel_id": "ch-zone-promenada-nord",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-zone-sport": [
      {
        "id": "msg-00066",
        "channel_id": "ch-zone-sport",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-zone-hype-acces-est": [
      {
        "id": "msg-00062",
        "channel_id": "ch-zone-hype-acces-est",
        "author_id": "stf-010",
        "text": "Coada la Acces Est ajunge până în parcare. Oamenii împing la turnicheți.",
        "created_at": "2026-07-18T19:30:40.004Z",
        "kind": "text",
        "read_by": {"stf-010": "2026-07-18T19:30:40.004Z"}
      },
      {
        "id": "msg-00068",
        "channel_id": "ch-zone-hype-acces-est",
        "author_id": "system",
        "text": "🧒 COPIL PIERDUT în Food Corner (tsk-006): Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC.. Toată lumea cu ochii în jur!",
        "created_at": "2026-07-18T19:31:00.304Z",
        "kind": "system",
        "read_by": {}
      }
    ],
    "ch-zone-berarie-parc": [
      {
        "id": "msg-00006",
        "channel_id": "ch-zone-berarie-parc",
        "author_id": "stf-036",
        "text": "Se umple Berăria, deschidem a doua linie de bere.",
        "created_at": "2026-07-18T16:41:30.005Z",
        "kind": "text",
        "read_by": {"stf-036": "2026-07-18T16:41:30.005Z", "stf-011": "2026-07-18T19:21:30.003Z"}
      },
      {
        "id": "msg-00051",
        "channel_id": "ch-zone-berarie-parc",
        "author_id": "stf-011",
        "text": "Pahare sparte pe aleea spre Parcul de distracții. Raportez acum.",
        "created_at": "2026-07-18T19:21:30.005Z",
        "kind": "text",
        "read_by": {"stf-011": "2026-07-18T19:21:30.005Z"}
      }
    ],
    "ch-zone-parcul-planetelor": [
      {
        "id": "msg-00022",
        "channel_id": "ch-zone-parcul-planetelor",
        "author_id": "stf-016",
        "text": "Muzeul Planetelor închide la 23:00, scoatem lumea treptat de la 22:45.",
        "created_at": "2026-07-18T18:40:00.005Z",
        "kind": "text",
        "read_by": {"stf-016": "2026-07-18T18:40:00.005Z"}
      }
    ],
    "ch-zone-parcare-autobuz": [
      {
        "id": "msg-00015",
        "channel_id": "ch-zone-parcare-autobuz",
        "author_id": "stf-012",
        "text": "Autobuzele spre Constanța pleacă din 20 în 20 de minute, coada e ok.",
        "created_at": "2026-07-18T18:25:00.005Z",
        "kind": "text",
        "read_by": {"stf-012": "2026-07-18T18:25:00.005Z"}
      }
    ]
  },
  "resolvedTasks": [
    {
      "id": "tsk-004",
      "source": "staff",
      "reporter_id": "stf-034",
      "type": "securitate",
      "priority": "normal",
      "severity": 2,
      "description": "Doi tineri se împing la coada de la Shaormeria Băneasa, gata să se ia la bătaie.",
      "x": 2592,
      "y": 747,
      "zone_id": "food-corner",
      "status": "rezolvat",
      "assignees": [
        {
          "staff_id": "stf-015",
          "assigned_at": "2026-07-18T19:05:30.304Z",
          "distance_m": 79,
          "score": 79,
          "reason": "79 m pe jos · 0 sarcini active",
          "role": "worker",
          "name": "Corina Munteanu",
          "department": "securitate"
        }
      ],
      "required_count": 1,
      "required_skills": [],
      "concurrency": {
        "conflicted": false,
        "moves": 0,
        "lost_to": []
      },
      "escalated": false,
      "escalation_level": 0,
      "created_at": "2026-07-18T19:05:30.003Z",
      "events": [
        {
          "at": "2026-07-18T19:05:30.003Z",
          "text": "Sarcină creată (securitate, normal, sev. 2) în Food Corner: Doi tineri se împing la coada de la Shaormeria Băneasa, gata să se ia la bătaie."
        },
        {
          "at": "2026-07-18T19:05:30.304Z",
          "text": "✅ Corina Munteanu (securitate) asignat automat: 79 m pe jos · 0 sarcini active"
        },
        {"at": "2026-07-18T19:13:00.004Z", "text": "🏁 Rezolvat de Corina Munteanu. Canal arhivat."}
      ],
      "simulated": true,
      "channel_id": "ch-inc-tsk-004",
      "resolved_at": "2026-07-18T19:13:00.004Z",
      "resolved_by": "stf-015",
      "zone_name": "Food Corner"
    },
    {
      "id": "tsk-003",
      "source": "staff",
      "reporter_id": "stf-005",
      "type": "bar_logistica",
      "priority": "normal",
      "severity": 2,
      "description": "Barul Berăria (est) a rămas fără pahare reutilizabile, coada crește.",
      "x": 1838,
      "y": 737,
      "zone_id": "berarie-parc",
      "status": "rezolvat",
      "assignees": [
        {
          "staff_id": "stf-037",
          "assigned_at": "2026-07-18T19:02:10.304Z",
          "distance_m": 50,
          "score": -10,
          "reason": "50 m pe jos · 0 sarcini active · aceeași zonă",
          "role": "worker",
          "name": "Teodora Stan",
          "department": "bar_logistica"
        }
      ],
      "required_count": 1,
      "required_skills": [],
      "concurrency": {
        "conflicted": false,
        "moves": 0,
        "lost_to": []
      },
      "escalated": false,
      "escalation_level": 0,
      "created_at": "2026-07-18T19:02:10.003Z",
      "events": [
        {
          "at": "2026-07-18T19:02:10.003Z",
          "text": "Sarcină creată (bar_logistica, normal, sev. 2) în Berăria & Parc de distracții: Barul Berăria (est) a rămas fără pahare reutilizabile, coada crește."
        },
        {
          "at": "2026-07-18T19:02:10.304Z",
          "text": "✅ Teodora Stan (bar_logistica) asignat automat: 50 m pe jos · 0 sarcini active · aceeași zonă"
        },
        {"at": "2026-07-18T19:09:50.004Z", "text": "🏁 Rezolvat de Teodora Stan. Canal arhivat."}
      ],
      "simulated": true,
      "channel_id": "ch-inc-tsk-003",
      "resolved_at": "2026-07-18T19:09:50.004Z",
      "resolved_by": "stf-037",
      "zone_name": "Berăria & Parc de distracții"
    },
    {
      "id": "tsk-002",
      "source": "staff",
      "reporter_id": "stf-002",
      "type": "toaleta",
      "priority": "normal",
      "severity": 2,
      "description": "O cabină de la toaletele Arenei e înfundată, curge apă pe jos.",
      "x": 2786,
      "y": 1489,
      "zone_id": "arena",
      "status": "rezolvat",
      "assignees": [
        {
          "staff_id": "stf-029",
          "assigned_at": "2026-07-18T18:41:20.305Z",
          "distance_m": 191,
          "score": 131,
          "reason": "191 m pe jos · 0 sarcini active · aceeași zonă",
          "role": "worker",
          "name": "Paul Constantin",
          "department": "curatenie"
        }
      ],
      "required_count": 1,
      "required_skills": [],
      "concurrency": {
        "conflicted": false,
        "moves": 0,
        "lost_to": []
      },
      "escalated": false,
      "escalation_level": 0,
      "created_at": "2026-07-18T18:41:20.004Z",
      "events": [
        {
          "at": "2026-07-18T18:41:20.004Z",
          "text": "Sarcină creată (toaleta, normal, sev. 2) în NIBIRU Arena: O cabină de la toaletele Arenei e înfundată, curge apă pe jos."
        },
        {
          "at": "2026-07-18T18:41:20.305Z",
          "text": "✅ Paul Constantin (curatenie) asignat automat: 191 m pe jos · 0 sarcini active · aceeași zonă"
        },
        {"at": "2026-07-18T18:50:40.004Z", "text": "🏁 Rezolvat de Paul Constantin. Canal arhivat."}
      ],
      "simulated": true,
      "channel_id": "ch-inc-tsk-002",
      "resolved_at": "2026-07-18T18:50:40.004Z",
      "resolved_by": "stf-029",
      "zone_name": "NIBIRU Arena"
    },
    {
      "id": "tsk-001",
      "source": "staff",
      "reporter_id": "stf-021",
      "type": "tehnic",
      "priority": "normal",
      "severity": 2,
      "description": "Nu merge lumina în cortul medical de lângă Central Stage, lucrăm cu lanterna.",
      "x": 3100,
      "y": 600,
      "zone_id": "central-stage",
      "status": "rezolvat",
      "assignees": [
        {
          "staff_id": "stf-048",
          "assigned_at": "2026-07-18T18:36:00.304Z",
          "distance_m": 117,
          "score": 7,
          "reason": "117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
          "role": "worker",
          "name": "Tudor Tudose",
          "department": "tehnic"
        }
      ],
      "required_count": 1,
      "required_skills": [],
      "concurrency": {
        "conflicted": false,
        "moves": 0,
        "lost_to": []
      },
      "escalated": false,
      "escalation_level": 0,
      "created_at": "2026-07-18T18:36:00.003Z",
      "events": [
        {
          "at": "2026-07-18T18:36:00.003Z",
          "text": "Sarcină creată (tehnic, normal, sev. 2) în Central Stage: Nu merge lumina în cortul medical de lângă Central Stage, lucrăm cu lanterna."
        },
        {
          "at": "2026-07-18T18:36:00.304Z",
          "text": "✅ Tudor Tudose (tehnic) asignat automat: 117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician"
        },
        {"at": "2026-07-18T18:44:20.005Z", "text": "🏁 Rezolvat de Tudor Tudose. Canal arhivat."}
      ],
      "simulated": true,
      "channel_id": "ch-inc-tsk-001",
      "resolved_at": "2026-07-18T18:44:20.005Z",
      "resolved_by": "stf-048",
      "zone_name": "Central Stage"
    }
  ],
  "broadcastReceipts": {
    "channel_id": "ch-broadcast",
    "messages": [
      {
        "message_id": "msg-00012",
        "author_id": "stf-001",
        "author": "Andreea Ciobanu",
        "text": "Meteo: după 23:30 vine o ploaie scurtă, cu vânt puternic. Securitatea pregătește pelerinele la porți, tehnicul verifică prelungitoarele și generatoarele din zonele deschise.",
        "created_at": "2026-07-18T18:05:00.002Z",
        "read_count": 34,
        "not_read_count": 10,
        "read": [
          {"staff_id": "stf-029", "name": "Paul Constantin", "at": "2026-07-18T18:05:25.666Z"},
          {"staff_id": "stf-003", "name": "Alexandra Stan", "at": "2026-07-18T18:05:40.003Z"},
          {"staff_id": "stf-017", "name": "Florin Gheorghe", "at": "2026-07-18T18:05:40.723Z"},
          {"staff_id": "stf-002", "name": "Bianca Radu", "at": "2026-07-18T18:05:50.003Z"},
          {"staff_id": "stf-008", "name": "Gabriel Marin", "at": "2026-07-18T18:06:00.002Z"},
          {"staff_id": "stf-013", "name": "Andrei Oprea", "at": "2026-07-18T18:06:02.917Z"},
          {"staff_id": "stf-004", "name": "Daniel Matei", "at": "2026-07-18T18:06:30.003Z"},
          {"staff_id": "stf-027", "name": "Diana Stoica", "at": "2026-07-18T18:06:31.672Z"},
          {"staff_id": "stf-023", "name": "Andreea Oprea", "at": "2026-07-18T18:07:06.615Z"},
          {"staff_id": "stf-021", "name": "Lucian Popa", "at": "2026-07-18T18:07:10.002Z"},
          {"staff_id": "stf-034", "name": "Bogdan Preda", "at": "2026-07-18T18:07:47.473Z"},
          {"staff_id": "stf-005", "name": "Simona Dobre", "at": "2026-07-18T18:08:00.003Z"},
          {"staff_id": "stf-030", "name": "Denisa Tudose", "at": "2026-07-18T18:08:34.033Z"},
          {"staff_id": "stf-006", "name": "Roxana Cojocaru", "at": "2026-07-18T18:09:26.121Z"},
          {"staff_id": "stf-045", "name": "Radu Tudose", "at": "2026-07-18T18:10:23.592Z"},
          {"staff_id": "stf-033", "name": "Simona Voicu", "at": "2026-07-18T18:11:26.316Z"},
          {"staff_id": "stf-046", "name": "Ana Gheorghe", "at": "2026-07-18T18:12:34.189Z"},
          {"staff_id": "stf-031", "name": "Marius Florea", "at": "2026-07-18T18:13:47.111Z"},
          {"staff_id": "stf-051", "name": "Bianca Moldovan", "at": "2026-07-18T18:15:04.995Z"},
          {"staff_id": "stf-047", "name": "Ioana Preda", "at": "2026-07-18T18:16:27.761Z"},
          {"staff_id": "stf-012", "name": "Bianca Rusu", "at": "2026-07-18T18:17:55.338Z"},
          {"staff_id": "stf-040", "name": "Denisa Popescu", "at": "2026-07-18T18:19:27.661Z"},
          {"staff_id": "stf-009", "name": "Marius Preda", "at": "2026-07-18T18:21:04.667Z"},
          {"staff_id": "stf-037", "name": "Teodora Stan", "at": "2026-07-18T18:22:46.300Z"},
          {"staff_id": "stf-042", "name": "Răzvan Voicu", "at": "2026-07-18T18:24:32.509Z"},
          {"staff_id": "stf-028", "name": "Paul Toma", "at": "2026-07-18T18:26:23.243Z"},
          {"staff_id": "stf-024", "name": "Vlad Lungu", "at": "2026-07-18T18:28:18.458Z"},
          {"staff_id": "stf-038", "name": "Ionuț Cojocaru", "at": "2026-07-18T18:30:18.112Z"},
          {"staff_id": "stf-039", "name": "Daniel Florea", "at": "2026-07-18T18:32:22.152Z"},
          {"staff_id": "stf-032", "name": "Raluca Dumitru", "at": "2026-07-18T18:34:30.553Z"},
          {"staff_id": "stf-036", "name": "Răzvan Sandu", "at": "2026-07-18T18:36:43.273Z"},
          {"staff_id": "stf-016", "name": "Mădălina Sandu", "at": "2026-07-18T18:39:00.276Z"},
          {"staff_id": "stf-014", "name": "Florin Stoica", "at": "2026-07-18T18:41:21.530Z"},
          {"staff_id": "stf-015", "name": "Corina Munteanu", "at": "2026-07-18T18:43:47.003Z"}
        ],
        "not_read": [
          {"staff_id": "stf-007", "name": "Tudor Nistor"},
          {"staff_id": "stf-010", "name": "Tudor Gheorghe"},
          {"staff_id": "stf-011", "name": "Adrian Neagu"},
          {"staff_id": "stf-019", "name": "Ana Cojocaru"},
          {"staff_id": "stf-020", "name": "Alina Toma"},
          {"staff_id": "stf-022", "name": "Simona Stoica"},
          {"staff_id": "stf-026", "name": "Andrei Voicu"},
          {"staff_id": "stf-041", "name": "Adrian Toma"},
          {"staff_id": "stf-048", "name": "Tudor Tudose"},
          {"staff_id": "stf-049", "name": "Tudor Popescu"}
        ]
      },
      {
        "message_id": "msg-00045",
        "author_id": "stf-003",
        "author": "Alexandra Stan",
        "text": "Schimbare de program: Delia urcă pe Central Stage la 23:45, nu la 23:30. Topic cântă până la 23:30. Spuneți-le și oamenilor care întreabă.",
        "created_at": "2026-07-18T19:12:00.003Z",
        "read_count": 19,
        "not_read_count": 25,
        "read": [
          {"staff_id": "stf-033", "name": "Simona Voicu", "at": "2026-07-18T19:12:30.083Z"},
          {"staff_id": "stf-001", "name": "Andreea Ciobanu", "at": "2026-07-18T19:12:40.003Z"},
          {"staff_id": "stf-041", "name": "Adrian Toma", "at": "2026-07-18T19:12:56.107Z"},
          {"staff_id": "stf-002", "name": "Bianca Radu", "at": "2026-07-18T19:13:10.002Z"},
          {"staff_id": "stf-009", "name": "Marius Preda", "at": "2026-07-18T19:13:30.003Z"},
          {"staff_id": "stf-027", "name": "Diana Stoica", "at": "2026-07-18T19:13:34.834Z"},
          {"staff_id": "stf-008", "name": "Gabriel Marin", "at": "2026-07-18T19:14:00.003Z"},
          {"staff_id": "stf-026", "name": "Andrei Voicu", "at": "2026-07-18T19:14:25.241Z"},
          {"staff_id": "stf-039", "name": "Daniel Florea", "at": "2026-07-18T19:15:26.665Z"},
          {"staff_id": "stf-042", "name": "Răzvan Voicu", "at": "2026-07-18T19:15:50.002Z"},
          {"staff_id": "stf-005", "name": "Simona Dobre", "at": "2026-07-18T19:16:38.617Z"},
          {"staff_id": "stf-017", "name": "Florin Gheorghe", "at": "2026-07-18T19:18:00.721Z"},
          {"staff_id": "stf-036", "name": "Răzvan Sandu", "at": "2026-07-18T19:19:32.663Z"},
          {"staff_id": "stf-023", "name": "Andreea Oprea", "at": "2026-07-18T19:21:14.188Z"},
          {"staff_id": "stf-049", "name": "Tudor Popescu", "at": "2026-07-18T19:23:05.068Z"},
          {"staff_id": "stf-022", "name": "Simona Stoica", "at": "2026-07-18T19:25:05.111Z"},
          {"staff_id": "stf-021", "name": "Lucian Popa", "at": "2026-07-18T19:25:20.003Z"},
          {"staff_id": "stf-004", "name": "Daniel Matei", "at": "2026-07-18T19:27:14.140Z"},
          {"staff_id": "stf-029", "name": "Paul Constantin", "at": "2026-07-18T19:29:32.002Z"}
        ],
        "not_read": [
          {"staff_id": "stf-006", "name": "Roxana Cojocaru"},
          {"staff_id": "stf-007", "name": "Tudor Nistor"},
          {"staff_id": "stf-010", "name": "Tudor Gheorghe"},
          {"staff_id": "stf-011", "name": "Adrian Neagu"},
          {"staff_id": "stf-012", "name": "Bianca Rusu"},
          {"staff_id": "stf-013", "name": "Andrei Oprea"},
          {"staff_id": "stf-014", "name": "Florin Stoica"},
          {"staff_id": "stf-015", "name": "Corina Munteanu"},
          {"staff_id": "stf-016", "name": "Mădălina Sandu"},
          {"staff_id": "stf-019", "name": "Ana Cojocaru"},
          {"staff_id": "stf-020", "name": "Alina Toma"},
          {"staff_id": "stf-024", "name": "Vlad Lungu"},
          {"staff_id": "stf-028", "name": "Paul Toma"},
          {"staff_id": "stf-030", "name": "Denisa Tudose"},
          {"staff_id": "stf-031", "name": "Marius Florea"},
          {"staff_id": "stf-032", "name": "Raluca Dumitru"},
          {"staff_id": "stf-034", "name": "Bogdan Preda"},
          {"staff_id": "stf-037", "name": "Teodora Stan"},
          {"staff_id": "stf-038", "name": "Ionuț Cojocaru"},
          {"staff_id": "stf-040", "name": "Denisa Popescu"},
          {"staff_id": "stf-045", "name": "Radu Tudose"},
          {"staff_id": "stf-046", "name": "Ana Gheorghe"},
          {"staff_id": "stf-047", "name": "Ioana Preda"},
          {"staff_id": "stf-048", "name": "Tudor Tudose"},
          {"staff_id": "stf-051", "name": "Bianca Moldovan"}
        ]
      },
      {
        "message_id": "msg-00092",
        "author_id": "stf-001",
        "author": "Andreea Ciobanu",
        "text": "Acces Rapid Est se închide pentru intrări de la 22:45, coada e prea mare. Trimiteți publicul spre Acces Rapid Vest. Ieșirile rămân deschise.",
        "created_at": "2026-07-18T19:33:00.003Z",
        "read_count": 7,
        "not_read_count": 37,
        "read": [
          {"staff_id": "stf-003", "name": "Alexandra Stan", "at": "2026-07-18T19:33:40.002Z"},
          {"staff_id": "stf-002", "name": "Bianca Radu", "at": "2026-07-18T19:33:50.004Z"},
          {"staff_id": "stf-010", "name": "Tudor Gheorghe", "at": "2026-07-18T19:34:05.003Z"},
          {"staff_id": "stf-011", "name": "Adrian Neagu", "at": "2026-07-18T19:34:15.003Z"},
          {"staff_id": "stf-005", "name": "Simona Dobre", "at": "2026-07-18T19:34:45.003Z"},
          {"staff_id": "stf-004", "name": "Daniel Matei", "at": "2026-07-18T19:35:05.003Z"},
          {"staff_id": "stf-012", "name": "Bianca Rusu", "at": "2026-07-18T19:35:25.002Z"}
        ],
        "not_read": [
          {"staff_id": "stf-006", "name": "Roxana Cojocaru"},
          {"staff_id": "stf-007", "name": "Tudor Nistor"},
          {"staff_id": "stf-008", "name": "Gabriel Marin"},
          {"staff_id": "stf-009", "name": "Marius Preda"},
          {"staff_id": "stf-013", "name": "Andrei Oprea"},
          {"staff_id": "stf-014", "name": "Florin Stoica"},
          {"staff_id": "stf-015", "name": "Corina Munteanu"},
          {"staff_id": "stf-016", "name": "Mădălina Sandu"},
          {"staff_id": "stf-017", "name": "Florin Gheorghe"},
          {"staff_id": "stf-019", "name": "Ana Cojocaru"},
          {"staff_id": "stf-020", "name": "Alina Toma"},
          {"staff_id": "stf-021", "name": "Lucian Popa"},
          {"staff_id": "stf-022", "name": "Simona Stoica"},
          {"staff_id": "stf-023", "name": "Andreea Oprea"},
          {"staff_id": "stf-024", "name": "Vlad Lungu"},
          {"staff_id": "stf-026", "name": "Andrei Voicu"},
          {"staff_id": "stf-027", "name": "Diana Stoica"},
          {"staff_id": "stf-028", "name": "Paul Toma"},
          {"staff_id": "stf-029", "name": "Paul Constantin"},
          {"staff_id": "stf-030", "name": "Denisa Tudose"},
          {"staff_id": "stf-031", "name": "Marius Florea"},
          {"staff_id": "stf-032", "name": "Raluca Dumitru"},
          {"staff_id": "stf-033", "name": "Simona Voicu"},
          {"staff_id": "stf-034", "name": "Bogdan Preda"},
          {"staff_id": "stf-036", "name": "Răzvan Sandu"},
          {"staff_id": "stf-037", "name": "Teodora Stan"},
          {"staff_id": "stf-038", "name": "Ionuț Cojocaru"},
          {"staff_id": "stf-039", "name": "Daniel Florea"},
          {"staff_id": "stf-040", "name": "Denisa Popescu"},
          {"staff_id": "stf-041", "name": "Adrian Toma"},
          {"staff_id": "stf-042", "name": "Răzvan Voicu"},
          {"staff_id": "stf-045", "name": "Radu Tudose"},
          {"staff_id": "stf-046", "name": "Ana Gheorghe"},
          {"staff_id": "stf-047", "name": "Ioana Preda"},
          {"staff_id": "stf-048", "name": "Tudor Tudose"},
          {"staff_id": "stf-049", "name": "Tudor Popescu"},
          {"staff_id": "stf-051", "name": "Bianca Moldovan"}
        ]
      }
    ]
  },
  "routes": {
    "tsk-012": {
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[3159,513],[3123,537],[3123,567],[3141,585],[3129,723],[3123,735],[3123,759],[3120,760]],
        "distance_m": 152
      },
      "stf-022": {
        "points": [[2284,1011],[2283,1011],[2703,759],[3123,759],[3120,760]],
        "distance_m": 309
      },
      "stf-009": {
        "points": [[3248,664],[3249,711],[3123,759],[3120,760]],
        "distance_m": 63
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2961,909],[3123,759],[3120,760]],
        "distance_m": 93
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[3123,735],[3123,759],[3120,760]],
        "distance_m": 37
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2943,1083],[2973,1023],[2979,975],[3015,945],[3033,945],[3045,903],[3111,819],[3123,759],[3120,760]],
        "distance_m": 144
      }
    },
    "tsk-011": {
      "stf-042": {
        "points": [[3265,705],[3255,717],[3033,921],[3033,945],[3009,945],[2973,969],[2967,969],[2960,954]],
        "distance_m": 146
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[3141,519],[3123,555],[3129,573],[3141,585],[3129,723],[3075,831],[3075,867],[3033,927],[3033,945],[3009,945],[2973,969],[2967,969],[2960,954]],
        "distance_m": 252
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[3093,795],[3069,879],[3033,927],[3033,945],[3009,945],[2973,969],[2967,969],[2960,954]],
        "distance_m": 137
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2931,963],[2931,981],[2943,993],[2949,993],[2967,969],[2960,954]],
        "distance_m": 35
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2943,1083],[2973,1023],[2967,969],[2960,954]],
        "distance_m": 57
      }
    },
    "tsk-010": {
      "stf-017": {
        "points": [[2023,863],[1977,813],[1965,801],[1971,711],[1947,681],[1899,675],[1857,687],[1821,717],[1838,737]],
        "distance_m": 128
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[2715,549],[2535,561],[2457,639],[2307,639],[2289,663],[1863,675],[1821,717],[1838,737]],
        "distance_m": 541
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[3003,729],[2469,705],[2421,675],[1863,675],[1821,717],[1838,737]],
        "distance_m": 483
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2715,933],[2589,939],[2571,927],[2565,909],[2523,903],[2463,717],[2385,717],[2325,675],[1863,675],[1821,717],[1838,737]],
        "distance_m": 449
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2889,1113],[2853,1113],[2835,1089],[2835,1071],[2727,1059],[2703,1029],[2703,987],[2523,975],[2481,903],[2469,723],[2445,717],[1971,699],[1947,681],[1899,675],[1851,687],[1821,717],[1838,737]],
        "distance_m": 491
      }
    },
    "tsk-009": {
      "stf-020": {
        "points": [[2615,1631],[2619,1635],[2649,1575],[2649,1563],[2650,1560]],
        "distance_m": 30
      },
      "stf-019": {
        "points": [[2754,1577],[2763,1611],[2727,1635],[2685,1617],[2649,1563],[2650,1560]],
        "distance_m": 65
      },
      "stf-024": {
        "points": [[2465,1161],[2463,1149],[2481,1155],[2487,1305],[2493,1347],[2577,1425],[2601,1491],[2649,1563],[2650,1560]],
        "distance_m": 168
      },
      "stf-006": {
        "points": [[2524,1557],[2523,1557],[2649,1563],[2650,1560]],
        "distance_m": 44
      },
      "stf-002": {
        "points": [[2695,1418],[2697,1419],[2649,1563],[2650,1560]],
        "distance_m": 53
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2961,1179],[2949,1209],[2805,1233],[2787,1239],[2781,1275],[2817,1347],[2793,1365],[2691,1371],[2673,1407],[2673,1449],[2649,1563],[2650,1560]],
        "distance_m": 256
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[3159,513],[3123,537],[3123,567],[3141,585],[3129,723],[2913,969],[2883,1011],[2763,1107],[2769,1185],[2781,1197],[2781,1299],[2817,1341],[2811,1359],[2691,1371],[2679,1395],[2649,1563],[2650,1560]],
        "distance_m": 519
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[2925,951],[2889,1005],[2763,1107],[2769,1185],[2781,1197],[2781,1299],[2817,1341],[2811,1359],[2691,1371],[2673,1407],[2667,1545],[2649,1563],[2650,1560]],
        "distance_m": 406
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2763,1113],[2769,1185],[2781,1197],[2781,1299],[2817,1341],[2811,1359],[2691,1371],[2673,1407],[2673,1449],[2649,1563],[2650,1560]],
        "distance_m": 280
      }
    },
    "tsk-008": {
      "stf-049": {
        "points": [[2607,1275],[2607,1275],[2805,1071],[2835,1071],[2835,1095],[2841,1095],[2870,1076]],
        "distance_m": 128
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[3141,519],[3123,555],[3129,573],[3141,585],[3129,723],[2913,969],[2883,1011],[2835,1059],[2835,1095],[2841,1095],[2870,1076]],
        "distance_m": 314
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[2907,975],[2901,993],[2835,1059],[2835,1095],[2841,1095],[2870,1076]],
        "distance_m": 200
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2835,1059],[2835,1095],[2841,1095],[2870,1076]],
        "distance_m": 77
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2889,1113],[2853,1113],[2841,1101],[2841,1095],[2870,1076]],
        "distance_m": 45
      }
    },
    "tsk-007": {
      "stf-010": {
        "points": [[3421,1653],[3423,1653],[3357,1731],[3370,1760]],
        "distance_m": 46
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3267,525],[3369,525],[3441,579],[3477,579],[3519,687],[3543,765],[3561,801],[3555,933],[3405,1671],[3357,1731],[3370,1760]],
        "distance_m": 514
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[3123,735],[3177,1185],[3201,1311],[3267,1371],[3297,1371],[3309,1359],[3327,1365],[3351,1389],[3375,1467],[3357,1731],[3370,1760]],
        "distance_m": 416
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2931,963],[2931,981],[2985,1035],[2985,1059],[3015,1095],[3045,1179],[3201,1329],[3225,1329],[3267,1371],[3297,1371],[3309,1359],[3327,1365],[3351,1389],[3375,1467],[3357,1731],[3370,1760]],
        "distance_m": 354
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2943,1125],[3033,1185],[3249,1353],[3267,1371],[3297,1371],[3309,1359],[3327,1365],[3351,1389],[3375,1467],[3357,1731],[3370,1760]],
        "distance_m": 317
      }
    },
    "tsk-006": {
      "stf-015": {
        "points": [[2501,607],[2499,609],[2613,717],[2739,819],[2769,825],[2770,860]],
        "distance_m": 131
      },
      "stf-014": {
        "points": [[2995,962],[2997,963],[3015,945],[3033,945],[3039,879],[2907,789],[2835,795],[2799,813],[2769,825],[2770,860]],
        "distance_m": 153
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[2853,759],[2817,813],[2769,825],[2770,860]],
        "distance_m": 168
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2907,885],[2919,855],[2949,819],[2937,807],[2895,789],[2835,795],[2787,819],[2769,825],[2770,860]],
        "distance_m": 130
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2943,1083],[2955,1059],[2907,903],[2907,867],[2949,819],[2925,801],[2895,789],[2835,795],[2799,813],[2769,825],[2770,860]],
        "distance_m": 187
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[3141,519],[3123,555],[3129,573],[3141,585],[3129,723],[2853,759],[2823,807],[2769,825],[2770,860]],
        "distance_m": 282
      }
    },
    "tsk-005": {
      "stf-034": {
        "points": [[2611,606],[2613,603],[2613,567],[2577,561],[2535,561],[2457,639],[2343,639],[2319,669],[2031,669],[1989,657],[1953,639],[1950,640]],
        "distance_m": 256
      },
      "stf-005": {
        "points": [[1653,1171],[1653,1173],[1641,1161],[1641,1143],[1707,1071],[1701,837],[1809,753],[1809,723],[1905,657],[1953,639],[1950,640]],
        "distance_m": 239
      },
      "stf-021": {
        "points": [[3228,534],[3231,543],[3243,549],[3261,543],[3261,519],[3225,501],[2841,537],[2535,561],[2457,639],[2307,639],[2289,663],[2031,669],[1965,651],[1953,639],[1950,640]],
        "distance_m": 485
      },
      "stf-008": {
        "points": [[3105,664],[3117,669],[3129,723],[3057,729],[2697,711],[2583,693],[2481,669],[2031,669],[1965,651],[1953,639],[1950,640]],
        "distance_m": 426
      },
      "stf-003": {
        "points": [[2938,949],[2937,951],[2715,933],[2589,939],[2571,927],[2565,909],[2523,903],[2463,717],[2385,717],[2313,669],[2031,669],[1965,651],[1953,639],[1950,640]],
        "distance_m": 394
      },
      "stf-001": {
        "points": [[2911,1083],[2913,1083],[2889,1113],[2853,1113],[2835,1089],[2835,1071],[2727,1059],[2703,1029],[2703,987],[2523,975],[2481,903],[2469,723],[2445,717],[2019,705],[1953,639],[1950,640]],
        "distance_m": 441
      }
    }
  },
  "zones": [
    {
      "id": "arena",
      "name": "NIBIRU Arena",
      "capacity_estimate": 12000,
      "polygon": [[2340,1369],[2836,1369],[2836,1813],[2340,1813]],
      "centroid": {"x": 2588, "y": 1591}
    },
    {
      "id": "central-stage",
      "name": "Central Stage",
      "capacity_estimate": 6000,
      "polygon": [[2991,488],[3487,488],[3487,784],[3132,784],[2991,725]],
      "centroid": {"x": 3245, "y": 632}
    },
    {
      "id": "food-corner",
      "name": "Food Corner",
      "capacity_estimate": 3000,
      "polygon": [[2488,710],[3013,710],[3147,828],[3147,1243],[2947,1243],[2947,1036],[2865,1036],[2865,925],[2488,925]],
      "centroid": {"x": 2881, "y": 909}
    },
    {
      "id": "fashion-street",
      "name": "Fashion Street",
      "capacity_estimate": 1500,
      "polygon": [[2488,925],[2865,925],[2865,1036],[2488,1036]],
      "centroid": {"x": 2677, "y": 981}
    },
    {
      "id": "promenada-nord",
      "name": "Promenada Nord",
      "capacity_estimate": 2500,
      "polygon": [[2184,547],[2991,547],[2991,710],[2184,710]],
      "centroid": {"x": 2588, "y": 629}
    },
    {
      "id": "sport",
      "name": "Terenuri sport & parteneri",
      "capacity_estimate": 1500,
      "polygon": [[1962,710],[2488,710],[2488,947],[1962,947]],
      "centroid": {"x": 2225, "y": 829}
    },
    {
      "id": "berarie-parc",
      "name": "Berăria & Parc de distracții",
      "capacity_estimate": 3500,
      "polygon": [[1526,429],[2184,429],[2184,710],[1962,710],[1962,947],[1526,947]],
      "centroid": {"x": 1815, "y": 662}
    },
    {
      "id": "parcul-planetelor",
      "name": "Parcul Planetelor & Experiențe",
      "capacity_estimate": 3000,
      "polygon": [[1526,947],[2340,947],[2340,1865],[1526,1865]],
      "centroid": {"x": 1933, "y": 1406}
    },
    {
      "id": "piateta",
      "name": "Piațeta NIBIRU & Space Theatre",
      "capacity_estimate": 2500,
      "polygon": [[2340,1036],[2947,1036],[2947,1369],[2340,1369]],
      "centroid": {"x": 2644, "y": 1203}
    },
    {
      "id": "hype-acces-est",
      "name": "Hype Play & Acces Est",
      "capacity_estimate": 3000,
      "polygon": [[2836,1332],[3162,1332],[3162,1243],[3458,1243],[3458,1924],[2836,1924]],
      "centroid": {"x": 3158, "y": 1605}
    },
    {
      "id": "promenada-est",
      "name": "Promenada Est (Str. Emil Costinescu)",
      "capacity_estimate": 2000,
      "polygon": [[3147,784],[3487,784],[3487,1243],[3147,1243]],
      "centroid": {"x": 3317, "y": 1014}
    },
    {
      "id": "parcare-autobuz",
      "name": "Parcare & Stația de autobuz",
      "capacity_estimate": 2000,
      "polygon": [[0,0],[1430,0],[1430,560],[0,560]],
      "centroid": {"x": 715, "y": 280}
    }
  ],
  "pois": [
    {"id": "loc-b", "name": "NIBIRU Central Stage", "category": "venue", "x": 3209, "y": 683},
    {"id": "loc-a", "name": "NIBIRU Arena", "category": "venue", "x": 2584, "y": 1623},
    {"id": "loc-c", "name": "Berăria NIBIRU by URSUS", "category": "venue", "x": 1773, "y": 731},
    {"id": "loc-d", "name": "The Fool Stand-up Comedy", "category": "venue", "x": 2939, "y": 1302},
    {"id": "exp-i", "name": "NIBIRU Space Theatre", "category": "experience", "x": 2870, "y": 1076},
    {"id": "exp-e", "name": "Hype Play", "category": "experience", "x": 3036, "y": 1406},
    {"id": "exp-h", "name": "Roata Panoramică", "category": "experience", "x": 2011, "y": 889},
    {"id": "exp-g", "name": "Muzeul Planetelor", "category": "experience", "x": 2239, "y": 1347},
    {"id": "music-v", "name": "Piațeta NIBIRU", "category": "music_spot", "x": 2802, "y": 1127},
    {
      "id": "med-spital",
      "name": "Spital (punct medical principal)",
      "category": "facility_medical",
      "x": 1604,
      "y": 954
    },
    {
      "id": "entry-vest",
      "name": "Acces Rapid Vest (dinspre gară și parcare)",
      "category": "entrance",
      "x": 1563,
      "y": 444
    },
    {
      "id": "entry-est",
      "name": "Acces Rapid Est (Str. Henri Coandă)",
      "category": "entrance",
      "x": 3384,
      "y": 1798
    },
    {"id": "info-helpdesk", "name": "Help Desk", "category": "facility_info", "x": 3258, "y": 987},
    {"id": "mai-vest", "name": "MAI — Acces Vest", "category": "facility_info", "x": 1807, "y": 611},
    {"id": "mai-est", "name": "MAI — Acces Est", "category": "facility_info", "x": 3268, "y": 1635},
    {"id": "wc-central", "name": "Toalete — Central Stage", "category": "facility_toilet", "x": 2929, "y": 603},
    {"id": "wc-arena", "name": "Toalete — Arena", "category": "facility_toilet", "x": 2786, "y": 1489},
    {"id": "wc-berarie", "name": "Toalete — Berăria", "category": "facility_toilet", "x": 1626, "y": 718},
    {"id": "bar-central", "name": "Bar — Central Stage", "category": "facility_bar", "x": 3010, "y": 695},
    {"id": "bar-food-n", "name": "Bar — Food Corner (nord)", "category": "facility_bar", "x": 2960, "y": 954},
    {"id": "bar-berarie-e", "name": "Bar — Berăria (est)", "category": "facility_bar", "x": 1838, "y": 737},
    {"id": "bar-vip", "name": "Bar — VIP Arena", "category": "facility_bar", "x": 2750, "y": 1591},
    {"id": "bar-piateta", "name": "Bar — Piațeta (sud)", "category": "facility_bar", "x": 3039, "y": 1238},
    {
      "id": "water-central",
      "name": "Punct apă potabilă — Central Stage",
      "category": "facility_water",
      "x": 3102,
      "y": 740
    },
    {
      "id": "water-arena",
      "name": "Punct apă potabilă — Arena",
      "category": "facility_water",
      "x": 2510,
      "y": 1480
    },
    {"id": "transport-bus", "name": "Stația de autobuz", "category": "transport", "x": 1123, "y": 396},
    {"id": "food-20", "name": "KFC", "category": "food", "x": 2738, "y": 870}
  ],
  "heat": {
    "ts": "2026-08-15T22:30",
    "simulated": true,
    "note": "Densitate de aglomerare SIMULATĂ (snapshot de camere, celule de 5 × 5 m). Nu sunt date reale; Beacon doar estimează densitatea mulțimii.",
    "scale": [
      {"id": "lime", "label": "liber", "color": "#bef264", "upTo": 1},
      {"id": "verde", "label": "aerisit", "color": "#4ade80", "upTo": 2},
      {"id": "galben", "label": "plin", "color": "#facc15", "upTo": 3.5},
      {"id": "portocaliu", "label": "de monitorizat", "color": "#f97316", "upTo": 5},
      {"id": "rosu", "label": "risc de aglomerare", "color": "#dc2626", "upTo": null}
    ],
    "alert": 5,
    "watch": 3.5,
    "people": 81277,
    "covered_m2": 94115,
    "hotspot_limit": 2.5,
    "hotspots": [
      {"x": 3114, "y": 726, "max": 6.2, "cells": 178},
      {"x": 1945, "y": 558, "max": 3.3, "cells": 21},
      {"x": 2389, "y": 1291, "max": 3.2, "cells": 35},
      {"x": 2537, "y": 1646, "max": 3.2, "cells": 37},
      {"x": 1794, "y": 751, "max": 3.1, "cells": 33},
      {"x": 2769, "y": 1540, "max": 3.1, "cells": 13},
      {"x": 3051, "y": 1172, "max": 3.1, "cells": 16},
      {"x": 3173, "y": 1642, "max": 3, "cells": 14},
      {"x": 2713, "y": 927, "max": 2.9, "cells": 21}
    ]
  },
  "assistant": {
    "suggestions": {
      "employee": [
        "Ce sarcini am?", "Am mesaje necitite?", "Am rezolvat sarcina", "Intru în pauză",
        "Raportează: cineva a leșinat lângă mine"
      ],
      "coordinator": [
        "Ce sarcini active avem?", "Cine e liber la Medical lângă Arena?", "Raportează: toaletă înfundată la Food Corner",
        "Ce e în coadă?", "Raportul de noapte, pe scurt"
      ]
    },
    "unavailable": "Asistentul AI nu e disponibil",
    "unavailableNotice": "Asistentul nu e pornit pe server: lipsește cheia ANTHROPIC_API_KEY. Restul aplicației merge normal.",
    "serverReplyWhenOff": "Asistentul AI nu e disponibil (lipsește ANTHROPIC_API_KEY pe server).",
    "copy": {
      "introTitle": "Cu ce te pot ajuta, {firstName}?",
      "introSubtitle": "Verifică sarcini, colegi sau mesaje și raportează un incident.",
      "placeholder": "Întreabă sau cere ceva…",
      "timeout": "Asistentul a răspuns prea greu. Încearcă din nou.",
      "newConversation": "Conversație nouă",
      "openAction": "Deschide"
    },
    "sample": {
      "mock": true,
      "note": "Conversație scrisă de mână (MOCK), în stilul asistentului din apps/server/src/staff/assistant.ts: aceleași instrumente și aceeași formă a acțiunilor {tool, ok, summary, task_id?, channel_id?}. Doar acțiunile de scriere apar ca chitanțe. Mesajul trimis în al doilea schimb există în messages[ch-inc-tsk-012] (msg-00132).",
      "staff_id": "stf-021",
      "session_id": "mob-stf-021-mrqrq2qr",
      "turns": [
        {"id": "u1784403420003", "role": "me", "text": "Ce sarcini am?", "at": "2026-07-18T19:37:00.003Z"},
        {
          "id": "a1784403426003",
          "role": "ai",
          "at": "2026-07-18T19:37:06.003Z",
          "tool_calls": [
            {
              "name": "my_status",
              "input": {}
            }
          ],
          "text": "Ai o sarcină activă, urgentă: tsk-012 · Medical, „Leșin lângă scenă” la Central Stage (sev. 3). Ești la 152 m pe jos.\nCu tine: Simona Stoica (medical, 309 m) și Marius Preda (securitate, 63 m). Coordonează Alexandra Stan.",
          "actions": []
        },
        {
          "id": "u1784403436003",
          "role": "me",
          "text": "Scrie pe canalul sarcinii: am defibrilatorul la mine, ajung imediat",
          "at": "2026-07-18T19:37:16.003Z"
        },
        {
          "id": "a1784403446003",
          "role": "ai",
          "at": "2026-07-18T19:37:26.003Z",
          "tool_calls": [
            {
              "name": "send_message",
              "input": {"channel": "tsk-012", "text": "Am defibrilatorul la mine, ajung imediat."}
            }
          ],
          "text": "Gata, am scris pe canalul tsk-012: „Am defibrilatorul la mine, ajung imediat.”",
          "actions": [
            {
              "tool": "send_message",
              "ok": true,
              "summary": "Mesaj trimis în 🚨 tsk-012 · medical · Central Stage",
              "channel_id": "ch-inc-tsk-012"
            }
          ]
        }
      ]
    }
  },
  "nightReport": {
    "note": "Raport de final de noapte (date MOCK / simulate).",
    "generated_at": "2026-07-18T19:39:40.061Z",
    "totals": {
      "tasks": 12,
      "resolved": 4,
      "unresolved": 8,
      "escalated": 3,
      "conflicted": 0,
      "concurrency_moves": 0,
      "avg_time_to_assign_s": 0,
      "avg_time_to_resolve_s": 493
    },
    "by_department": {
      "tehnic": {
        "total": 2,
        "resolved": 1,
        "open": 1,
        "urgent": 0,
        "escalated": 0,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 500
      },
      "curatenie": {
        "total": 2,
        "resolved": 1,
        "open": 1,
        "urgent": 0,
        "escalated": 1,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 560
      },
      "bar_logistica": {
        "total": 2,
        "resolved": 1,
        "open": 1,
        "urgent": 0,
        "escalated": 0,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 460
      },
      "securitate": {
        "total": 4,
        "resolved": 1,
        "open": 3,
        "urgent": 1,
        "escalated": 1,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 450
      },
      "medical": {
        "total": 2,
        "resolved": 0,
        "open": 2,
        "urgent": 2,
        "escalated": 1,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": null
      }
    },
    "by_zone": {
      "central-stage": {
        "total": 2,
        "resolved": 1,
        "open": 1,
        "urgent": 1,
        "escalated": 0,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 500
      },
      "arena": {
        "total": 2,
        "resolved": 1,
        "open": 1,
        "urgent": 1,
        "escalated": 1,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 560
      },
      "berarie-parc": {
        "total": 3,
        "resolved": 1,
        "open": 2,
        "urgent": 0,
        "escalated": 1,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 460
      },
      "food-corner": {
        "total": 3,
        "resolved": 1,
        "open": 2,
        "urgent": 1,
        "escalated": 1,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": 450
      },
      "hype-acces-est": {
        "total": 1,
        "resolved": 0,
        "open": 1,
        "urgent": 0,
        "escalated": 0,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": null
      },
      "piateta": {
        "total": 1,
        "resolved": 0,
        "open": 1,
        "urgent": 0,
        "escalated": 0,
        "concurrency_moves": 0,
        "avg_time_to_assign_s": 0,
        "avg_time_to_resolve_s": null
      }
    },
    "unresolved": [
      {
        "task_id": "tsk-005",
        "type": "curatenie",
        "zone": "Berăria & Parc de distracții",
        "priority": "normal",
        "status": "asignat",
        "escalated": true
      },
      {
        "task_id": "tsk-006",
        "type": "copil_pierdut",
        "zone": "Food Corner",
        "priority": "urgent",
        "status": "asignat",
        "escalated": true
      },
      {
        "task_id": "tsk-007",
        "type": "aglomeratie",
        "zone": "Hype Play & Acces Est",
        "priority": "normal",
        "status": "asignat",
        "escalated": false
      },
      {
        "task_id": "tsk-008",
        "type": "tehnic",
        "zone": "Piațeta NIBIRU & Space Theatre",
        "priority": "normal",
        "status": "asignat",
        "escalated": false
      },
      {
        "task_id": "tsk-009",
        "type": "medical",
        "zone": "NIBIRU Arena",
        "priority": "urgent",
        "status": "asignat",
        "escalated": true
      },
      {
        "task_id": "tsk-010",
        "type": "securitate",
        "zone": "Berăria & Parc de distracții",
        "priority": "normal",
        "status": "asignat",
        "escalated": false
      },
      {
        "task_id": "tsk-011",
        "type": "bar_logistica",
        "zone": "Food Corner",
        "priority": "normal",
        "status": "asignat",
        "escalated": false
      },
      {
        "task_id": "tsk-012",
        "type": "medical",
        "zone": "Central Stage",
        "priority": "urgent",
        "status": "asignat",
        "escalated": false
      }
    ],
    "tasks": [
      {
        "task_id": "tsk-001",
        "incident_id": null,
        "type": "tehnic",
        "department": "tehnic",
        "zone_id": "central-stage",
        "zone": "Central Stage",
        "priority": "normal",
        "severity": 2,
        "status": "rezolvat",
        "channel_id": "ch-inc-tsk-001",
        "channel_archived": true,
        "assignees": [
          {
            "staff_id": "stf-048",
            "assigned_at": "2026-07-18T18:36:00.304Z",
            "distance_m": 117,
            "score": 7,
            "reason": "117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
            "role": "worker",
            "name": "Tudor Tudose"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": 500,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T18:36:00.003Z",
            "text": "Sarcină creată (tehnic, normal, sev. 2) în Central Stage: Nu merge lumina în cortul medical de lângă Central Stage, lucrăm cu lanterna."
          },
          {
            "at": "2026-07-18T18:36:00.304Z",
            "text": "✅ Tudor Tudose (tehnic) asignat automat: 117 m pe jos · 0 sarcini active · aceeași zonă · skill electrician"
          },
          {"at": "2026-07-18T18:44:20.005Z", "text": "🏁 Rezolvat de Tudor Tudose. Canal arhivat."}
        ]
      },
      {
        "task_id": "tsk-002",
        "incident_id": null,
        "type": "toaleta",
        "department": "curatenie",
        "zone_id": "arena",
        "zone": "NIBIRU Arena",
        "priority": "normal",
        "severity": 2,
        "status": "rezolvat",
        "channel_id": "ch-inc-tsk-002",
        "channel_archived": true,
        "assignees": [
          {
            "staff_id": "stf-029",
            "assigned_at": "2026-07-18T18:41:20.305Z",
            "distance_m": 191,
            "score": 131,
            "reason": "191 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Paul Constantin"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": 560,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T18:41:20.004Z",
            "text": "Sarcină creată (toaleta, normal, sev. 2) în NIBIRU Arena: O cabină de la toaletele Arenei e înfundată, curge apă pe jos."
          },
          {
            "at": "2026-07-18T18:41:20.305Z",
            "text": "✅ Paul Constantin (curatenie) asignat automat: 191 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {"at": "2026-07-18T18:50:40.004Z", "text": "🏁 Rezolvat de Paul Constantin. Canal arhivat."}
        ]
      },
      {
        "task_id": "tsk-003",
        "incident_id": null,
        "type": "bar_logistica",
        "department": "bar_logistica",
        "zone_id": "berarie-parc",
        "zone": "Berăria & Parc de distracții",
        "priority": "normal",
        "severity": 2,
        "status": "rezolvat",
        "channel_id": "ch-inc-tsk-003",
        "channel_archived": true,
        "assignees": [
          {
            "staff_id": "stf-037",
            "assigned_at": "2026-07-18T19:02:10.304Z",
            "distance_m": 50,
            "score": -10,
            "reason": "50 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Teodora Stan"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": 460,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:02:10.003Z",
            "text": "Sarcină creată (bar_logistica, normal, sev. 2) în Berăria & Parc de distracții: Barul Berăria (est) a rămas fără pahare reutilizabile, coada crește."
          },
          {
            "at": "2026-07-18T19:02:10.304Z",
            "text": "✅ Teodora Stan (bar_logistica) asignat automat: 50 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {"at": "2026-07-18T19:09:50.004Z", "text": "🏁 Rezolvat de Teodora Stan. Canal arhivat."}
        ]
      },
      {
        "task_id": "tsk-004",
        "incident_id": null,
        "type": "securitate",
        "department": "securitate",
        "zone_id": "food-corner",
        "zone": "Food Corner",
        "priority": "normal",
        "severity": 2,
        "status": "rezolvat",
        "channel_id": "ch-inc-tsk-004",
        "channel_archived": true,
        "assignees": [
          {
            "staff_id": "stf-015",
            "assigned_at": "2026-07-18T19:05:30.304Z",
            "distance_m": 79,
            "score": 79,
            "reason": "79 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Corina Munteanu"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": 450,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:05:30.003Z",
            "text": "Sarcină creată (securitate, normal, sev. 2) în Food Corner: Doi tineri se împing la coada de la Shaormeria Băneasa, gata să se ia la bătaie."
          },
          {
            "at": "2026-07-18T19:05:30.304Z",
            "text": "✅ Corina Munteanu (securitate) asignat automat: 79 m pe jos · 0 sarcini active"
          },
          {"at": "2026-07-18T19:13:00.004Z", "text": "🏁 Rezolvat de Corina Munteanu. Canal arhivat."}
        ]
      },
      {
        "task_id": "tsk-005",
        "incident_id": null,
        "type": "curatenie",
        "department": "curatenie",
        "zone_id": "berarie-parc",
        "zone": "Berăria & Parc de distracții",
        "priority": "normal",
        "severity": 2,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-005",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-034",
            "assigned_at": "2026-07-18T19:22:00.304Z",
            "distance_m": 256,
            "score": 256,
            "reason": "256 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Bogdan Preda"
          },
          {
            "staff_id": "stf-005",
            "assigned_at": "2026-07-18T19:32:13.746Z",
            "distance_m": null,
            "score": null,
            "reason": "escaladare",
            "role": "coordinator",
            "name": "Simona Dobre"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": true,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:22:00.003Z",
            "text": "Sarcină creată (curatenie, normal, sev. 2) în Berăria & Parc de distracții: Pahare sparte și bere vărsată pe aleea dintre Berărie și Parcul de distracții, alunecă lumea."
          },
          {
            "at": "2026-07-18T19:22:00.304Z",
            "text": "✅ Bogdan Preda (curatenie) asignat automat: 256 m pe jos · 0 sarcini active"
          },
          {"at": "2026-07-18T19:32:13.746Z", "text": "🎧 Coordonator Simona Dobre adăugat și notificat: escaladare"},
          {
            "at": "2026-07-18T19:32:13.746Z",
            "text": "⚠️ ESCALADAT: nerezolvat după 10 min. Simona Dobre preia urmărirea."
          }
        ]
      },
      {
        "task_id": "tsk-006",
        "incident_id": null,
        "type": "copil_pierdut",
        "department": "securitate",
        "zone_id": "food-corner",
        "zone": "Food Corner",
        "priority": "urgent",
        "severity": 3,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-006",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-015",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": 131,
            "score": 81,
            "reason": "131 m pe jos · 0 sarcini active · skill comunicare_copii",
            "role": "worker",
            "name": "Corina Munteanu"
          },
          {
            "staff_id": "stf-014",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": 153,
            "score": 93,
            "reason": "153 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Florin Stoica"
          },
          {
            "staff_id": "stf-008",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": 168,
            "score": 168,
            "reason": "168 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Gabriel Marin"
          },
          {
            "staff_id": "stf-003",
            "assigned_at": "2026-07-18T19:31:00.304Z",
            "distance_m": null,
            "score": null,
            "reason": "sarcină urgentă în zona lui",
            "role": "coordinator",
            "name": "Alexandra Stan"
          },
          {
            "staff_id": "stf-001",
            "assigned_at": "2026-07-18T19:36:14.223Z",
            "distance_m": null,
            "score": null,
            "reason": "escaladare",
            "role": "coordinator",
            "name": "Andreea Ciobanu"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": true,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:31:00.003Z",
            "text": "Sarcină creată (copil_pierdut, urgent, sev. 3) în Food Corner: Fetiță de 6 ani, Sofia, rochiță galbenă cu buline, s-a pierdut de mama ei lângă KFC."
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "📢 Notificate canalele: ch-zone-food-corner, ch-zone-central-stage, ch-zone-promenada-nord, ch-zone-sport, ch-zone-piateta, ch-zone-hype-acces-est, ch-zone-promenada-est, ch-zone-fashion-street, ch-dept-securitate"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "✅ Corina Munteanu (securitate) asignat automat: 131 m pe jos · 0 sarcini active · skill comunicare_copii"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "✅ Florin Stoica (securitate) asignat automat: 153 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "✅ Gabriel Marin (securitate) asignat automat: 168 m pe jos · 0 sarcini active"
          },
          {
            "at": "2026-07-18T19:31:00.304Z",
            "text": "🎧 Coordonator Alexandra Stan adăugat și notificat: sarcină urgentă în zona lui"
          },
          {"at": "2026-07-18T19:36:14.223Z", "text": "🎧 Coordonator Andreea Ciobanu adăugat și notificat: escaladare"},
          {
            "at": "2026-07-18T19:36:14.223Z",
            "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea."
          }
        ]
      },
      {
        "task_id": "tsk-007",
        "incident_id": null,
        "type": "aglomeratie",
        "department": "securitate",
        "zone_id": "hype-acces-est",
        "zone": "Hype Play & Acces Est",
        "priority": "normal",
        "severity": 2,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-007",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-010",
            "assigned_at": "2026-07-18T19:31:30.305Z",
            "distance_m": 46,
            "score": -14,
            "reason": "46 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Tudor Gheorghe"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:31:30.004Z",
            "text": "Sarcină creată (aglomeratie, normal, sev. 2) în Hype Play & Acces Est: Coadă foarte mare la Acces Rapid Est, oamenii se împing la turnicheți (alertă de la camere)."
          },
          {
            "at": "2026-07-18T19:31:30.305Z",
            "text": "✅ Tudor Gheorghe (securitate) asignat automat: 46 m pe jos · 0 sarcini active · aceeași zonă"
          }
        ]
      },
      {
        "task_id": "tsk-008",
        "incident_id": null,
        "type": "tehnic",
        "department": "tehnic",
        "zone_id": "piateta",
        "zone": "Piațeta NIBIRU & Space Theatre",
        "priority": "normal",
        "severity": 2,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-008",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-049",
            "assigned_at": "2026-07-18T19:32:40.303Z",
            "distance_m": 128,
            "score": 18,
            "reason": "128 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
            "role": "worker",
            "name": "Tudor Popescu"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:32:40.002Z",
            "text": "Sarcină creată (tehnic, normal, sev. 2) în Piațeta NIBIRU & Space Theatre: Laserul principal de la Space Theatre nu pornește, show-ul începe la 23:00."
          },
          {
            "at": "2026-07-18T19:32:40.303Z",
            "text": "✅ Tudor Popescu (tehnic) asignat automat: 128 m pe jos · 0 sarcini active · aceeași zonă · skill electrician"
          }
        ]
      },
      {
        "task_id": "tsk-009",
        "incident_id": null,
        "type": "medical",
        "department": "medical",
        "zone_id": "arena",
        "zone": "NIBIRU Arena",
        "priority": "urgent",
        "severity": 3,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-009",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-020",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 30,
            "score": -80,
            "reason": "30 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
            "role": "worker",
            "name": "Alina Toma"
          },
          {
            "staff_id": "stf-019",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 65,
            "score": -45,
            "reason": "65 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
            "role": "worker",
            "name": "Ana Cojocaru"
          },
          {
            "staff_id": "stf-024",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 168,
            "score": 118,
            "reason": "168 m pe jos · 0 sarcini active · skill prim_ajutor",
            "role": "worker",
            "name": "Vlad Lungu"
          },
          {
            "staff_id": "stf-006",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": 44,
            "score": -16,
            "reason": "extra securitate · 44 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Roxana Cojocaru"
          },
          {
            "staff_id": "stf-002",
            "assigned_at": "2026-07-18T19:34:10.303Z",
            "distance_m": null,
            "score": null,
            "reason": "sarcină urgentă în zona lui",
            "role": "coordinator",
            "name": "Bianca Radu"
          },
          {
            "staff_id": "stf-001",
            "assigned_at": "2026-07-18T19:39:25.198Z",
            "distance_m": null,
            "score": null,
            "reason": "escaladare",
            "role": "coordinator",
            "name": "Andreea Ciobanu"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": true,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:34:10.002Z",
            "text": "Sarcină creată (medical, urgent, sev. 3) în NIBIRU Arena: Bărbat căzut pe scările din tribuna Arenei, lovitură la cap, e conștient dar confuz."
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Alina Toma (medical) asignat automat: 30 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Ana Cojocaru (medical) asignat automat: 65 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Vlad Lungu (medical) asignat automat: 168 m pe jos · 0 sarcini active · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "✅ Roxana Cojocaru (securitate) asignat automat: extra securitate · 44 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {
            "at": "2026-07-18T19:34:10.303Z",
            "text": "🎧 Coordonator Bianca Radu adăugat și notificat: sarcină urgentă în zona lui"
          },
          {"at": "2026-07-18T19:39:25.198Z", "text": "🎧 Coordonator Andreea Ciobanu adăugat și notificat: escaladare"},
          {
            "at": "2026-07-18T19:39:25.198Z",
            "text": "⚠️ ESCALADAT: nerezolvat după 5 min. Andreea Ciobanu preia urmărirea."
          }
        ]
      },
      {
        "task_id": "tsk-010",
        "incident_id": null,
        "type": "securitate",
        "department": "securitate",
        "zone_id": "berarie-parc",
        "zone": "Berăria & Parc de distracții",
        "priority": "normal",
        "severity": 2,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-010",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-017",
            "assigned_at": "2026-07-18T19:34:40.304Z",
            "distance_m": 128,
            "score": 128,
            "reason": "128 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Florin Gheorghe"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:34:40.003Z",
            "text": "Sarcină creată (securitate, normal, sev. 2) în Berăria & Parc de distracții: Un bărbat agresiv la barul Berăriei refuză să plece și se ia de barmani."
          },
          {
            "at": "2026-07-18T19:34:40.304Z",
            "text": "✅ Florin Gheorghe (securitate) asignat automat: 128 m pe jos · 0 sarcini active"
          }
        ]
      },
      {
        "task_id": "tsk-011",
        "incident_id": null,
        "type": "bar_logistica",
        "department": "bar_logistica",
        "zone_id": "food-corner",
        "zone": "Food Corner",
        "priority": "normal",
        "severity": 1,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-011",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-042",
            "assigned_at": "2026-07-18T19:35:10.304Z",
            "distance_m": 146,
            "score": 146,
            "reason": "146 m pe jos · 0 sarcini active",
            "role": "worker",
            "name": "Răzvan Voicu"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:35:10.003Z",
            "text": "Sarcină creată (bar_logistica, normal, sev. 1) în Food Corner: Barul Food Corner (nord) a rămas fără gheață și apă plată."
          },
          {
            "at": "2026-07-18T19:35:10.304Z",
            "text": "✅ Răzvan Voicu (bar_logistica) asignat automat: 146 m pe jos · 0 sarcini active"
          }
        ]
      },
      {
        "task_id": "tsk-012",
        "incident_id": null,
        "type": "medical",
        "department": "medical",
        "zone_id": "central-stage",
        "zone": "Central Stage",
        "priority": "urgent",
        "severity": 3,
        "status": "asignat",
        "channel_id": "ch-inc-tsk-012",
        "channel_archived": false,
        "assignees": [
          {
            "staff_id": "stf-021",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": 152,
            "score": 42,
            "reason": "152 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor",
            "role": "worker",
            "name": "Lucian Popa"
          },
          {
            "staff_id": "stf-022",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": 309,
            "score": 259,
            "reason": "309 m pe jos · 0 sarcini active · skill prim_ajutor",
            "role": "worker",
            "name": "Simona Stoica"
          },
          {
            "staff_id": "stf-009",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": 63,
            "score": 3,
            "reason": "extra securitate · 63 m pe jos · 0 sarcini active · aceeași zonă",
            "role": "worker",
            "name": "Marius Preda"
          },
          {
            "staff_id": "stf-003",
            "assigned_at": "2026-07-18T19:36:20.304Z",
            "distance_m": null,
            "score": null,
            "reason": "sarcină urgentă în zona lui",
            "role": "coordinator",
            "name": "Alexandra Stan"
          }
        ],
        "time_to_assign_s": 0,
        "time_to_resolve_s": null,
        "concurrency_moves": 0,
        "conflicted": false,
        "escalated": false,
        "from_queue": false,
        "timeline": [
          {
            "at": "2026-07-18T19:36:20.003Z",
            "text": "Sarcină creată (medical, urgent, sev. 3) în Central Stage: Leșin lângă scenă"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "✅ Lucian Popa (medical) asignat automat: 152 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "✅ Simona Stoica (medical) asignat automat: 309 m pe jos · 0 sarcini active · skill prim_ajutor"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "✅ Marius Preda (securitate) asignat automat: extra securitate · 63 m pe jos · 0 sarcini active · aceeași zonă"
          },
          {
            "at": "2026-07-18T19:36:20.304Z",
            "text": "🎧 Coordonator Alexandra Stan adăugat și notificat: sarcină urgentă în zona lui"
          },
          {"at": "2026-07-18T19:36:20.304Z", "text": "ℹ️ Echipă incompletă: 3 oameni disponibili."}
        ]
      }
    ]
  },
  "departmentStats": [
    {
      "id": "securitate",
      "name": "Securitate",
      "icon": "🛡️",
      "description": "Pază, control acces, gestionarea mulțimii, copii pierduți, intervenții la conflicte.",
      "default_skills": ["stingator", "gestionare_multimi", "comunicare_radio"],
      "total": 13,
      "on_shift": 12,
      "available": 4
    },
    {
      "id": "medical",
      "name": "Medical",
      "icon": "🩺",
      "description": "Prim ajutor, echipaje mobile, legătura cu punctul medical principal (Spital).",
      "default_skills": ["prim_ajutor", "defibrilator"],
      "total": 7,
      "on_shift": 6,
      "available": 0
    },
    {
      "id": "curatenie",
      "name": "Curățenie",
      "icon": "🧹",
      "description": "Toalete, deșeuri, curățenie pe alei și în zonele de mâncare.",
      "default_skills": ["curatenie_sanitare", "gestionare_deseuri"],
      "total": 10,
      "on_shift": 9,
      "available": 7
    },
    {
      "id": "bar_logistica",
      "name": "Bar/Logistică",
      "icon": "🍹",
      "description": "Aprovizionare baruri, apă, transport marfă, stocuri.",
      "default_skills": ["stoc_bar", "transport_marfa"],
      "total": 9,
      "on_shift": 7,
      "available": 5
    },
    {
      "id": "tehnic",
      "name": "Tehnic",
      "icon": "🔧",
      "description": "Electricitate, sunet, lumini, rețea, generatoare.",
      "default_skills": ["electrician", "sunet", "lumini"],
      "total": 7,
      "on_shift": 6,
      "available": 4
    },
    {
      "id": "coordonare",
      "name": "Coordonare",
      "icon": "🎧",
      "description": "Coordonatori de zonă și coordonatorul șef. Primesc escaladările și scriu pe canalul de anunțuri.",
      "default_skills": ["comunicare_radio", "gestionare_criza", "prim_ajutor"],
      "total": 5,
      "on_shift": 5,
      "available": 5
    }
  ],
  "otherChannelMessages": {
    "note": "Mesajele canalelor în care niciuna dintre identitățile demo nu e membră (incidentele altor echipe, celelalte departamente). Metadatele lor sunt în ops.channels. Separate de messages ca să nu apară în listele de canale.",
    "messages": {
      "ch-dept-curatenie": [],
      "ch-dept-bar_logistica": [],
      "ch-dept-tehnic": [],
      "ch-inc-tsk-002": [
        {
          "id": "msg-00023",
          "channel_id": "ch-inc-tsk-002",
          "author_id": "system",
          "text": "Sarcină creată (toaleta, normal, sev. 2) în NIBIRU Arena: O cabină de la toaletele Arenei e înfundată, curge apă pe jos.",
          "created_at": "2026-07-18T18:41:20.004Z",
          "kind": "system",
          "read_by": {"stf-029": "2026-07-18T18:42:00.005Z"}
        },
        {
          "id": "msg-00024",
          "channel_id": "ch-inc-tsk-002",
          "author_id": "system",
          "text": "✅ Paul Constantin (curatenie) asignat automat: 191 m pe jos · 0 sarcini active · aceeași zonă",
          "created_at": "2026-07-18T18:41:20.305Z",
          "kind": "system",
          "read_by": {"stf-029": "2026-07-18T18:42:00.005Z"}
        },
        {
          "id": "msg-00025",
          "channel_id": "ch-inc-tsk-002",
          "author_id": "stf-029",
          "text": "Pornesc spre locul incidentului.",
          "created_at": "2026-07-18T18:42:00.007Z",
          "kind": "text",
          "read_by": {"stf-029": "2026-07-18T18:42:00.007Z"}
        },
        {
          "id": "msg-00029",
          "channel_id": "ch-inc-tsk-002",
          "author_id": "stf-029",
          "text": "Am ajuns la fața locului.",
          "created_at": "2026-07-18T18:45:30.009Z",
          "kind": "text",
          "read_by": {"stf-029": "2026-07-18T18:45:30.009Z"}
        },
        {
          "id": "msg-00032",
          "channel_id": "ch-inc-tsk-002",
          "author_id": "stf-029",
          "text": "Am desfundat-o, am pus semnul de pardoseală udă și hârtie nouă.",
          "created_at": "2026-07-18T18:50:10.005Z",
          "kind": "text",
          "read_by": {"stf-029": "2026-07-18T18:50:10.005Z"}
        },
        {
          "id": "msg-00033",
          "channel_id": "ch-inc-tsk-002",
          "author_id": "system",
          "text": "🏁 Rezolvat de Paul Constantin. Canal arhivat.",
          "created_at": "2026-07-18T18:50:40.004Z",
          "kind": "system",
          "read_by": {}
        }
      ],
      "ch-inc-tsk-003": [
        {
          "id": "msg-00036",
          "channel_id": "ch-inc-tsk-003",
          "author_id": "system",
          "text": "Sarcină creată (bar_logistica, normal, sev. 2) în Berăria & Parc de distracții: Barul Berăria (est) a rămas fără pahare reutilizabile, coada crește.",
          "created_at": "2026-07-18T19:02:10.003Z",
          "kind": "system",
          "read_by": {"stf-037": "2026-07-18T19:02:40.005Z"}
        },
        {
          "id": "msg-00037",
          "channel_id": "ch-inc-tsk-003",
          "author_id": "system",
          "text": "✅ Teodora Stan (bar_logistica) asignat automat: 50 m pe jos · 0 sarcini active · aceeași zonă",
          "created_at": "2026-07-18T19:02:10.304Z",
          "kind": "system",
          "read_by": {"stf-037": "2026-07-18T19:02:40.005Z"}
        },
        {
          "id": "msg-00038",
          "channel_id": "ch-inc-tsk-003",
          "author_id": "stf-037",
          "text": "Pornesc spre locul incidentului.",
          "created_at": "2026-07-18T19:02:40.007Z",
          "kind": "text",
          "read_by": {"stf-037": "2026-07-18T19:02:40.007Z"}
        },
        {
          "id": "msg-00043",
          "channel_id": "ch-inc-tsk-003",
          "author_id": "stf-037",
          "text": "Am adus două lăzi de pahare de la depozit. Mai aduc una la 23:00.",
          "created_at": "2026-07-18T19:09:00.012Z",
          "kind": "text",
          "read_by": {"stf-037": "2026-07-18T19:09:00.012Z"}
        },
        {
          "id": "msg-00044",
          "channel_id": "ch-inc-tsk-003",
          "author_id": "system",
          "text": "🏁 Rezolvat de Teodora Stan. Canal arhivat.",
          "created_at": "2026-07-18T19:09:50.004Z",
          "kind": "system",
          "read_by": {}
        }
      ],
      "ch-inc-tsk-005": [
        {
          "id": "msg-00053",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "system",
          "text": "Sarcină creată (curatenie, normal, sev. 2) în Berăria & Parc de distracții: Pahare sparte și bere vărsată pe aleea dintre Berărie și Parcul de distracții, alunecă lumea.",
          "created_at": "2026-07-18T19:22:00.003Z",
          "kind": "system",
          "read_by": {"stf-034": "2026-07-18T19:22:40.004Z", "stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00054",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "system",
          "text": "✅ Bogdan Preda (curatenie) asignat automat: 256 m pe jos · 0 sarcini active",
          "created_at": "2026-07-18T19:22:00.304Z",
          "kind": "system",
          "read_by": {"stf-034": "2026-07-18T19:22:40.004Z", "stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00055",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "stf-034",
          "text": "Pornesc spre locul incidentului.",
          "created_at": "2026-07-18T19:22:40.006Z",
          "kind": "text",
          "read_by": {"stf-034": "2026-07-18T19:22:40.006Z", "stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00059",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "stf-034",
          "text": "Am ajuns la fața locului.",
          "created_at": "2026-07-18T19:27:30.006Z",
          "kind": "text",
          "read_by": {"stf-034": "2026-07-18T19:27:30.006Z", "stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00061",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "stf-034",
          "text": "Sunt multe cioburi și bere pe jos. Am nevoie de încă un sac și de mop.",
          "created_at": "2026-07-18T19:29:40.006Z",
          "kind": "text",
          "read_by": {"stf-034": "2026-07-18T19:29:40.006Z", "stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00083",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "system",
          "text": "🎧 Coordonator Simona Dobre adăugat și notificat: escaladare",
          "created_at": "2026-07-18T19:32:13.746Z",
          "kind": "system",
          "read_by": {"stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00084",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "system",
          "text": "⚠️ ESCALADAT: nerezolvat după 10 min. Simona Dobre preia urmărirea.",
          "created_at": "2026-07-18T19:32:13.746Z",
          "kind": "system",
          "read_by": {"stf-005": "2026-07-18T19:32:50.003Z"}
        },
        {
          "id": "msg-00090",
          "channel_id": "ch-inc-tsk-005",
          "author_id": "stf-005",
          "text": "Trimit încă un om cu mopul de la Berărie.",
          "created_at": "2026-07-18T19:32:50.005Z",
          "kind": "text",
          "read_by": {"stf-005": "2026-07-18T19:32:50.005Z"}
        }
      ],
      "ch-inc-tsk-007": [
        {
          "id": "msg-00079",
          "channel_id": "ch-inc-tsk-007",
          "author_id": "system",
          "text": "Sarcină creată (aglomeratie, normal, sev. 2) în Hype Play & Acces Est: Coadă foarte mare la Acces Rapid Est, oamenii se împing la turnicheți (alertă de la camere).",
          "created_at": "2026-07-18T19:31:30.004Z",
          "kind": "system",
          "read_by": {"stf-010": "2026-07-18T19:32:25.007Z", "stf-002": "2026-07-18T19:33:20.003Z"}
        },
        {
          "id": "msg-00080",
          "channel_id": "ch-inc-tsk-007",
          "author_id": "system",
          "text": "✅ Tudor Gheorghe (securitate) asignat automat: 46 m pe jos · 0 sarcini active · aceeași zonă",
          "created_at": "2026-07-18T19:31:30.305Z",
          "kind": "system",
          "read_by": {"stf-010": "2026-07-18T19:32:25.007Z", "stf-002": "2026-07-18T19:33:20.003Z"}
        },
        {
          "id": "msg-00086",
          "channel_id": "ch-inc-tsk-007",
          "author_id": "stf-010",
          "text": "Sunt deja la control. Coada ajunge până în parcare.",
          "created_at": "2026-07-18T19:32:25.014Z",
          "kind": "text",
          "read_by": {"stf-010": "2026-07-18T19:32:25.014Z", "stf-002": "2026-07-18T19:33:20.003Z"}
        },
        {
          "id": "msg-00094",
          "channel_id": "ch-inc-tsk-007",
          "author_id": "stf-002",
          "text": "Am cerut închiderea intrărilor la 22:45. Țineți-i calmi până atunci.",
          "created_at": "2026-07-18T19:33:20.005Z",
          "kind": "text",
          "read_by": {"stf-002": "2026-07-18T19:33:20.005Z"}
        }
      ],
      "ch-inc-tsk-008": [
        {
          "id": "msg-00088",
          "channel_id": "ch-inc-tsk-008",
          "author_id": "system",
          "text": "Sarcină creată (tehnic, normal, sev. 2) în Piațeta NIBIRU & Space Theatre: Laserul principal de la Space Theatre nu pornește, show-ul începe la 23:00.",
          "created_at": "2026-07-18T19:32:40.002Z",
          "kind": "system",
          "read_by": {"stf-049": "2026-07-18T19:33:25.004Z"}
        },
        {
          "id": "msg-00089",
          "channel_id": "ch-inc-tsk-008",
          "author_id": "system",
          "text": "✅ Tudor Popescu (tehnic) asignat automat: 128 m pe jos · 0 sarcini active · aceeași zonă · skill electrician",
          "created_at": "2026-07-18T19:32:40.303Z",
          "kind": "system",
          "read_by": {"stf-049": "2026-07-18T19:33:25.004Z"}
        },
        {
          "id": "msg-00095",
          "channel_id": "ch-inc-tsk-008",
          "author_id": "stf-049",
          "text": "Pornesc spre locul incidentului.",
          "created_at": "2026-07-18T19:33:25.005Z",
          "kind": "text",
          "read_by": {"stf-049": "2026-07-18T19:33:25.005Z"}
        },
        {
          "id": "msg-00137",
          "channel_id": "ch-inc-tsk-008",
          "author_id": "stf-049",
          "text": "Am ajuns. E mufa de la amplificator, o schimb în 5 minute.",
          "created_at": "2026-07-18T19:38:20.006Z",
          "kind": "text",
          "read_by": {"stf-049": "2026-07-18T19:38:20.006Z"}
        }
      ],
      "ch-inc-tsk-010": [
        {
          "id": "msg-00106",
          "channel_id": "ch-inc-tsk-010",
          "author_id": "system",
          "text": "Sarcină creată (securitate, normal, sev. 2) în Berăria & Parc de distracții: Un bărbat agresiv la barul Berăriei refuză să plece și se ia de barmani.",
          "created_at": "2026-07-18T19:34:40.003Z",
          "kind": "system",
          "read_by": {"stf-017": "2026-07-18T19:35:20.003Z"}
        },
        {
          "id": "msg-00107",
          "channel_id": "ch-inc-tsk-010",
          "author_id": "system",
          "text": "✅ Florin Gheorghe (securitate) asignat automat: 128 m pe jos · 0 sarcini active",
          "created_at": "2026-07-18T19:34:40.304Z",
          "kind": "system",
          "read_by": {"stf-017": "2026-07-18T19:35:20.003Z"}
        },
        {
          "id": "msg-00113",
          "channel_id": "ch-inc-tsk-010",
          "author_id": "stf-017",
          "text": "Pornesc spre locul incidentului.",
          "created_at": "2026-07-18T19:35:20.005Z",
          "kind": "text",
          "read_by": {"stf-017": "2026-07-18T19:35:20.005Z"}
        }
      ]
    }
  },
  "schedule": {
    "note": "Program MOCK (data/events.json). Schimbarea Delia 23:30 → 23:45 apare doar în anunțul de pe ch-broadcast.",
    "events": [
      {
        "id": "ev-016",
        "title": "Irina Rimes",
        "artist": "Irina Rimes",
        "venue_poi_id": "loc-a",
        "venue": "NIBIRU Arena",
        "starts_at": "2026-07-18T19:00:00+03:00",
        "ends_at": "2026-07-18T20:00:00+03:00",
        "genre": "pop"
      },
      {
        "id": "ev-035",
        "title": "Wine & vinyl",
        "artist": "Domeniile Mitroi Sessions",
        "venue_poi_id": "music-s",
        "venue": "Domeniile Mitroi",
        "starts_at": "2026-07-18T19:00:00+03:00",
        "ends_at": "2026-07-18T22:00:00+03:00",
        "genre": "lounge"
      },
      {
        "id": "ev-025",
        "title": "Live la Berărie",
        "artist": "Bucovina",
        "venue_poi_id": "loc-c",
        "venue": "Berăria NIBIRU by URSUS",
        "starts_at": "2026-07-18T19:30:00+03:00",
        "ends_at": "2026-07-18T21:30:00+03:00",
        "genre": "folk-metal"
      },
      {
        "id": "ev-021",
        "title": "Subcarpați",
        "artist": "Subcarpați",
        "venue_poi_id": "loc-b",
        "venue": "NIBIRU Central Stage",
        "starts_at": "2026-07-18T20:00:00+03:00",
        "ends_at": "2026-07-18T21:30:00+03:00",
        "genre": "folk-electro"
      },
      {
        "id": "ev-027",
        "title": "Stand-up show",
        "artist": "Bordea",
        "venue_poi_id": "loc-d",
        "venue": "The Fool Stand-up Comedy",
        "starts_at": "2026-07-18T20:00:00+03:00",
        "ends_at": "2026-07-18T21:15:00+03:00",
        "genre": "comedy"
      },
      {
        "id": "ev-032",
        "title": "Acoustic sunset",
        "artist": "Piațeta Live Band",
        "venue_poi_id": "music-v",
        "venue": "Piațeta NIBIRU",
        "starts_at": "2026-07-18T20:00:00+03:00",
        "ends_at": "2026-07-18T22:00:00+03:00",
        "genre": "acoustic"
      },
      {
        "id": "ev-017",
        "title": "Carla's Dreams",
        "artist": "Carla's Dreams",
        "venue_poi_id": "loc-a",
        "venue": "NIBIRU Arena",
        "starts_at": "2026-07-18T20:30:00+03:00",
        "ends_at": "2026-07-18T21:45:00+03:00",
        "genre": "pop"
      },
      {
        "id": "ev-030",
        "title": "Călătorie spre Nibiru (show imersiv)",
        "artist": "NIBIRU Space Theatre",
        "venue_poi_id": "exp-i",
        "venue": "NIBIRU Space Theatre",
        "starts_at": "2026-07-18T21:00:00+03:00",
        "ends_at": "2026-07-18T21:50:00+03:00",
        "genre": "show"
      },
      {
        "id": "ev-022",
        "title": "DJ set",
        "artist": "Topic",
        "venue_poi_id": "loc-b",
        "venue": "NIBIRU Central Stage",
        "starts_at": "2026-07-18T21:45:00+03:00",
        "ends_at": "2026-07-18T23:15:00+03:00",
        "genre": "dance"
      },
      {
        "id": "ev-028",
        "title": "Stand-up show",
        "artist": "Costel Bojog",
        "venue_poi_id": "loc-d",
        "venue": "The Fool Stand-up Comedy",
        "starts_at": "2026-07-18T21:45:00+03:00",
        "ends_at": "2026-07-18T23:00:00+03:00",
        "genre": "comedy"
      },
      {
        "id": "ev-026",
        "title": "Fanfară & party",
        "artist": "Fanfara Transilvania",
        "venue_poi_id": "loc-c",
        "venue": "Berăria NIBIRU by URSUS",
        "starts_at": "2026-07-18T22:00:00+03:00",
        "ends_at": "2026-07-19T00:30:00+03:00",
        "genre": "brass"
      },
      {
        "id": "ev-033",
        "title": "Party pe The Bus",
        "artist": "DJ Bus Crew",
        "venue_poi_id": "music-t",
        "venue": "The Bus",
        "starts_at": "2026-07-18T22:00:00+03:00",
        "ends_at": "2026-07-19T02:00:00+03:00",
        "genre": "afro house"
      },
      {
        "id": "ev-018",
        "title": "Alan Walker",
        "artist": "Alan Walker",
        "venue_poi_id": "loc-a",
        "venue": "NIBIRU Arena",
        "starts_at": "2026-07-18T22:15:00+03:00",
        "ends_at": "2026-07-18T23:45:00+03:00",
        "genre": "edm"
      },
      {
        "id": "ev-031",
        "title": "Laser show",
        "artist": "NIBIRU Space Theatre",
        "venue_poi_id": "exp-i",
        "venue": "NIBIRU Space Theatre",
        "starts_at": "2026-07-18T23:00:00+03:00",
        "ends_at": "2026-07-18T23:50:00+03:00",
        "genre": "show"
      },
      {
        "id": "ev-023",
        "title": "Delia",
        "artist": "Delia",
        "venue_poi_id": "loc-b",
        "venue": "NIBIRU Central Stage",
        "starts_at": "2026-07-18T23:30:00+03:00",
        "ends_at": "2026-07-19T01:00:00+03:00",
        "genre": "pop"
      },
      {
        "id": "ev-029",
        "title": "Late-night open mic",
        "artist": "Open mic NIBIRU",
        "venue_poi_id": "loc-d",
        "venue": "The Fool Stand-up Comedy",
        "starts_at": "2026-07-18T23:30:00+03:00",
        "ends_at": "2026-07-19T00:30:00+03:00",
        "genre": "comedy"
      },
      {
        "id": "ev-034",
        "title": "Eclipse Night",
        "artist": "Eclipse Residents",
        "venue_poi_id": "music-r",
        "venue": "Eclipse Music Spot",
        "starts_at": "2026-07-18T23:30:00+03:00",
        "ends_at": "2026-07-19T03:00:00+03:00",
        "genre": "techno"
      },
      {
        "id": "ev-019",
        "title": "Smiley",
        "artist": "Smiley",
        "venue_poi_id": "loc-a",
        "venue": "NIBIRU Arena",
        "starts_at": "2026-07-19T00:15:00+03:00",
        "ends_at": "2026-07-19T01:45:00+03:00",
        "genre": "pop"
      },
      {
        "id": "ev-024",
        "title": "Late set",
        "artist": "Imanbek",
        "venue_poi_id": "loc-b",
        "venue": "NIBIRU Central Stage",
        "starts_at": "2026-07-19T01:15:00+03:00",
        "ends_at": "2026-07-19T02:45:00+03:00",
        "genre": "slap house"
      },
      {
        "id": "ev-020",
        "title": "Closing set",
        "artist": "Afrojack",
        "venue_poi_id": "loc-a",
        "venue": "NIBIRU Arena",
        "starts_at": "2026-07-19T01:45:00+03:00",
        "ends_at": "2026-07-19T03:00:00+03:00",
        "genre": "edm"
      }
    ]
  }
};
