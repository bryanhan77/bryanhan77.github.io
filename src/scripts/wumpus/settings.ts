// Options remembered between visits, in localStorage.

const KEYS = {
  sound: 'wumpus.sound',
  express: 'wumpus.express',
} as const;

export type Setting = keyof typeof KEYS;

export function readSetting(setting: Setting, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(KEYS[setting]);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

export function writeSetting(setting: Setting, value: boolean) {
  try {
    localStorage.setItem(KEYS[setting], value ? '1' : '0');
  } catch {
    // Storage can be unavailable (private browsing); the setting then lasts for this visit only.
  }
}
