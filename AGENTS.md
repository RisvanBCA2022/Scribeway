# Working on Scribeway

Scribeway is an owner-curated publication. Visitors read and discover stories, readers join discussions, and approved creators publish their own work.
The root Node 24 package runs Express and Mongoose. The separate `client/` package builds the React/Vite frontend. Express serves both the API and the built site on one origin.

## Start a session

- Identify the requested change and the behavior that existing readers or authors rely on. Clarify a missing requirement when it materially affects the outcome.
- Use the [codebase map](docs/ai/CODEBASE_MAP.md) to find the nearest implementation. Follow its callers with a targeted `rg` search.
- Read the [architecture and data model](docs/ai/ARCHITECTURE.md) for changes crossing the browser, API, database, or external services.
- Read the [handoff](docs/ai/STATUS.md) when resuming unfinished work. Load other documents and skills only as the task requires.
- Keep discovery away from dependencies, generated builds, lockfiles, and private environment files unless the task specifically needs them. Broaden investigation when correctness or security requires it.

## Commands

Run these from the repository root. Windows PowerShell users can substitute `npm.cmd` for `npm`.

| Purpose | Command or prerequisite |
| --- | --- |
| Install the two dependency trees | `npm ci` then `npm ci --prefix client` |
| Develop with hot reload | `npm run dev` and `npm run dev --prefix client` in separate terminals. Vite proxies `/api` to port 3000. |
| Run backend tests | `npm test` uses the Node test runner and model stubs. |
| Lint the client | `npm run lint --prefix client` |
| Type checking | Both packages use JavaScript. Neither defines a type-check script. |
| Build the frontend | `npm run build --prefix client` |
| Run the built site locally | `npm start` with MongoDB and server configuration available |
| Build as on Render | `npm run build` reinstalls both dependency trees and builds the client. |
| Exercise the release fixture | `npm run test:release` needs a current client build, Chrome, and a disposable loopback MongoDB. It creates and drops a fixture database. |

Use checks that exercise the changed path. The [CI workflow](.github/workflows/release-check.yml) defines the PR checks. Report commands actually run, their outcomes, and any gaps.

## Engineering constraints

- Preserve public URLs, status-less legacy articles, and existing API contracts unless the request changes them.
- Use the server's `publishedArticles` predicate and `cleanArticle` sanitizer on public article paths. Keep draft recovery and prior revisions private.
- Verify roles server-side and scope each creator operation to its author. Client route guards and persisted Redux state control presentation.
- Reuse the shared topic mapping, article components, and theme tokens. Keep unrelated refactors and new dependencies outside the change.
- Follow the affected router through validation, authorization, error handling, and its database query. Check direct public links as well as client navigation when route behavior changes.
- Keep credentials, session material, real account data, and private configuration values out of documentation, logs, fixtures, and responses. Browser-exposed configuration is public.
- Obtain explicit authorization for production deployment, destructive database operations, commits, and pushes. This includes confirming disposable fixture cleanup is in scope before running the release smoke or restore drill.

## Maintaining context

- Update only the document whose facts changed. The map owns locations and UI conventions. The architecture guide owns boundaries, data relationships, and workflow invariants.
- The [platform audit](docs/platform-audit.md) records product scope, limitations, and decisions. The [launch guide](docs/launch.md) owns environment setup, release checks, and deployment procedures.
- Keep the procedure for each shared skill in one place. When adding a skill, keep its discoverable name and trigger aligned in both agent directories.
- Leave a short handoff in `docs/ai/STATUS.md` when significant work is incomplete. Replace resolved entries and let Git retain the history.
- Keep summaries focused on changed behavior, evidence, and remaining work. Link to established explanations and quote only the relevant code or log lines.
