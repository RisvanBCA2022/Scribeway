---
name: creator-access
description: Change or verify Scribeway creator grants, workspace permissions, owner privileges, or publisher upload access.
---

# Creator access

1. Trace sign-in through `backend/controllers/authController.js`, `sessionUser` in `backend/utils/session.js`, and `verifyToken` in `backend/utils/verifyUser.js`. Match the grant or revoke in `backend/routes/user.route.js` to the next authenticated request. Role changes take effect with the existing cookie.
2. Check the router guard and the database query. In `backend/controllers/postController.js`, the URL user ID identifies the acting user on edit/delete. The server separately scopes creators to the stored author. In `backend/controllers/readership.js`, the creator's report is filtered after joining posts.
3. Follow `/api/user/me` through `client/src/App.jsx`, `client/src/components/AdminPrivateRoute.jsx`, and `client/src/pages/Dashboard.jsx`. Despite its name, the editor route guard admits approved creators too. Confirm owner-only controls such as featuring and platform moderation remain scoped on the server.
4. For media changes, trace `startImageUpload` in `client/src/lib/uploadImage.js`, the upload-session handler in `backend/routes/authRoutes.js`, `createUploadToken`, and `storage.rules`. Article images and reader avatars have different claims, paths, and size limits. Previously issued upload claims have a short lifetime.
5. Check the affected operation as a reader, an approved author, another author, and the verified owner. Revoke with the same cookie, check workspace access again, and confirm previously published work stays visible. Run `npm test` and use the disposable release fixture when authorized. Real Google sign-in and bucket behavior need staging verification. See the [launch guide](../../../docs/launch.md).
