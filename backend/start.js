import mongoose from 'mongoose';
import { app } from './index.js';
import { loadSite } from './utils/site.js';

try {
  if (!process.env.JWT_SECRET || !process.env.MONGO_URL) throw new Error('Missing server configuration');
  await mongoose.connect(process.env.MONGO_URL);
  await loadSite();
  // Pick up changes saved by another server.
  setInterval(() => loadSite().catch(() => console.warn('Site settings could not be refreshed.')), 60000).unref();
  const server = app.listen(process.env.PORT || 3000);
  process.once('SIGTERM', () => server.close(() => mongoose.disconnect()));
} catch {
  console.error('Startup failed. Check database availability and required environment variables.');
  process.exitCode = 1;
}
