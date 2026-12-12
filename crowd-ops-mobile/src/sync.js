// Native replacement for crowd-ops/src/incidents/sync.js (swapped in by metro.config.js).
// Same contract: createSync(onMessage, name) -> { post, close }, messages { type: 'hello' | 'state', ... }.
//
// Transport: the web dashboard's dev-server relay. `npm run dev` in crowd-ops re-broadcasts
// 'nibiru:sync' events to every client on Vite's WebSocket (see nibiruSyncRelay in vite.config.js),
// so the phone app and the laptop dashboard share incidents and chat live.
// In development it finds the dashboard by itself: crowd-ops' dev server (port 5173) on the same
// computer as the Expo server that loaded the app. EXPO_PUBLIC_SYNC_URL overrides that.
// If nothing answers, the app runs on its own mock data. Replace with the backend WebSocket later.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const EXPLICIT_URL = (process.env.EXPO_PUBLIC_SYNC_URL || '').replace(/\/+$/, '');

function guessSyncUrl() {
  if (!__DEV__) return '';
  // Expo Go on a phone: hostUri is "<laptop IP>:8081", the address the app was loaded from.
  const host = Platform.OS === 'web' ? globalThis.location?.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:5173` : '';
}

const SYNC_URL = EXPLICIT_URL || guessSyncUrl();
const RELAY_EVENT = 'nibiru:sync';
const clientId = Math.random().toString(36).slice(2);

const listeners = new Set(); // { name, onMessage }
const outbox = []; // messages posted before the socket is open
let socket = null;
let retry = 0;
let opening = false;
let everLive = false;
// A guessed address stays quiet until it answers, so a phone without the dashboard shows no badge.
const waiting = () => (EXPLICIT_URL || everLive ? 'connecting' : 'off');
let status = SYNC_URL ? waiting() : 'off'; // 'off' | 'connecting' | 'live'
const statusListeners = new Set();

function setStatus(next) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((fn) => fn());
}

// Vite only accepts WebSocket clients that send Origin together with the server's token.
// A browser page gets the token inside /@vite/client; read it from there.
async function fetchToken() {
  const res = await fetch(`${SYNC_URL}/@vite/client`);
  const js = await res.text();
  const m = js.match(/const wsToken = "([^"]+)"/);
  return m ? m[1] : '';
}

async function connect() {
  // Both stores call this at startup; only the first opens the shared socket.
  if (!SYNC_URL || socket || opening) return;
  opening = true;
  setStatus(waiting());
  let token = '';
  try {
    token = await fetchToken();
  } catch {
    opening = false;
    scheduleReconnect();
    return;
  }
  opening = false;
  const ws = new WebSocket(`${SYNC_URL.replace(/^http/, 'ws')}/?token=${token}`, 'vite-hmr');
  socket = ws;
  ws.onopen = () => {
    retry = 0;
    everLive = true;
    setStatus('live');
    // Ask every open store for its state again: the dashboard answers with the latest snapshot.
    listeners.forEach(({ name }) => send({ type: 'hello', from: clientId, channel: name }));
    outbox.splice(0).forEach(send);
  };
  ws.onmessage = (e) => {
    let msg;
    try {
      msg = JSON.parse(e.data);
    } catch {
      return;
    }
    if (msg.type !== 'custom' || msg.event !== RELAY_EVENT) return;
    const data = msg.data;
    if (!data || data.from === clientId) return;
    listeners.forEach(({ name, onMessage }) => data.channel === name && onMessage(data));
  };
  ws.onclose = () => {
    socket = null;
    setStatus(waiting());
    scheduleReconnect();
  };
  ws.onerror = () => ws.close();
}

function scheduleReconnect() {
  setTimeout(connect, Math.min(1000 * 2 ** retry++, 15000));
}

function send(data) {
  if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'custom', event: RELAY_EVENT, data }));
  else if (SYNC_URL && outbox.length < 50) outbox.push(data);
}

export function createSync(onMessage, name = 'nibiru-incidents') {
  const entry = { name, onMessage };
  listeners.add(entry);
  connect();
  return {
    post: (msg) => send({ ...msg, from: clientId, channel: name }),
    close: () => listeners.delete(entry),
  };
}

// 'off' (local mock only) | 'connecting' | 'live' (sharing state with the dashboard)
export function useSyncStatus() {
  return useSyncExternalStore(
    (fn) => {
      statusListeners.add(fn);
      return () => statusListeners.delete(fn);
    },
    () => status,
  );
}
