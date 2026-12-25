export const preferenceOptions = {
  theme: ['system', 'light', 'dark', 'dim'],
  font: ['hanken', 'literata', 'atkinson', 'system'],
  size: [17, 19, 22, 26],
  width: ['narrow', 'normal', 'wide'],
};
export const defaultPreferences = { theme:'system', font:'hanken', size:19, width:'normal' };
const keys = Object.keys(preferenceOptions);

// Keep every usable choice and replace only the missing or unknown ones.
export function cleanPreferences(value) {
  return Object.fromEntries(keys.map(key =>
    [key, preferenceOptions[key].includes(value?.[key]) ? value[key] : defaultPreferences[key]]));
}
export const validPreferences = value => Boolean(value) && typeof value === 'object' &&
  Object.keys(value).length === keys.length && keys.every(key => preferenceOptions[key].includes(value[key]));
