import { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

// Daylight palette, shared with the web dashboard (crowd-ops/src/styles.css).
const LIGHT = {
  scheme: 'light',
  bg: '#E9EDF1',
  surface: '#FFFFFF',
  surface2: '#F5F7FA',
  surface3: '#EEF2F6',
  raised: '#FFFFFF', // selected segment, sits above surface3
  border: '#CFD7E1',
  borderSoft: '#DCE2EA',
  text: '#0E1520',
  text2: '#2D3746',
  text3: '#4A5565',
  placeholder: '#5B6676',
  ink: '#0E1520', // primary buttons
  onInk: '#FFFFFF',
  blue: '#2563EB',
  blueText: '#1D4ED8',
  blueBg: '#EAF1FF',
  blueRing: 'rgba(37, 99, 235, 0.3)',
  mine: '#1D4ED8', // own chat bubbles
  critical: '#D63A22',
  criticalText: '#B42318',
  criticalBg: '#FFF3F0',
  criticalBorder: '#F2B4A7',
  warn: '#FFB020',
  warnInk: '#1A1206',
  warnText: '#7A4A00',
  warnBg: '#FFF7E6',
  warnBorder: '#F0C46B',
  ok: '#0E9384',
  okText: '#0A6B61',
  okBg: '#E7F6F4',
  orange: '#F0662F',
  violet: '#6D28D9',
  violetBg: '#F1ECFD',
  idle: '#8A94A6',
  shadow: '#101828',
  glass: 'rgba(255, 255, 255, 0.94)', // chips floating on the map
  scrim: 'rgba(16, 24, 40, 0.35)',
  routeCasing: '#FFFFFF',
  route: '#1D4ED8',
  highBg: '#FDE6DA',
  highText: '#9A3412',
};

// Night palette, from the original dark Beacon designs. Same roles, tuned for a dark field at night:
// fills stay saturated enough to carry white text, text accents get lighter.
const DARK = {
  scheme: 'dark',
  bg: '#0B0F14',
  surface: '#141A24',
  surface2: '#1B2330',
  surface3: '#1F2938',
  raised: '#2A3648',
  border: '#2E3A4D',
  borderSoft: '#222B3A',
  text: '#F2F5F9',
  text2: '#C9D2DE',
  text3: '#9AA6B6',
  placeholder: '#7D8A9C',
  ink: '#F2F5F9',
  onInk: '#0B0F14',
  blue: '#3B82F6',
  blueText: '#7CB8FF',
  blueBg: '#16233A',
  blueRing: 'rgba(124, 184, 255, 0.35)',
  mine: '#2563EB',
  critical: '#E5483A',
  criticalText: '#FF8F7E',
  criticalBg: '#2C1D1F',
  criticalBorder: '#5A2A24',
  warn: '#FFB547',
  warnInk: '#1A1206',
  warnText: '#FFC970',
  warnBg: '#2A2112',
  warnBorder: '#6B4E1C',
  ok: '#0E9384',
  okText: '#5EEAD4',
  okBg: '#0F2A28',
  orange: '#F2683C',
  violet: '#C4B5FD',
  violetBg: '#2A2148',
  idle: '#7D8A9C',
  shadow: '#000000',
  glass: 'rgba(20, 26, 36, 0.92)',
  scrim: 'rgba(0, 0, 0, 0.55)',
  routeCasing: '#0B0F14',
  route: '#7CB8FF',
  highBg: '#3A2015',
  highText: '#FFB08A',
};

export const THEMES = { light: LIGHT, dark: DARK };

// Space Grotesk for headings and numbers, Inter for body text.
export const F = {
  display: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
  body: 'Inter_400Regular',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

// Priority -> colors for pills.
export const priorityTone = (C) => ({
  urgent: { bg: C.critical, fg: '#FFFFFF' },
  high: { bg: C.highBg, fg: C.highText },
  normal: { bg: C.blueBg, fg: C.blueText },
});

// Status dots read on both themes, so they don't change with it.
export const AVAILABILITY = [
  { value: 'available', label: 'Available', dot: '#0E9384', hint: 'Gets new tasks' },
  { value: 'busy', label: 'Busy', dot: '#FFB020', hint: 'No new tasks' },
  { value: 'break', label: 'On break', dot: '#8A94A6', hint: 'No new tasks' },
];

export const EASE_OUT = [0.23, 1, 0.32, 1];
export const EASE_IN_OUT = [0.77, 0, 0.175, 1];

// Follows the phone's light/dark setting until the user picks one with the header toggle.
const ThemeContext = createContext({ C: LIGHT, scheme: 'light', toggle: () => {} });

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [picked, setPicked] = useState(null);
  const scheme = picked ?? (system === 'dark' ? 'dark' : 'light');
  const value = useMemo(() => ({ scheme, C: THEMES[scheme], toggle: () => setPicked(scheme === 'dark' ? 'light' : 'dark') }), [scheme]);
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
