# Beacon redesign: design system

The HTML/JS prototype in this folder is the reference for the next Beacon (crowd-ops-mobile) UI. Every token and
component here maps 1:1 to a React Native component for the Expo port, so keep the prototype honest: no web-only
tricks the phone cannot do (no hover-only states, no CSS that RN cannot express without a library we would add).

## Idea: calm signal

Beacon is used at night, in a crowd, one-handed, under stress. The screen stays quiet and neutral; only what needs
attention lights up, in the colour of its kind. Like Bevel Health, the data carries the colour, the chrome does not.

- **Neutral canvas, white cards, generous air.** Light: soft grey ground, white cards. Dark: near-black ground with a
  blue cast, raised graphite cards. No borders on cards in light mode (a soft shadow), a hairline in dark mode.
- **Ambient state glow.** Each tab root has a soft radial wash at the top in the colour of the current state
  (urgent medical task = red glow, idle and free = green, on a break = grey). It is the "beacon": you know your state
  before you read a word. In dark mode it reads as a light in the dark.
- **One number, big.** Key figures are set large (600, tight tracking) with the unit small and grey: `240 m`,
  `4 min`, `6,2 pers/m²`. Never a label in capitals above a number.
- **Rings and capsules for progress.** Shift progress, broadcast read receipts and crowd density are rings or
  gauges with a two-stop gradient in their signal colour and round caps.
- **Ink is the action colour.** Primary buttons are ink pills (black on light, white on dark), like Bevel's.
  Secondary buttons are a neutral fill. Colour is never used for a plain button.
- **Black active pill** for filters and segmented choices that scroll (chat filters, map layers); the iOS track
  segmented control for 2-3 exclusive settings (Liber / Pauză, appearance).
- **Sentence case everywhere.** No tracked capitals, no eyebrows, no emoji, no left accent bars on cards.

## Colour

All colours are CSS custom properties in `css/tokens.css` (light and dark). Use the variables, never hex in components.

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| `--bg` | #F3F3F5 | #0A0B0F | screen ground |
| `--card` | #FFFFFF | #15171D | cards, sheets, bars |
| `--card-2` | #F7F7F9 | #1B1D24 | nested tiles inside a card |
| `--fill` | #EDEDF1 | #22252D | secondary buttons, segmented track, inputs |
| `--fill-press` | #E3E3E8 | #2A2D36 | pressed rows |
| `--line` | rgba(12,12,24,.08) | rgba(255,255,255,.07) | hairlines |
| `--text` | #0B0B0F | #F4F5F7 | primary text |
| `--text-2` | #5F5F67 | #A3A7B1 | secondary text (AA on card and bg) |
| `--text-3` | #8C8C94 | #6C707B | icons, disabled, placeholders only (not for reading) |
| `--ink` / `--on-ink` | #0B0B0F / #FFFFFF | #F4F5F7 / #0B0B0F | primary buttons, my chat bubbles, active pill |
| `--me` | #0A84FF | #3D9BFF | my position, walking route |
| `--ok` / `--warn` / `--crit` | green / amber / red | brighter | status (liber, ocupat, urgent) |

**Signal colours (task types and departments).** Each kind has four values exposed by a class `.k-<kind>`:
`--k` (solid: icons, pins, ring end), `--k-2` (ring start, lighter), `--k-tint` (soft fill behind icons),
`--k-ink` (text on tint, AA). Kinds: `medical` (red), `securitate` (blue), `copil_pierdut` (amber), `aglomeratie`
(orange), `curatenie` (teal), `toaleta` (cyan), `tehnic` (violet), `bar_logistica` (gold), `altele` (grey),
`coordonare` (NIBIRU magenta, department only). Departments reuse their kind's colour.

**Brand.** NIBIRU pink `#FF8AC4` and sky `#8FD3FF` meet in one place only: the assistant's spark (a pink to sky
orb). Coordinators use the NIBIRU magenta as their department colour.

**Crowd density** keeps the heat layer's own scale (heat.json): liber `#BEF264`, aerisit `#4ADE80`, plin `#FACC15`,
de monitorizat `#F97316`, risc de aglomerare `#DC2626`, in people per m².

## Type

Inter (variable, optical sizes on: large sizes render as Inter Display), fallback to the system UI font. In the
Expo port: Inter for text, Inter Tight for 22 px and up.

