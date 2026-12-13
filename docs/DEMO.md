# Demo: the golden path (about 90 seconds)

One laptop is enough. A phone on the same Wi-Fi makes the dispatch step land on a second screen.
Everything shown is simulated data, and the app says so ("Date simulate").

## Before going on stage

- [ ] `npm run dev` is running: server :8787, web :5173, forecast :8770 (`npm run predict:setup` once per computer).
- [ ] <http://localhost:5173/api/health> shows `"ok": true`. `anthropic: true` is needed for the assistant step.
- [ ] Laptop: open <http://localhost:5173/?scenarii=1> full screen, at least 900 px wide (the laptop layout).
- [ ] Second tab: <http://localhost:5173/operatiuni?demo=1> → layers button → **Mai multe** → **Simulator demo** →
      **Reset**, then set the festival time to **Sâm 22:30** (Saturday 15 August, the busiest night).
- [ ] Optional phone: the same address on the laptop's IP, or the Beacon Expo app (`crowd-ops-mobile`, `npm run phone`).
- [ ] If the venue Wi-Fi fails: everything runs on the laptop. Without the Anthropic API only the assistant step is lost.

## The run

| # | Screen | Do | Say |
|---|---|---|---|
| 1 | `/` → **Hartă** | Point at the people count and the red peak at the Central Stage. | "81,000 people tonight. Beacon shows where it gets dangerous, in people per square metre." |
| 2 | **Hartă** → **Acum** chip | Open the time control and drag to +30 min. | "This is the forecast: the heat follows the slider. LightGBM, from the programme, ticket sales and the last camera reading." |
| 3 | **Hartă** → layers | Show **Programul serii**: who plays where, until when. | "The programme is one of the forecast's inputs: the crowd follows the concerts." |
| 4 | Demo menu (side menu, above Operațiuni) → **Sarcină nouă** | A case is created on the server and assigned. **Sarcină** shows it. | "Nobody dispatched this. The nearest free medic with the right skills got it, by walking distance." |
| 5 | **Sarcină** | Walk through the steps; on a phone, slide to resolve. | "One button per step. Every step goes into the case's chat." |
| 6 | **Raportează** | Report a fight near a bar, mark it urgent, send (Ctrl+Enter). | "Urgent means three people plus the zone coordinator, at once." |
| 7 | `/operatiuni` → **Incidente** | Show the case card: who is on it, who reported it; **Preia cazul** / **Deleagă**. | "The control room sees every case and can take or delegate it." |
| 8 | **Alerte** | If a forecast alert is open, press **Trimite echipa**. | "A forecast becomes a team on the way before the crowd peaks." |
| 9 | `/` → **Asistent** | Ask: "Ce sarcini am și cine e liber lângă Central Stage?" | "Staff ask in plain Romanian. The assistant reads tasks and colleagues, and can act for you." |

## Recovery

- **No forecast:** the time control says "Serverul de predicții nu răspunde" and the map shows the last recorded (simulated) reading. Skip step 2.
- **No open forecast alert at step 8:** use the simulator's **Caută alerte acum**, or skip it.
- **Wrong person shown:** profile (bottom left) → **Cont de test** → Lucian Popa, medic at the Central Stage.
- **Clean slate:** **Simulator demo** → **Reset** deletes only simulated rows and puts the clock back.
