// Daylight palette, shared with the web dashboard (crowd-ops/src/styles.css).
export const C = {
  bg: '#E9EDF1',
  surface: '#FFFFFF',
  surface2: '#F5F7FA',
  surface3: '#EEF2F6',
  border: '#CFD7E1',
  borderSoft: '#DCE2EA',
  text: '#0E1520',
  text2: '#2D3746',
  text3: '#4A5565',
  placeholder: '#5B6676',
  ink: '#0E1520',
  blue: '#2563EB',
  blueText: '#1D4ED8',
  blueBg: '#EAF1FF',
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
};

// Space Grotesk for headings and numbers, Inter for body text.
export const F = {
  display: 'SpaceGrotesk_700Bold',
  displaySemi: 'SpaceGrotesk_600SemiBold',
  body: 'Inter_400Regular',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};

// Priority -> colors for pills and pins.
export const PRIORITY_TONE = {
  urgent: { bg: C.critical, fg: '#FFFFFF' },
  high: { bg: '#FDE6DA', fg: '#9A3412' },
  normal: { bg: C.blueBg, fg: C.blueText },
};

export const AVAILABILITY = [
  { value: 'available', label: 'Available', dot: C.ok, hint: 'Gets new tasks' },
  { value: 'busy', label: 'Busy', dot: C.warn, hint: 'No new tasks' },
  { value: 'break', label: 'On break', dot: C.idle, hint: 'No new tasks' },
];

export const EASE_OUT = [0.23, 1, 0.32, 1];
export const EASE_IN_OUT = [0.77, 0, 0.175, 1];
