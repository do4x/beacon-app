// Tiny fetch client for the NIBIRU Express server (apps/server, port 8787).
//
// Where is the server? In order:
//   1. EXPO_PUBLIC_API_URL (set it for tunnels, a deployed server, or a phone that cannot see the laptop on :8787)
//   2. in development, the machine that serves the app: the Expo dev server host (the laptop's LAN IP on a phone,
//      the page host on web) on port 8787. Same trick as sync.js uses for the dashboard on :5173.
//   3. http://localhost:8787 as a last resort (iOS simulator and web on the same machine work with it).
// Note: with `expo start --tunnel` the host is a tunnel address that does not forward :8787; use EXPO_PUBLIC_API_URL then.
// The server sets no auth and only allows the `Content-Type` request header (CORS), so do not add other headers.
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const SERVER_PORT = 8787;
const FALLBACK_URL = `http://localhost:${SERVER_PORT}`;

function resolveApiUrl() {
  const explicit = (process.env.EXPO_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  if (__DEV__) {
    // Native: hostUri is "<laptop IP>:8081", the address Expo Go loaded the bundle from. Web: the page's own host.
    const host = Platform.OS === 'web' ? globalThis.location?.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
    if (host) return `http://${host}:${SERVER_PORT}`;
  }
  return FALLBACK_URL;
}

const API_URL = resolveApiUrl();

/** Base URL the app talks to (for a status line / debug screen). */
export const apiUrl = () => API_URL;

/** Any failed request. `status` is the HTTP status, or 0 when there was no HTTP answer (offline, timeout, aborted). */
export class ApiError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.timedOut = !!extra.timedOut; // our own timeout fired
    this.aborted = !!extra.aborted; // the caller's signal fired
  }
}

// The server answers `{ error }` (HttpError) or `{ error: 'invalid input', issues: [...] }` (zod validation).
function errorText(body, status) {
  if (body && typeof body.error === 'string' && body.error) {
    const issue = body.issues?.[0];
    return issue ? `${body.error}: ${(issue.path || []).join('.')} ${issue.message}`.trim() : body.error;
  }
  return `Eroare server (HTTP ${status})`;
}

/**
 * api('/api/staff/ops')
 * api('/api/staff/dm', { json: { a, b } })              -> POST by default when `json` is given
 * api('/api/staff/tasks/x', { method: 'PATCH', json })
 * Resolves with the parsed JSON body; rejects with ApiError.
 */
export async function api(path, { method, json, signal, timeoutMs = 8000 } = {}) {
  const hasBody = json !== undefined;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  // Forward the caller's cancellation to our controller (AbortSignal.any is not available everywhere).
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', onCallerAbort, { once: true });
  }
  try {
    let res;
    try {
      res = await fetch(API_URL + path, {
        method: method || (hasBody ? 'POST' : 'GET'),
        headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
        body: hasBody ? JSON.stringify(json) : undefined,
        signal: controller.signal,
      });
    } catch (e) {
      if (timedOut) throw new ApiError(0, 'Serverul nu răspunde (timeout).', { timedOut: true });
      if (controller.signal.aborted) throw new ApiError(0, 'Cerere anulată.', { aborted: true });
      throw new ApiError(0, `Nu mă pot conecta la server (${API_URL}).`);
    }
    // Read the body inside the same try so the timeout also covers a stalled download.
    let body = null;
    try {
      const text = await res.text();
      body = text ? JSON.parse(text) : null;
    } catch (e) {
      if (timedOut) throw new ApiError(0, 'Serverul nu răspunde (timeout).', { timedOut: true });
      if (controller.signal.aborted) throw new ApiError(0, 'Cerere anulată.', { aborted: true });
      if (res.ok) throw new ApiError(res.status, 'Răspuns invalid de la server.');
      // not ok and not JSON (e.g. an HTML 404 page): fall through with body = null
    }
    if (!res.ok) throw new ApiError(res.status, errorText(body, res.status));
    return body;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}