| Token | Size / line | Weight | Tracking | Use |
| --- | --- | --- | --- | --- |
| `large` | 32 / 36 | 650 | -0.025em | tab root title |
| `display` | 44 / 46 | 600 | -0.035em | hero figure (ring centre) |
| `title1` | 28 / 32 | 600 | -0.025em | task zone in the hero |
| `title2` | 22 / 27 | 600 | -0.02em | sheet titles, empty states |
| `title3` | 19 / 24 | 600 | -0.015em | section headers |
| `metric` | 26 / 30 | 600 | -0.03em | stat tiles (unit: 15 / 500, `--text-2`) |
| `headline` | 16.5 / 22 | 600 | -0.01em | row titles, buttons |
| `body` | 16 / 23 | 400 | 0 | descriptions, messages |
| `callout` | 15 / 21 | 500 | 0 | secondary row text |
| `foot` | 13 / 18 | 500 | 0 | captions, times, labels (the smallest readable text) |
| `tab` | 11.5 / 14 | 600 | 0 | tab bar labels and badges only |

Numbers that change or align use `font-variant-numeric: tabular-nums` (`.tnum`).

## Space, shape, depth

- 4 pt grid. Screen gutter 20. Card padding 20 (hero 22). Gap between cards 12, between sections 28.
- Radius: tile 18, card 24, hero 28, sheet 32, pills and buttons 999, inputs 22.
- Light cards: `--shadow-card` (1px + 16px, very soft). Floating chrome (tab bar, map controls, toast): `--shadow-float`
  plus a translucent `--glass` with a 24 px backdrop blur. Dark mode: no shadows, a hairline instead.
- Touch targets at least 44 × 44. Primary button height 54, small 40.

## Motion

- Press: scale to .97 in 120 ms, back with a short spring. Rows darken to `--fill-press` instead.
- Sheets rise on the iOS drawer curve `cubic-bezier(.32,.72,0,1)` in 420 ms and leave in 260 ms.
- Rings draw from 0 in 900 ms ease-out on first show. Tabs switch instantly (used dozens of times a shift).
- The new-task toast drops from the top with a slight overshoot; swipe up or wait 6 s to dismiss.
- Everything that moves respects `prefers-reduced-motion`.

## Components (`js/ui.js`)

`Icon`, `Button`, `IconButton`, `Chip`, `KindBadge`, `Avatar`, `Ring`, `Stat`, `Steps`, `Card`, `Section`,
`List` + `Row`, `Segmented`, `Pills`, `Switch`, `Field`, `Sheet`, `Slide`, `Insight`, `Notice`, `Empty`,
`Badge`, `ScreenHeader`, `Glow`, `MapView`. Screens compose these; a screen never invents a new card style.
When the port starts, each becomes a file in `src/ui/` with the same name and props.

## Screens

1. **Sarcină**: state glow, header (date and shift, large title, avatar with status ring), hero card (kind, urgent,
   zone, description, three figures, four-step capsule progress, one primary action or slide to confirm), route
   preview on the real map, why-you insight from the dispatcher's reason, incident shortcuts, other tasks, team,
   history. Idle: shift ring, status, three stat tiles, unread announcement, shortcuts.
2. **Hartă**: full-bleed official map (day or night with the theme), pins in image pixels, walking route,
   team, crowd heat; floating glass controls; a bottom panel with the density gauge, legend and hotspots.
3. **Chat**: large title, search, black-pill filters, unread announcement on top, channels by kind; thread with
   grouped bubbles (mine in ink), day dividers, announcement cards with "Am citit" and read receipts, composer.
4. **Asistent**: spark orb and greeting, suggestion cards, answers as plain text with an actions list.
5. **Sheets**: profile (status, shift, appearance, test accounts, demo), report (kind grid, details, urgent,
   location), new direct message.

All copy is Romanian, as in the app. Demo data is marked once per screen with "Date simulate".

## Web layout (web.html)

The same system at desktop size, from 900px up (narrower windows get the phone layout).

- **Frame**: side menu 264px (icon rail 76px under 1180px) on the canvas, with the brand mark, the four sections
  with badges, "Raportează", the demo scenarios menu and the profile card. Content column up to 1360px, gutters 32px
  (24px with the rail), gaps 20px between cards and columns.
- **Sarcină**: two columns. Left: the hero with its one action, the why-you insight, the incident chat, other
  tasks. Right: a large live map with the route, then team and history side by side. Idle: shift ring and
  shortcuts on the left; tiles, the announcement and the map of my zone on the right.
- **Hartă**: the map is the page. Floating over it: header and legend top left, the context card bottom left,
  the "Echipă" panel on the right, glass controls (layers, fit, locate, zoom).
- **Chat**: the conversation list (396px) beside the open conversation; a details column from 1700px.
- **Asistent**: a centred conversation column (760px) with the composer docked at the bottom and a quiet
  "Context" rail on wide screens.
- **Dialogs**: the phone's sheets, centred (about 540px wide), without the grabber or drag to dismiss.
- **Pointer and keyboard**: hover states (fill background or a slight lift), visible focus, thin scrollbars,
  Escape closes dialogs, popovers and the open conversation.
