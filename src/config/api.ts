import { NativeModules, Platform } from 'react-native';

export const API_PORT = 5000;

/**
 * Release / APK builds (`!__DEV__`): full base URL for the Flask API (no trailing slash).
 * Use the same host Flask prints, e.g. `Running on http://192.168.x.x:5000`.
 * Change when your PC’s LAN IP changes or when you deploy to HTTPS.
 */
export const RELEASE_API_BASE_URL = 'http://192.168.148.113:5000';

/**
 * Set only if you must force the API host (hostname only, e.g. `'192.168.1.10'`).
 * Use your PC’s LAN IP from the Flask line: `Running on http://192.168.x.x:5000`.
 * Leave `null` to use fallbacks + Metro inference below.
 */
export const DEV_API_HOST_OVERRIDE: string | null = null;

/**
 * LAN IPs to try **before** `10.0.2.2` on Android (see `getDevAndroidApiCandidateBases`).
 * **Wi‑Fi only (no USB):** run `npm run start:lan`, set the app’s debug server host
 * to `<your-PC-LAN-IP>:8081`; the API host is then inferred from the Metro URL.
 * Keep this list as a backup (same Wi‑Fi as phone). Update when DHCP changes your IP.
 */
export const DEV_API_FALLBACK_HOSTS: string[] = ['192.168.148.113'];

/** After one successful call, we stick to that base until logout (dev Android only). */
let devAndroidSuccessfulBase: string | null = null;

export function setDevAndroidSuccessfulBase(base: string | null) {
  devAndroidSuccessfulBase = base?.replace(/\/$/, '') || null;
}

/**
 * Reads Metro bundle URL and uses that host for Flask (same PC as Metro).
 *
 * If the bundle URL is `localhost` / `127.0.0.1`, we use **10.0.2.2** for the
 * API (emulator → host). That path often fails on some Windows setups; then
 * **DEV_API_FALLBACK_HOSTS** is used (see `apiRequest` retries).
 */
function inferAndroidDevHostFromPackager(): string {
  try {
    const raw = NativeModules.SourceCode?.scriptURL as string | undefined;
    if (raw && (raw.startsWith('http://') || raw.startsWith('https://'))) {
      const { hostname } = new URL(raw);
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname === '[::1]'
      ) {
        return '10.0.2.2';
      }
      if (hostname && hostname.length > 0) {
        return hostname;
      }
    }
  } catch {
    /* ignore */
  }
  return '10.0.2.2';
}

/** Primary Android dev URL (no session cache). */
export function computeAndroidDevApiBaseUrl(): string {
  const trimmed = DEV_API_HOST_OVERRIDE?.trim();
  const host =
    trimmed && trimmed.length > 0 ? trimmed : inferAndroidDevHostFromPackager();
  return `http://${host}:${API_PORT}`;
}

/**
 * Android dev URL order (all tried until one works):
 * 1. **127.0.0.1** — works when you run `adb reverse tcp:5000 tcp:5000` (emulator → host Flask).
 * 2. **DEV_API_FALLBACK_HOSTS** — your PC LAN IP (physical device or when reverse not used).
 * 3. **computeAndroidDevApiBaseUrl()** — `10.0.2.2` or Metro hostname (legacy emulator path).
 * De-duplicated. Not used once `devAndroidSuccessfulBase` is set.
 */
export function getDevAndroidApiCandidateBases(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (b: string) => {
    const n = b.replace(/\/$/, '');
    if (!seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  };
  add(`http://127.0.0.1:${API_PORT}`);
  for (const h of DEV_API_FALLBACK_HOSTS) {
    const t = h?.trim();
    if (t) {
      add(`http://${t}:${API_PORT}`);
    }
  }
  add(computeAndroidDevApiBaseUrl());
  return out;
}

export function getApiBaseUrl(): string {
  if (!__DEV__) {
    const u = RELEASE_API_BASE_URL.trim().replace(/\/$/, '');
    return u.length > 0 ? u : `http://127.0.0.1:${API_PORT}`;
  }
  if (Platform.OS === 'android') {
    if (devAndroidSuccessfulBase) {
      return devAndroidSuccessfulBase;
    }
    return computeAndroidDevApiBaseUrl();
  }
  return `http://localhost:${API_PORT}`;
}

/** Bases `apiRequest` will try, in order (Android dev only). */
export function getApiRequestBases(): string[] {
  if (!__DEV__ || Platform.OS !== 'android') {
    return [getApiBaseUrl()];
  }
  if (devAndroidSuccessfulBase) {
    return [devAndroidSuccessfulBase];
  }
  return getDevAndroidApiCandidateBases();
}
