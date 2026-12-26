import { createContext, useContext } from 'react';
import { siteDefaults } from '../../../shared/site.js';

export { siteLimits } from '../../../shared/site.js';
const seed = document.getElementById('site-settings');
export const seededSite = seed && JSON.parse(seed.textContent);
export const SiteContext = createContext({ site:siteDefaults, setSite:() => {} });
export const useSite = () => useContext(SiteContext).site;
