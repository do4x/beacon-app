// Romanian labels for the server's ids (apps/server/src/staff/types.ts). UI copy is Romanian, like the
// rest of NIBIRU's staff tools.

export const TASK = {
  medical: { label: 'Medical', icon: 'cross' },
  securitate: { label: 'Securitate', icon: 'shield' },
  copil_pierdut: { label: 'Copil pierdut', icon: 'child' },
  toaleta: { label: 'Toaletă', icon: 'broom' },
  curatenie: { label: 'Curățenie', icon: 'broom' },
  tehnic: { label: 'Tehnic', icon: 'wrench' },
  bar_logistica: { label: 'Bar', icon: 'cup' },
  aglomeratie: { label: 'Aglomerație', icon: 'users' },
  altele: { label: 'Altele', icon: 'alert' },
};
export const taskMeta = (type) => TASK[type] ?? TASK.altele;

// Department colours as on the web staff map (apps/web DEPT_COLOR); readable on both map themes.
export const DEPT = {
  securitate: { name: 'Securitate', color: '#60A5FA' },
  medical: { name: 'Medical', color: '#F87171' },
  curatenie: { name: 'Curățenie', color: '#34D399' },
  bar_logistica: { name: 'Bar / logistică', color: '#FBBF24' },
  tehnic: { name: 'Tehnic', color: '#A78BFA' },
  coordonare: { name: 'Coordonare', color: '#EC1C8C' },
};
export const deptMeta = (id) => DEPT[id] ?? { name: id ?? '–', color: '#9CA3AF' };

// Staff statuses. Staff can set liber / pauză; the dispatcher sets ocupat when they reach capacity.
export const STATUS = {
  liber: { label: 'Liber', hint: 'Primești sarcini noi', tone: 'ok', dot: '#0E9384' },
  ocupat: { label: 'Ocupat', hint: 'Ai atins numărul maxim de sarcini', tone: 'warn', dot: '#F5A524' },
  pauza: { label: 'Pauză', hint: 'Nu primești sarcini noi', tone: 'neutral', dot: '#8B8B99' },
  offline: { label: 'Offline', hint: 'În afara turei', tone: 'neutral', dot: '#8B8B99' },
};

export const CHANNEL_KIND = {
  broadcast: { label: 'Anunțuri', icon: 'megaphone' },
  incident: { label: 'Incidente', icon: 'alert' },
  zone: { label: 'Zone', icon: 'pin' },
  department: { label: 'Departamente', icon: 'users' },
  dm: { label: 'Mesaje directe', icon: 'person' },
};
export const KIND_ORDER = ['broadcast', 'incident', 'zone', 'department', 'dm'];

// Local steps between the server's "asignat" and "rezolvat". They are posted in the task's chat so the
// coordinator sees them.
export const STEPS = [
  { key: 'asignat', label: 'Asignat' },
  { key: 'pe_drum', label: 'Pe drum', post: 'Pornesc spre locul incidentului.' },
  { key: 'la_fata_locului', label: 'Am ajuns', post: 'Am ajuns la fața locului.' },
  { key: 'rezolvat', label: 'Rezolvat' },
];

export const firstName = (name = '') => name.split(/\s+/)[0] || name;
