import { lazy } from 'react';

const key = 'scribeway-reloaded';

// Every release renames the page files, so a tab opened before it asks for files that are gone.
// Reload once to pick up the new release. A second failure goes to PageBoundary instead of looping.
export function lazyPage(load) {
  return lazy(async () => {
    try {
      const page = await load();
      try { sessionStorage.removeItem(key); } catch { /* Storage can be turned off. */ }
      return page;
    } catch (error) {
      let first = false;
      try {
        first = navigator.onLine && !sessionStorage.getItem(key);
        if (first) sessionStorage.setItem(key,'1');
      } catch { first = false; }
      if (!first) throw error;
      location.reload();
      // Keep the loading placeholder until the browser leaves.
      return new Promise(() => {});
    }
  });
}
