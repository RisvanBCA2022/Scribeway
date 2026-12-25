# Review before publishing

Status: the owner chose this as the next feature on 25 December 2026.

## Rules

- A newly approved writer submits posts for review. The owner publishes them or sends them back with a note.
- The owner can let a writer publish directly, or require review again, under Dashboard, Users.
- Writers approved before this feature keep publishing directly. Access that is revoked and granted again starts with review.
- The server enforces this. A writer under review cannot publish, schedule, or change a live post by any request.

## States

- A new post waits with the status `pending`. It is private everywhere a draft is.
- Edits to a live post wait as its working copy with `submittedAt` set. Readers keep seeing the live version until the owner publishes.
- Saving again as a draft or as private edits takes the post out of the queue.
- Sending back returns a post to draft, or keeps the edits private, and stores `reviewNote`. Submitting, publishing or scheduling clears the note. Public responses never include it.
- Version checks still apply, so the owner cannot publish a version they have not loaded.

## Approach

Reusing the draft and working copy records keeps one editor and one set of privacy rules. A separate submissions collection was rejected because it would copy the article and need its own conflict handling.

## Not included

Email or in-app notifications, line comments, several reviewers, a public "Request to write" button. Writers can still take down or delete their own posts without review.
