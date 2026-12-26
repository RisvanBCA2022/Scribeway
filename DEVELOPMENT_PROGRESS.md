# Scribeway development progress

Updated 18 December 2026. Changes remain in the current working directory for review.

## Priorities and completed work

1. Publication integrity. Scheduled and archived states share the existing public predicate in backend/utils/publication.js. MongoDB evaluates the release deadline at read time. Drafts and archives remain private. The editor displays local time and sends UTC. A scheduled live article disappears until release. Saving as published releases it immediately.
2. Creator workflow. The workspace filters by effective visibility and requests compact rows without bodies or counts. Duplicate opens an unsaved private copy with shared media URLs. The author can choose a custom slug on creation only. The editor restores up to five published snapshots for preview before saving. Recovery and writes exclude snapshot payloads. Post writes have per-process burst limits. Added status/date and tag/status indexes.
3. Reader tools. Signed-in readers can save 100 articles per account, remove entries even after unpublishing and open their reading list from the account menu. See backend/controllers/readingList.js and client/src/components/ReaderTools.jsx. Added reading progress, copy link, native sharing when supported and lazy inline images. Engagement measurement now targets the body.
4. Discovery. Optional SEO page title and description use shared/articleMetadata.js for direct HTML and React navigation. The visible headline stays unchanged. Sitemap and structured data respect the scheduled release date.

## Second implementation pass

- Live editing now supports one shared private working copy per public post. Choose Private edits (keep live), save, then reopen the editor to continue. Publishing checks the live timestamp and the working version, clears private edits and captures the prior published snapshot. Discard requires confirmation. The latest live article stays available during private saves. Scheduling the whole article still takes it offline until the deadline.
- Discussions load 15 entries per request in descending date and ID order. The new paginated API batches public profiles. The older array response remains available. Account settings support a 300-character bio shown on the author's public collection. Profile changes validate blank passwords, usernames and image URLs and apply rate limiting.
- Replaced the section menu's distinct query after reproducing MongoDB error 51144 on a scheduled post. A grouped aggregation keeps the shared visibility predicate. Latest and oldest card lists and RSS merge dated and legacy articles. New compound indexes support author workspace ordering and comment cursors.
- Added scripts/features-check.mjs and a CI step. Chrome checks now fail on uncaught exceptions and local HTTP 5xx responses. Fixed an intermittent ResizeObserver callback accessing a cleared progress indicator during navigation. Same-page hash changes now preserve canonical metadata.

## Node 24 implementation pass

- Local runtime is Node 24.24.0 for this pass. The unchanged baseline passed all 13 tests, lint, production build, both MongoDB/Chrome suites and query-plan checks before new development.
- Discovery now uses date and ID cursors when loading more stories, while existing startIndex links remain valid. The server-rendered home page and React both prioritize flagged stories. Unflagged and missing flags rank together. Tests cover equal release dates, both directions, legacy records and private featured stories.
- Author-scoped series use a normalized name and a unique integer part from 1 through 9999. Numbering includes drafts and archives. Private working copies defer uniqueness to publication. The editor, preview, revision restoration, previous/next links, initial article HTML, reader navigation and author-filtered series listing share this behavior. Removing the series name releases the part once saved.
- Reuse an image opens a private library of the current account's own saved covers and inline HTTPS images, including private edits. It scans eight recent articles at a time with a cursor. The title, description and credit filter applies to loaded entries. This does not enumerate storage or delete uploads. Inline credits must be added manually. External image delivery was blocked in the Chrome tests.
- Owner activity records cover creator grants and revocations, article saves and deletion, and owner moderation. They retain references and actions for 90 days, resolving current account names and article titles at display time. Logging is best effort and independent of the content write. Private copy saves and timer-based release transitions are not recorded.

- Reactions now update the like set and count in a single database operation. New clients request the intended state and guard double clicks. Older clients may still toggle.

## Current verification (Node 24)

