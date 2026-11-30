// Device-level memory of the last unlocked station, so station screens stay
// signed in across browser restarts until someone presses Lock.
const LAST_KEY = "last_station";

export function stationPinKey(stationId: string) {
  return `station_pin_${stationId}`;
}

export type RememberedStation = { id: string; code: string; org: string };

export function rememberStation(station: RememberedStation, pin: string) {
  try {
    localStorage.setItem(stationPinKey(station.id), pin);
    localStorage.setItem(LAST_KEY, JSON.stringify({ id: station.id, code: station.code, org: station.org }));
  } catch { /* ignore */ }
}

export function forgetStation(stationId: string) {
  try {
    localStorage.removeItem(stationPinKey(stationId));
    const raw = localStorage.getItem(LAST_KEY);
    if (raw && JSON.parse(raw)?.id === stationId) localStorage.removeItem(LAST_KEY);
  } catch { /* ignore */ }
}

/** Returns the remembered station if this device has a saved station + PIN. */
export function getRememberedStation(): RememberedStation | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<RememberedStation>;
    if (!s?.id || !s?.code || !s?.org) return null;
    if (!localStorage.getItem(stationPinKey(s.id))) return null;
    return { id: s.id, code: s.code, org: s.org };
  } catch {
    return null;
  }
}
