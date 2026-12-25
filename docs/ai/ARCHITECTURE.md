# Architecture and data model

## From a URL to an article

1. [start.js](../../backend/start.js) connects MongoDB before listening. [index.js](../../backend/index.js) exports the Express app independently for tests. It mounts the four API routers, handles unknown API requests as JSON, then serves public HTML, static assets, and the SPA fallback. Its fallback distinguishes known client routes from missing URLs. Readiness at `/healthz` follows Mongo connectivity.
2. A direct request for `/posts/:slug` goes through [publicPage](../../backend/controllers/publicPages.js). It reads the built HTML template, queries a public article, sanitizes its body, and supplies readable markup, canonical and social metadata, and a JSON seed. Missing or unpublished slugs return HTTP 404. The home route also has initial HTML.
3. [PostPage](../../client/src/pages/PostPage.jsx) picks up the seed and body for the matching slug. Navigation within React fetches `/api/post/getposts?slug=…` and updates the document head. Changes to article rendering can therefore have two entry points.
4. Card lists and RSS use [discovery.js](../../backend/controllers/discovery.js). Cards project a short excerpt and resolve bylines in a batch. Release dates fall back to creation dates. Search, RSS, sitemap, public HTML, and comments depend on the same public-visibility rule.

## Storage contracts

| Record and source | Relationships and compatibility |
| --- | --- |
| [User](../../backend/models/userModel.js) | Unique username and email, optional unique sparse Google UID. `creatorApproved` grants creator access. `sessionVersion` invalidates older cookies. Stored legacy role/admin fields do not confer owner authority. |
| [Post](../../backend/models/postModel.js) | `userId` is a string representation of the author ID. Title and slug each have a unique index. Tags, summary, cover details, feature flag, and publication date may be absent. Workspace and discovery indexes include status, category, or author with update time. |
| [Comment](../../backend/models/commentModel.js) | String `postId` and `userId` link a comment to its article and author. Reactions update the user ID set and count atomically. The optional liked boolean sets an explicit state, while omitted values toggle for older clients. The post/date/ID index supports a stable cursor in descending order. Supplying a limit returns comments with batched public profiles and a next cursor. Requests without pagination retain the original array response. |
| [ArticleVisit](../../backend/controllers/readership.js) | Defined inside the controller. The random visit ID is the string primary key. Article and optional related target are ObjectIds. The controller initializes a 31-day TTL index on demand and aggregates a 30-day report. |

Account deletion protects the owner and refuses to remove an author who still has posts. Article and account deletion are individual document operations. Comments, uploaded media, and backups have separate lifecycles.

## Publication and access

- The [post controller](../../backend/controllers/postController.js) defaults a new API submission to draft. The schema default is published, and [publishedArticles](../../backend/utils/publication.js) includes legacy documents with missing status. Preserve all three cases. Archived posts stay private. Scheduled posts become public when MongoDB time reaches publishedAt. The stored status can remain scheduled after release, so use the predicate for queries and effectiveStatus for editor state.
- Updating a title preserves the slug. Saving a live story as draft removes public access immediately. The editor submits its loaded `updatedAt` for optimistic updates. A stale version yields 409. Updating a published or legacy live story retains up to five published snapshots, available on a scoped workspace lookup by ID and in the authorized update response. The editor excludes history from write payloads and tab recovery.
- A published post may have one private workingCopy shared by its author and the owner. The working copy ID changes on each private save. The update filter checks that version alongside updatedAt. Saving or discarding private edits preserves public timestamps. Applying the changes clears the working copy atomically. Workspace tables project only its saved time.
- The author-filtered cards endpoint exposes a username, optional bio and avatar only when the returned page includes a public article from that author. Ordinary dated lists and RSS merge publication dates and legacy creation dates with an ID tie-breaker.
- A post's optional `format` says what kind of post it is, and its category says what it is about. Posts without a format are shown and filtered as articles. Private copies and published history carry the format.
- Checklists, notes and spoilers are ordinary lines in the article body with a `data-list` or `box-*` marker. The reader page turns them into controls. Use `withoutSpoilers` or `openText` for any text shown outside the article.
- Checklist ticks are stored per account and post in `GuideProgress`. A tick's ID comes from its section heading and item text, so rewording an item clears that tick. Clients send changes, not whole lists. Deleting a post or account deletes its ticks.
- Reading settings live in the browser and apply before first paint. Signed-in readers also keep a private copy on their user document. The account copy wins at sign-in unless this browser holds a change that has not saved yet.
- Signed-in readers can keep up to 100 private bookmarks on their user document. The reading list resolves public metadata only and lets readers remove unavailable items. Signed-in readers can manage their profile, comment on public articles, and toggle likes. Authors of comments and the owner can edit or remove them. The owner grants or revokes creator access. Revocation leaves articles and visibility intact. Creators manage their own articles and readership. Featuring, site-wide reports, and moderation belong to the verified owner.
- [Session issuance](../../backend/utils/session.js) uses a versioned, 24-hour HTTP-only JWT cookie. [verifyToken](../../backend/utils/verifyUser.js) reloads the user before deriving permissions. Owner authority requires verified Google identity for the designated owner. Password login cannot grant it. Redux persists only the user slice and the client refreshes it via `/api/user/me` on mount or focus when a user ID is present.

## Series, images and activity

- The optional series has a display name, server-normalized key and positive part number. A partial unique index reserves a part within one author and series, including private drafts and archives. Private edits do not change that reservation until applied. Series listings and neighbors filter on the author, key and public predicate.
- The public home page and featured cards use the same ranking. Date cursors combine the release millisecond and article ID. A series cursor uses its author-scoped part number. Both modes continue to support startIndex without cursors.
- The media endpoint reads only the requesting creator's own saved articles, including their current working copies. A page scans eight articles. It extracts HTTPS links and attribution without seeking remote files or exposing whole documents. Reuse keeps the same URL and does not transfer ownership.
- Publication activity stores actor ID, target ID, event type, action and time for up to 90 days, subject to MongoDB TTL cleanup. Only the verified owner can read it. The list resolves current usernames and titles. This is a best-effort log after successful changes. It cannot reconstruct deleted records or guarantee atomic delivery.

## Integration boundaries

- Firebase verifies Google identity and stores media. A matching verified Google session can upload an avatar. Approved creators obtain a short-lived custom publisher claim for article images. The [upload helper](../../client/src/lib/uploadImage.js) and [bucket rules](../../storage.rules) enforce separate avatar and cover paths. Inline article images use the cover path. Existing download URLs can outlive publication.
- [Password recovery](../../backend/controllers/passwordRecovery.js) uses Resend for eligible password accounts. The API gives the same accepted response for eligible and ineligible addresses when configured. It stores an expiring digest, consumes it on reset, and increments the session version.
- [useReadership](../../client/src/lib/useReadership.js) skips owner sessions and browser DNT/GPC opt-outs. With measurement enabled, one visit can record a view, an engaged read after 30 visible seconds and halfway down the article, and one related click. Reports estimate visits, with creator results scoped by article ownership.
- Environment names, browser-visible settings, server credentials, backup boundaries, and staging checks are maintained in the [launch guide](../launch.md). The [platform audit](../platform-audit.md) explains the single-publication model, additive creator approval, and limits of per-process rate limiting and collection scans.
