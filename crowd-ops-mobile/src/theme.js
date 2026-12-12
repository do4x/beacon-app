import { createContext, useContext, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';

// Design tokens for Beacon.
//
// Brand: nibiru.net is black with a pastel pink (#FFA0D1) and a pastel sky (#ADE2FF), headlines in bold
// uppercase grotesk. The NIBIRU magenta (#EC1C8C) is the strong accent where pastel pink would be too light.
// Status colours (red, amber, teal) keep their meaning on both themes: urgent, busy, resolved.

const BRAND = {
  pink: '#FFA0D1', // nibiru.net buttons and highlights
  magenta: '#EC1C8C', // NIBIRU coordination colour on the web dashboard
  sky: '#ADE2FF',
};

export const BEACON_HEADER = {
  background: '#25192C',
  accent: BRAND.pink,
  text: '#FFF8FC',
  muted: '#DCCDE2',
  control: '#403049',
};

const LIGHT = {
  scheme: 'light',
  bg: '#F3F3F7',
  surface: '#FFFFFF',
  surfaceSoft: '#F6F6FA',
  surfaceSunk: '#ECECF2',
  border: '#E2E2EA',
  borderStrong: '#C9C9D6', // inputs and selectable outlines, >= 3:1 on surface
  text: '#0B0B12',
  text2: '#3A3A48',
  text3: '#5E5E6E',
  placeholder: '#6E6E7E',
  ink: '#0B0B12', // dark buttons
  onInk: '#FFFFFF',
  accent: '#C0127A', // magenta, darkened to read as text on white
  accentFill: BRAND.pink,
  onAccent: '#1F0613',
  accentSoft: '#FFE6F3',
  sky: BRAND.sky,
  skySoft: '#E7F5FF',
  skyText: '#0B5E92',
  critical: '#D92D20',
  criticalText: '#B42318',
  criticalSoft: '#FEECEA',
  warn: '#F5A524',
  warnText: '#8A4B00',
  warnSoft: '#FFF4DE',
  ok: '#0E9384',
  okText: '#0A6B61',
  okSoft: '#E3F6F3',
  idle: '#8B8B99',
  shadow: '#0B0B12',
  glass: 'rgba(255, 255, 255, 0.92)',
  glassBorder: 'rgba(11, 11, 18, 0.08)',
  scrim: 'rgba(11, 11, 18, 0.38)',
  route: '#1673D6',
  routeCasing: '#FFFFFF',
  me: '#1673D6',
  meRing: 'rgba(22, 115, 214, 0.22)',
  conversation: '#F4F2F7',
  messageIncoming: '#FFFFFF',
  messageOutgoing: '#D9EEFC',
};

// Night surfaces carry the same violet cast as the conversation list.
const DARK = {
  scheme: 'dark',
  bg: '#101016',
  surface: '#18181F',
  surfaceSoft: '#1C1C26',
  surfaceSunk: '#1E1E27',
  border: '#272731',
  borderStrong: '#4A4A58',
  text: '#F7F7FA',
  text2: '#CFCFDA',
  text3: '#9C9CAC',
  placeholder: '#8A8A9A',
  ink: '#F7F7FA',
  onInk: '#000000',
  accent: BRAND.pink,
  accentFill: BRAND.pink,
  onAccent: '#1F0613',
  accentSoft: '#2A1222',
  sky: BRAND.sky,
  skySoft: '#10222F',
  skyText: BRAND.sky,
  critical: '#F04438',
  criticalText: '#FF9C92',
  criticalSoft: '#2B1413',
  warn: '#FDB022',
  warnText: '#FEC84B',
  warnSoft: '#2A1F0C',
  ok: '#15B79E',
  okText: '#5FE9D0',
  okSoft: '#0C2622',
  idle: '#7A7A8A',
  shadow: '#000000',
  glass: 'rgba(24, 24, 31, 0.9)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',
  scrim: 'rgba(0, 0, 0, 0.6)',
  route: BRAND.sky,
  routeCasing: '#0A0A12',
  me: '#5AB4FF',
  meRing: 'rgba(90, 180, 255, 0.25)',
  conversation: '#13121B',
  messageIncoming: '#232232',
  messageOutgoing: '#223A51',
};

export const THEMES = { light: LIGHT, dark: DARK };

// nibiru.net sets everything in Helvetica Now Display (a licensed Monotype face we can't ship).
// Inter Tight is the closest free cut: the same tight neo-grotesk, drawn for display sizes. Inter, its text
// sibling, carries small text, where tight spacing would hurt legibility. To use the licensed face, load it
// in App.js and change the names here.
export const F = {
  display: 'InterTight_800ExtraBold',
  title: 'InterTight_700Bold',
  titleSemi: 'InterTight_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

// Type roles. maxScale caps Dynamic Type per role (from Cleanly): body copy may double, display text grows
// less so headlines keep their shape.
export const TYPE = {
  display: { fontFamily: F.display, fontSize: 34, lineHeight: 36, letterSpacing: -0.7, textTransform: 'uppercase', maxScale: 1.3 },
  title: { fontFamily: F.title, fontSize: 22, lineHeight: 27, letterSpacing: -0.4, maxScale: 1.4 },
  heading: { fontFamily: F.title, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, maxScale: 1.5 },
  body: { fontFamily: F.body, fontSize: 15, lineHeight: 22, maxScale: 2 },
  bodyStrong: { fontFamily: F.bodySemi, fontSize: 15, lineHeight: 22, maxScale: 2 },
  label: { fontFamily: F.bodySemi, fontSize: 13, lineHeight: 18, maxScale: 1.8 },
  caption: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17, maxScale: 1.8 },
  eyebrow: { fontFamily: F.bodyBold, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, textTransform: 'uppercase', maxScale: 1.5 },
  metric: { fontFamily: F.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.6, fontVariant: ['tabular-nums'], maxScale: 1.3 },
  button: { fontFamily: F.title, fontSize: 16, lineHeight: 20, letterSpacing: 0.1, maxScale: 1.4 },
};

export const RADIUS = { sm: 10, md: 14, card: 20, sheet: 28, pill: 999 };

export function raisedCard(C) {
  return {
    backgroundColor: C.surface,
    borderRadius: RADIUS.card,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.border,
    shadowColor: C.shadow,
    shadowOpacity: C.scheme === 'dark' ? 0 : 0.055,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 3 },
    elevation: C.scheme === 'dark' ? 0 : 1,
  };
}

