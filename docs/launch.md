# Running Scribeway

Use Node 24. Install with `npm ci` and `npm ci --prefix client`. Run `npm run build --prefix client`, then `npm start` in the root. Express serves the built frontend and API on one port (3000 by default). Restart the root process after backend edits. For frontend hot reload run `npm run dev --prefix client` alongside the backend.

## Root environment

| Variable | Purpose |
| --- | --- |
| MONGO_URL, JWT_SECRET | Required for the server. |
| VITE_FIREBASE_API_KEY | Firebase browser configuration. Rebuild after changing it. |
| RENDER_EXTERNAL_URL | Public origin for feed items, canonicals, and password recovery links. Use the actual local origin when testing delivery locally. |
| NODE_ENV, PORT | Set production mode on Render. PORT defaults to 3000 locally. |
| READERSHIP_ANALYTICS | Set to true to collect first-party visit estimates and display the 30-day report in the owner dashboard. Off by default. |
| RESEND_API_KEY, RESET_EMAIL_FROM | Optional server-only credentials and verified sender for password-account recovery. Owner and Google-linked accounts use verified Google sign-in. |
| GOOGLE_APPLICATION_CREDENTIALS | Optional server-side Firebase Admin service account file used to sign short-lived upload access for password sessions. Verified Google readers can upload avatars directly. Approved creators need token signing for article images. Keep the file outside the repository. |
| TRUST_PROXY_HOPS | Optional fixed trusted proxy distance for per-client burst limits. Verify that the server is reachable only via the intended proxy path before configuring it. |

The most recently published story marked featured leads the homepage. Without a marked story the newest publication leads. Development includes JavaScript, React.js, Next.js, Node.js and MongoDB. Legacy URLs work without a migration. Summaries, cover details and featured flags are optional. Tab recovery is scoped to an author and article. A stale tab gets a conflict if the server copy changed. The prior published revision can be loaded into the editor, previewed, and saved.

Views count eligible article visits. An engaged read requires 30 seconds of visible time and reaching halfway into the article body. Related-story clicks count once per visit. The report excludes owner sessions in the client and respects DNT and GPC. Repeated requests are deduplicated by random visit ID. These are estimates and do not identify unique people.

## Release verification

Run `npm test`, `npm run lint --prefix client`, and `npm run build --prefix client`. With a local mongod running, run `npm run test:release`. The smoke test creates and removes a randomly named loopback database. Set SMOKE_MONGO_PORT for a different local port or CHROME_BIN for a different Chrome executable.

Set SMOKE_RESTORE=true to include a compressed MongoDB archive restore into a second disposable database. MONGO_TOOLS_DIR can point at the MongoDB Database Tools bin directory. Store production backups outside the application host and check a separate staging restore before migrating production data. Uploaded Firebase media requires a separate storage backup.

Review storage.rules against the current Firebase project before applying it in staging. New cover and avatar files use separate user-scoped paths. Keep any existing download tokens needed by legacy articles. Uploaded media shared via a download URL can still be accessed by a reader who already has the URL.

Before deployment, test the owner's Google sign-in, a reader's sign-in, a cover and avatar upload, and email delivery with staging credentials. Verify public article and RSS URLs against the Render origin. Use the protected dashboard to publish only edited, reviewed material.

## Deploying the single Render service

1. Prepare a staging database and a separate Firebase project. Give the application database user access to its application database and constrain the network path to the service. Keep backups with independent access. Verify the user can create the schema indexes, including the optional analytics expiry index.
2. Start from the root .env.example. For a local install keep your existing root .env. Configure the actual HTTPS Render origin in RENDER_EXTERNAL_URL in staging and production. Use independent signing secrets across environments. Set the staging Firebase web app values together (project ID, auth domain, storage bucket, app ID, messaging sender ID and API key). Omitting overrides retains the existing Scribeway Firebase defaults. The browser receives every VITE_ value.
3. Enable Google sign-in for the staging project and authorize the staging hostname. Configure a server-side service account for Firebase Admin token signing using a Render secret file and GOOGLE_APPLICATION_CREDENTIALS. Approved creators use a custom token for article images even when they originally signed in with Google. Review and apply storage.rules to the intended staging bucket through your normal Firebase deployment process.
4. Configure a verified Resend sender and the two email delivery settings from the template. Set VITE_PUBLIC_CONTACT_EMAIL to a staffed publication inbox. Set VITE_PRIVACY_URL and VITE_TERMS_URL to the approved public HTTPS documents. Review data retention, moderation, consent and rights terms before enabling readership. All VITE_ changes require rebuilding the client.
5. Prepare a Render Web Service for the reviewed revision with repository root as working directory, Node 24, build command `npm run build`, start command `npm start`, and readiness path `/healthz`. The root build explicitly includes frontend development dependencies for Vite. Set NODE_ENV=production for runtime and use the service-provided PORT. Browser, API and assets share one HTTPS origin. No separate static site, rewrite rule or permissive CORS setting is required.
6. In staging, open a shared article directly, then inspect its initial HTML, social image, RSS, sitemap, robots and a missing slug. Sign in with a fresh reader. Verify email recovery through the actual inbox and Google login with an authorized domain. Grant creator access, publish images, verify another creator cannot see the draft, revoke access, unpublish and revisit the original link signed out. Verify the return code, feed and sitemap after unpublishing.
7. Configure an external readiness monitor, record alerts for persistent 5xx responses and password delivery errors, and assign a responder. Take a database backup and media snapshot, restore both to separate staging destinations, compare article/author counts, indexes and sample media downloads. Record the restore duration and accepted data-loss window.
8. Obtain operator approval for the production change. Record the previously deployed revision and its configuration so the service can be rolled back. An older owner-only client cannot manage the new creator workspace. A rollback does not undo published content. Keep any database restore as a separately approved recovery operation.

## Local development on Windows

For a fresh checkout run `npm.cmd ci` and `npm.cmd ci --prefix client` from the repository root. Build using `npm.cmd run build --prefix client`, then run `npm.cmd start` and open http://localhost:3000. If the old root process is already running, restart it once to load backend and environment changes. The production-style server serves the most recent client build. For hot reload use `npm.cmd run dev` in the root and `npm.cmd run dev --prefix client` in another terminal with the API on port 3000.

The release fixture uses a loopback database independent of MONGO_URL. Only run operational smoke tests and restore drills on explicitly designated staging or disposable data. The full product review and prioritized feature inventory are in platform-audit.md.
