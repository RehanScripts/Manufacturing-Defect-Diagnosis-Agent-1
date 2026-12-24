import { STATE_VERSION } from "@/sim/engine";

export const STORAGE_KEY = "mqi-simulation";

export function loadState() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    // An older or damaged save is discarded instead of crashing the app.
    if (parsed?.version === STATE_VERSION && Array.isArray(parsed.cases) && parsed.plant?.machines) return parsed;
  } catch {
    /* fall through to a new world */
  }
  return null;
}

/** Returns false when the browser refused to store the state (quota, private mode). */
export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
