import T from 'prop-types';
import { useEffect, useMemo, useState } from 'react';
import { SiteContext, seededSite } from '@/lib/site';
import { siteDefaults } from '../../../shared/site.js';

export default function SiteProvider({ children }) {
  const [site, setSite] = useState(seededSite || siteDefaults);
  useEffect(() => {
    // The server fills the page in. Only the hot-reload server leaves it out.
    if (seededSite) return;
    const controller = new AbortController();
    fetch('/api/site', { signal:controller.signal }).then(res => res.ok ? res.json() : null)
      .then(data => { if (data) setSite(data); }).catch(() => {});
    return () => controller.abort();
  }, []);
  const value = useMemo(() => ({ site, setSite }), [site]);
  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

SiteProvider.propTypes = { children:T.node };
