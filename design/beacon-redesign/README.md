# Beacon redesign prototype (HTML/JS)

A clickable prototype of the redesigned Beacon staff app (`crowd-ops-mobile`). No build step: open `index.html`
in a browser (double-click works), or serve the folder (`npx serve design/beacon-redesign`). On a wide screen it
shows a phone frame with a list of scenarios; on a phone it is the whole page.

`web.html` is the same app as a website, laid out for a desktop screen (side menu, multi-column pages, dialogs).
Under 900px wide it shows the phone layout, so one link works on any screen.

Design rules: [DESIGN.md](DESIGN.md). Visual reference: the Bevel Health app (its screenshot stays local in
`reference/`, it is not committed). Screenshots of the current design: `reference/before/`.

## Files

| Path | What |
| --- | --- |
| `index.html` | Loads fonts, styles and scripts in order |
| `css/tokens.css` | Colours (light, dark, signal kinds), radii, motion |
| `css/app.css` | Page frame + every shared component |
| `css/<screen>.css` | One file per screen: `task`, `map`, `chat`, `assistant`, `sheets` |
| `vendor/` | Preact 10.26.9 + hooks + htm 3.1.1 (UMD builds, MIT / Apache-2.0) |
| `js/data.js` | `window.BEACON_DATA`: a snapshot captured from the real staff server (simulated people and tasks) |
| `js/icons.js` | Icon paths, same format as `crowd-ops-mobile/src/ui/Icon.js` |
| `js/labels.js` | Romanian labels, kinds, formatters (`B.clockTime`, `B.ago`, `B.dist`, `B.deN` …) |
| `js/store.js` | State + actions, mirrors `src/session.js` (`B.useStore`, `B.sel.*`, `B.actions.*`) |
| `js/ui.js` | UI kit: `Icon`, `Button`, `IconButton`, `Chip`, `Badge`, `KindBadge`, `Avatar`, `Ring`, `Steps`, `Fig`, `Tile`, `Section`, `List`, `Row`, `Segmented`, `Pills`, `Switch`, `Search`, `Insight`, `Notice`, `Empty`, `Slide`, `Sheet`, `Screen`, `Kicker` |
| `js/map.js` | `B.MapView`: the official map with pan, pinch, wheel zoom, pins, route, heat |
| `js/screens/*.js` | `B.Screens.task`, `.map`, `.chat`, `.assistant` |
| `js/sheets/*.js` | `B.Sheets.profile`, `.report` (`.newdm` lives in `screens/chat.js`) |
| `js/app.js` | Shell: theme, phone frame, tab bar, sheets host, new-task toast, scenarios panel |
| `web.html` | The web app: same styles and scripts, plus `css/web*.css` and `js/web/*.js` |
| `css/web.css` | Web frame: side menu, page scaffold, dialogs (the phone's sheets, centred), banner, notices |
| `css/web-<page>.css` | One file per web page: `task`, `map`, `chat`, `assistant`, and `dialogs` |
| `js/web/kit.js` | `B.Web.Page` (scrolling page with header), `B.Web.Pane` (hosts a phone-style view), `B.Web.useViewport` |
| `js/web/<page>.js` | `B.Web.Pages.task`, `.map`, `.chat`, `.assistant`: desktop layouts built from the phone screens' parts |
| `js/web/shell.js` | Side menu, demo scenarios menu, page area, notices; hands over to `B.MobileApp` under 900px |

## How the code is organised

- Everything hangs off one global, `window.B`. Components are Preact function components written with htm:
  ``html`<${B.Button} title="Am ajuns" />` `` . Hooks come from `window.preactHooks`.
- A screen registers itself: `B.Screens.chat = function ChatScreen() { … }`. A sheet: `B.Sheets.report = function
  ReportSheet({ open, onClose, ...props }) { return html`<${B.Sheet} open=${open} …>` }`. Open one with
  `B.actions.openSheet('report', props)`.
- State: `const s = B.useStore((s) => s)` re-renders on change; derive with `B.sel.*`; change with `B.actions.*`
  (`setTab`, `openSheet`, `closeSheet`, `focus`, `advance`, `resolve`, `setStatus`, `report`, `switchMe`,
  `goToChannel`, `closeChannel`, `markRead`, `ack`, `send`, `dm`, `ask`, `resetAssistant`, `simulateTask`,
  `setTheme`, `setMap`, `dismissToast`). Demo time comes from `B.now()` (the server's demo clock).
- Theme: `.app.theme-light` / `.app.theme-dark`; `B.useScheme()` gives the resolved scheme. Colours only through
  CSS variables. Signal colours through a `k-<kind>` class (`--k`, `--k-2`, `--k-tint`, `--k-ink`).

## The web layout

- Web pages do not fork the phone screens: each phone screen exports its inner parts (`B.TaskParts`, `B.MapParts`,
  `B.ChatParts`, `B.AssistantParts`) and the web page composes them for a wide screen. State, actions and data are
  the same store.
- `.app.web` sets the safe areas to 0 and has no tab bar; `B.Sheet` renders as a centred dialog; `s.notice` is a
  snackbar at the top of the page area; the new-task banner sits top right.
- Scenarios for a presentation: the "Scenarii demo" menu at the bottom of the side menu (`B.SCENARIOS`).

## Port to Expo

Each `B.<Component>` becomes `src/ui/<Component>.js` with the same props, `tokens.css` becomes `src/theme.js`,
`store.js` keeps `session.js`'s API, and the screens map one to one (`TaskScreen`, `MapScreen`, `ChatScreen`,
`AssistantScreen`, `ProfileSheet`, `ReportSheet`). Rings and the route use `react-native-svg` (already a
dependency), the glow a radial gradient in SVG, the glass bars `expo-blur` / `expo-glass-effect` (already there).