- Used the installed Node 24.24.0 executable without changing the system default. Final node --test backend/tests/*.test.js passed all 17 tests. Client ESLint and Vite production build passed. No type-check script exists. The initial npm scripts and final direct Node 24 invocations used the same repository dependencies.
- Both scripts/release-smoke.mjs and scripts/features-check.mjs 37891 --cleanup --plans passed against isolated MongoDB 8 and Chrome. The new checks cover owner activity access and filters, concurrent reaction retries, image selection and keyboard dismissal, linked series and private gaps, featured ordering, and deep cursor equivalence. The server was stopped after confirming zero remaining smoke databases. No deployment, branch changes, commits or pushes.
- With the expanded synthetic fixture the latest ten examined 58 documents across the two branches versus 556 for computed sorting. At offset 400 the equivalent cursor page examined 105 versus 498 with an offset. Featured ordering examined 130 documents across four branches. A missing substring examined 563. Counts vary with fixture distribution and do not predict production latency.
- The external stylesheet can affect headless startup. Both Chrome fixtures now block external HTTPS requests to keep local checks independent of fonts, remote avatars, and storage providers. Real provider behavior, native sharing and assistive technology still need staging checks. The optional restore drill did not run because mongodump and mongorestore were unavailable. Hosted CI was not triggered.

## Earlier verification (Node 22)

- Final checks passed. npm test ran 13 tests. npm run lint --prefix client, npm run build --prefix client, npm run test:release and git diff --check passed. The expanded node scripts/features-check.mjs 37891 --cleanup suite passed three consecutive runs after the final browser fix, once with --plans. Both light and dark themes, mobile workspace widths, release visibility, archive, SEO, private copy conflicts, revision restoration, author profile changes, comment pagination and account bookmarks were exercised.
- The isolated server was stopped after confirming zero remaining scribeway_smoke_* databases. The earlier retained fixture is in the temporary directory scribeway-check-82a8ffe5eb044261b6e2e7e70fa5ffb1. Cleanup consent covered only the randomly named smoke databases.

- Tested locally with MongoDB 8.0, headless Chrome and Node 22.13.0. CI targets Node 24. See docs/launch.md for the two isolated browser suites. The user explicitly authorized dropping the generated scribeway_smoke_* test databases. The first non-cleanup feature run retained one separate synthetic database in temporary storage. No application database or provider data was used.
- MongoDB execution statistics on 600 additional synthetic stories showed 9 documents examined for a 9-row creator page (previously 602). The latest 10 examined 10 dated and 40 legacy documents (previously 541). Both sort directions matched the old date fallback. Comments examined 16 records for 15 items and lookahead. Substring matching for a missing term still examined 541 public documents. These are fixture counts, not latency estimates or production guarantees.
- External identity and media providers, live staging delivery and backup restoration were outside this pass. Neither package defines type checking. No Git branch change, commit, push or deployment.

## Configuration and limitations

No new secrets, dependencies, cron jobs or environment variables. See docs/launch.md for existing MongoDB, JWT, Firebase, public origin, recovery and optional measurement settings. Keep application and database clocks synchronized. Verify index creation on staging. Public queries use MongoDB $$NOW. Already-open pages need a refresh at release. Rescheduling replaces the release date. Only published snapshots have history. Unsaved recovery remains tab-local. Private working copies require an explicit save. Slugs are immutable. Private media URLs may remain usable independently of article visibility. Bookmarks retain unavailable IDs until removed. Write limits are per process.

## Next steps

1. Repeat in hosted CI when changes are submitted. Verify real provider delivery, accessibility with assistive technology, native sharing and production indexes in staging. Check existing index usage before considering removal of superseded indexes.
2. Recheck the synthetic query results against production-scale legacy data. Substring searches still scan public records. Consider a shared rate limiter when deploying multiple replicas.
3. Remaining candidates include verified newsletter opt-in and subscriber management, redirects, global settings, bucket inventory and media cleanup. No integrations for pending features were added.
