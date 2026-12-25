import { createContext, useContext } from 'react';
import { cleanPreferences, defaultPreferences, preferenceOptions } from '../../../shared/readingPreferences.js';

export { cleanPreferences, preferenceOptions };
const storageKey = 'scribeway-reading';
const unsavedKey = 'scribeway-reading-unsaved';

// Storage can be blocked. Settings then last until the page closes.
function stored(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function store(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Keep the choice for this page. */ }
}

export function readPreferences() {
  const saved = stored(storageKey);
  // Carry over the theme chosen before the other settings existed.
  if (!saved) return cleanPreferences({ theme:stored('vite-ui-theme') });
  try { return cleanPreferences(JSON.parse(saved)); } catch { return { ...defaultPreferences }; }
}
export const storePreferences = preferences => store(storageKey, JSON.stringify(preferences));

// Remember which account still needs this browser's latest choices.
export const unsavedAccount = () => stored(unsavedKey);
export const markUnsaved = account => store(unsavedKey, account);

export const darkQuery = '(prefers-color-scheme: dark)';
export function rootAttributes({ theme, font, size, width }) {
  const shown = theme === 'system' ? (window.matchMedia(darkQuery).matches ? 'dark' : 'light') : theme;
  return { class:shown === 'dim' ? 'dark dim' : shown, 'data-font':font, 'data-size':String(size), 'data-width':width };
}
export function applyPreferences(preferences) {
  for (const [name,value] of Object.entries(rootAttributes(preferences))) document.documentElement.setAttribute(name,value);
}

export const PreferencesContext = createContext(null);
export const usePreferences = () => useContext(PreferencesContext);
