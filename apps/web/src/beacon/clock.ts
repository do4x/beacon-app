// The server runs on the demo clock; these are its "now".
let offset = 0;
export const syncClock = (iso: string) => { offset = Date.parse(iso) - Date.now(); };
export const serverNow = () => Date.now() + offset;
export const serverNowIso = () => new Date(serverNow()).toISOString();
