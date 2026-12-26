// A bounded, per-process burst limit. Use a shared limiter when adding replicas.
export function requestLimit(max, windowMs) {
  const buckets = new Map();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets) if (entry.until <= now) buckets.delete(key);
  }, windowMs);
  sweep.unref();
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    let entry = buckets.get(key);
    if (!entry || entry.until <= now) {
      if (!entry && buckets.size >= 20000) return res.sendStatus(429);
      entry = { count: 0, until: now + windowMs };
      buckets.set(key, entry);
    }
    if (++entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
      return res.status(429).json({ message: 'Please try again later.' });
    }
    next();
  };
}
