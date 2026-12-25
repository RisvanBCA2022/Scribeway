# Blocks Redesign Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Scribeway the Blocks look, a format on every post, and reader-controlled reading settings.

**Architecture:** Restyle the existing React components in place and keep the class names the browser checks use. Two small shared modules (formats, reading preferences) hold the values that server and client both validate. Theme and font choices are attributes on `<html>`, set by an inline script before first paint.

**Tech Stack:** Node 24, Express 4, Mongoose 8, React 18, Vite 8, Tailwind 3, Node test runner.

**Spec:** `docs/superpowers/specs/2026-12-25-blocks-redesign-design.md`

**Execution:** Native, in one session. The owner has not authorised commits, so tasks end at passing checks.

## Global Constraints

- Public URLs, posts with no status, server-side roles, sanitizing and API contracts stay as they are.
- No new runtime dependencies. No migration.
- Text contrast at least 4.5:1. Controls at least 44 px tall. Square corners, no shadows or gradients.
- Keep `.story-card`, `.reader-lead`, `.workspace-nav`, `.editor-grid`, `.results-grid` and the other class names used in `scripts/*.mjs`.
- Never connect to the configured `MONGO_URL` while testing.

## Review Focus

1. A post saved before formats existed: shows as Article, opens in the editor, and saves without error (Task 2).
2. An unknown `format` in a search link: the page still lists stories (Task 4).
3. Broken or blocked browser storage: the site loads with default settings (Task 3).
4. Settings changed while the account copy is still loading: the reader's newest choice wins (Task 3).
5. A very long headline or a 26 px text size on a 375 px screen: no sideways scrolling (Task 6).

---

### Task 1: Fixes

**Files:** Modify `client/src/redux/store.js`, `package-lock.json`, `client/package-lock.json`, `client/vite.config.js`. Test: `scripts/search-browser.mjs`.

- [x] Add a browser check to `checkBrowser`: store `persist:root` with `_persist.version` 1 and a `user` entry, load `/`, expect `.publication-home` to exist.
- [x] Change `migrate` to return `{ user }` only for version 2 state that has a user, otherwise `undefined`. The key must not be present with an undefined value, because redux-persist copies it over the default.
- [x] `npm update websocket-driver` in both trees. Expected: `npm audit --omit=dev` reports 0 high in each.
- [x] Remove the `design` entry from the Vite build input.

### Task 2: Post formats on the server

**Files:** Create `shared/formats.js`, `backend/tests/formats.test.js`. Modify `postModel.js`, `postController.js`, `discovery.js`, `publicPages.js`, `backend/index.js`, `backend/tests/editor.test.js`.

**Produces:**
- `formats: string[]` in the order review, guide, tutorial, essay, article
- `articleFormat(value): string` returns a known format or `'article'`
- `formatName(value): string` and `formatPlural(value): string`
- `GET /api/post/sections` returns `{ sections, formats }`
- `GET /api/post/cards?format=review`

- [x] Tests: unknown and non-string formats reject with 400; a missing format stays unset; `format=article` matches `{$in:[null,'article']}`; the filter survives a cursor; private copies keep the format; publishing records the old format in history.
- [x] Implement in `editorialFields`, `articleFields`, the revision key list, the compact workspace select, the card `$project` and the first-load article data.
- [x] `/projects` redirects to `/`. `/settings` becomes a known page.
- [x] `npm test` passes.

### Task 3: Themes and reading settings

**Files:** Create `shared/readingPreferences.js`, `backend/controllers/preferences.js`, `backend/tests/preferences.test.js`, `client/src/lib/preferences.js`, `client/src/components/PreferencesProvider.jsx`, `client/src/pages/Settings.jsx`. Modify `userModel.js`, `user.route.js`, `client/index.html`, `theme.css`, `reading.css`, `App.jsx`, `DraftPreview.jsx`. Delete `themeprovider.jsx`, `mode-toggle.jsx`, `lib/theme.js`.

**Produces:**
- `preferenceOptions`, `defaultPreferences`, `cleanPreferences(value)`, `validPreferences(value): boolean`
- `GET` and `PUT /api/user/preferences`, signed-in only, returning `{ preferences }` (`null` when never saved)
- `usePreferences(): { preferences, setPreference(key, value), sync }` where `sync` is `'local' | 'saving' | 'saved' | 'failed'`
- `<html class="light | dark | dark dim" data-font data-size data-width>`

- [x] Tests: each field rejects unlisted values and unknown keys; cleaning replaces only the bad fields; reads and writes use the session's own account.
- [x] Storage key `scribeway-reading`; when absent, read the theme from the old `vite-ui-theme` key.
- [x] A failed account save is remembered per account and sent again on the next load. Otherwise the account copy wins. A change made while loading beats the loaded copy.

### Task 4: Header, home, cards and search

**Files:** Create `client/src/components/FormatArt.jsx`, `client/src/lib/formats.js`. Modify `Navbar.jsx`, `Footer.jsx`, `Home.jsx`, `PostCard.jsx`, `ArticleCover.jsx`, `Search.jsx`, `editorial.css`. Delete `Projects.jsx`.

- [x] Every tile, card and band sets `data-format`, which supplies `--tile` and `--tile-ink`.
- [x] Unknown `format` values in the address are dropped before the request.

### Task 5: Article, workspace and editor

**Files:** Modify `ReaderHeading.jsx`, `ArticleMeta.jsx`, `Dashboard.jsx`, `DashBoardSidebar.jsx`, `WorkspaceTable.jsx`, `ArticleEditor.jsx`, `articleShape.js`, `components/ui/*`, `editorial.css`.

- [x] The format picker is a radio group inside `.editor-writing`. Visibility stays the first and last `select` in `.editor-details`.
- [x] Duplicate and history restore carry the format; a version without one restores as Article.

### Task 6: Verify

- [x] `npm test`, client lint, client build.
- [x] Drive the built site with the real backend and a throwaway database in the scratch folder: home, listings, article, settings, workspace and editor at 375, 768 and 1280 px in light, dark and dim. No sideways scrolling, no console errors.
- [x] Update `docs/ai/CODEBASE_MAP.md`, `docs/ai/ARCHITECTURE.md` and `docs/ai/STATUS.md`.
- [x] `test:release` and `features-check` create and drop databases. Run them only with the owner's go-ahead.
