import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import cookieParser from 'cookie-parser';
import path from 'path';
import { feed } from './controllers/discovery.js';
import { formats } from '../shared/formats.js';
import { formatPath } from '../shared/listings.js';
import { aboutPage, appPage, howWeScore, listingPage, policyPage, publicPage, subjectPage } from './controllers/publicPages.js';
import { checkStorage, readPolicies, readSite, readStorage, updatePolicies, updateSite } from './controllers/site.js';
import { requestLimit } from './utils/requestLimit.js';
import { checkSuperAdmin, verifyToken } from './utils/verifyUser.js';
import { formerHost, publicationOrigin } from './utils/publication.js';
import userRoutes from './routes/user.route.js'
import authRoutes from './routes/authRoutes.js'
import postRoutes from './routes/postRoute.js'
import commentRoutes from './routes/commentRoutes.js'
import sitmapRoutes from './routes/sitemapRoutes.js'


dotenv.config();


const __dirname = path.resolve();

export const app = express();
app.disable("x-powered-by");
// Configure only for a verified, fixed-hop deployment. Direct connections use the socket address.
if (/^[1-9]$/.test(process.env.TRUST_PROXY_HOPS || '')) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
app.use((req, res, next) => {
  const start = performance.now();
  res.on("finish", () => {
    if (res.statusCode >= 500 || performance.now() - start >= 1000)
      console.info(JSON.stringify({ event: "http", method: req.method, route: req.route?.path ?? "middleware", status: res.statusCode, durationMs: Math.round(performance.now() - start) }));
  });
  next();
});

app.use((req, res, next) => {
  if (['GET','HEAD'].includes(req.method) && req.hostname === formerHost() && !/^\/(api|healthz)(\/|$)/.test(req.path))
    return res.redirect(301, publicationOrigin() + req.originalUrl);
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (/^\/(dashboard|create-post|update-post|preview|sign-in|sign-up|reset-password|api)(\/|$)/.test(req.path)) {
    res.set('X-Robots-Tag', 'noindex');
    res.set('Cache-Control', 'private, no-store');
  }
  if (/^\/(search|settings)\/?$/.test(req.path)) res.set('X-Robots-Tag', 'noindex');
  if (process.env.NODE_ENV === 'production' && req.path.startsWith('/api/') &&
      !['GET','HEAD','OPTIONS'].includes(req.method) && req.headers.origin &&
      req.headers.origin !== new URL(publicationOrigin()).origin) {
    return res.status(403).json({message:'Untrusted request origin.'});
  }
  next();
});
app.use(express.json({limit:'1mb'}));
app.use(cookieParser());

app.get("/healthz", (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ ready });
});
app.use('/api/auth',authRoutes)
app.use('/api/user',userRoutes)
app.use('/api/post',postRoutes)
app.use('/api/comment',commentRoutes)
app.get('/api/site',readSite)
app.put('/api/site',verifyToken,checkSuperAdmin,requestLimit(30,60000),updateSite)
app.get('/api/site/policies',readPolicies)
app.put('/api/site/policies',verifyToken,checkSuperAdmin,requestLimit(30,60000),updatePolicies)
app.get('/api/site/images',verifyToken,checkSuperAdmin,readStorage)
app.post('/api/site/images/test',verifyToken,checkSuperAdmin,requestLimit(6,60000),checkStorage)
app.use('/',sitmapRoutes)
app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'Unknown API route' }))

app.get('/robots.txt', (req, res) => res.type('text').send('User-agent: *\nAllow: /\nSitemap: ' + publicationOrigin() + '/sitemap.xml\n'));
app.get('/feed.xml', feed);
app.get('/', publicPage);
app.get('/posts/:slug', publicPage);
app.get('/how-we-score', howWeScore);
app.get('/about', aboutPage);
app.get(['/privacy','/terms'], policyPage);
app.get('/subjects/:subject', subjectPage);
app.get(formats.map(formatPath), listingPage);
app.get(['/topics/:topic','/authors/:author'], listingPage);
app.get('/projects', (req, res) => res.redirect('/'));
// Built files have a new name after every change, so browsers can keep them.
app.use('/assets',express.static(path.join(__dirname, '/client/dist/assets'),{immutable:true,maxAge:'1y',fallthrough:false}))
app.use(express.static(path.join(__dirname, '/client/dist')))

app.get('*',(req,res,next)=>{
  const routes = /^\/(?:settings|search|sign-in|sign-up|reset-password|dashboard|create-post|update-post\/[^/]+|preview\/[^/]+)\/?$/;
  appPage(routes.test(req.path) ? 200 : 404, res).catch(next);
})
// app.get('/', (req,res)=>{
//     res.json({"message":"API is working"})
// });




app.use((err, req, res, next) => {
  const statusCode = err.code === 11000 ? 409 : ['CastError','ValidationError'].includes(err.name) ? 400 : err.statusCode || 500;
  const message = statusCode >= 500 ? 'Internal Server Error' : err.code === 11000 ? 'This entry already exists.' : err.statusCode ? err.message : 'Invalid input.';
  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
  });
});