// Motion. Curves from the design-engineering guide; springs from Cleanly's tokens (duration + damping ratio).
export const EASE_OUT = [0.23, 1, 0.32, 1];
export const EASE_IN_OUT = [0.77, 0, 0.175, 1];
export const EASE_DRAWER = [0.32, 0.72, 0, 1];
export const SPRING = {
  snap: { duration: 300, dampingRatio: 1 },
  pop: { duration: 420, dampingRatio: 0.72 },
  selection: { duration: 350, dampingRatio: 0.72 },
  press: { duration: 150, dampingRatio: 0.86 },
  release: { duration: 300, dampingRatio: 0.85 },
};

// Theme: follows the phone until the user picks one in the profile sheet.
const ThemeContext = createContext({ C: LIGHT, scheme: 'light', mode: 'system', setMode: () => {} });

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [mode, setMode] = useState('system'); // 'system' | 'light' | 'dark'
  const scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const value = useMemo(() => ({ scheme, mode, setMode, C: THEMES[scheme] }), [scheme, mode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

// Each file passes a `(C) => StyleSheet.create(...)` factory; the sheet is built once per theme.
const sheets = new WeakMap();
export function useStyles(factory) {
  const { scheme, C } = useTheme();
  let byScheme = sheets.get(factory);
  if (!byScheme) sheets.set(factory, (byScheme = {}));
  return (byScheme[scheme] ??= factory(C));
}
