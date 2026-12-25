---
name: article-publication
description: Change or verify Scribeway article editing, publication state, or public article rendering.
---

# Article publication

1. Follow the changed field or state from `client/src/components/ArticleEditor.jsx` through `client/src/actions/postActions.js`. Keep tab recovery scoped to the user and article. Carry the loaded `updatedAt` through a save and preserve unsaved work on conflict.
2. Inspect `articleFields`, `createpost`, and `updatepost` in `backend/controllers/postController.js` alongside `backend/models/postModel.js`. Check new drafts, legacy posts with missing fields, explicit publication, and editing a live story. Preserve the permalink and previous published revision.
3. For formatting changes, trace Quill output through `cleanArticle` in `backend/utils/publication.js`, the sandbox in `client/src/components/DraftPreview.jsx`, and `client/src/components/ArticleBody.jsx`. Save, reopen, and publish representative markup to check what survives sanitization.
4. For public fields, inspect the projection in `backend/controllers/discovery.js`, the HTML and JSON seed in `backend/controllers/publicPages.js`, and client navigation in `client/src/pages/PostPage.jsx`. For visibility changes, check cards, direct links, RSS, sitemap, and comments before and after unpublishing.
5. Use `npm test` for HTTP, HTML, and permission checks. Lint and build the client for editor or reader changes. The release smoke fixture exercises browser recovery, preview, and publication with Chrome and disposable MongoDB. See the [commands and prerequisites](../../../AGENTS.md).
