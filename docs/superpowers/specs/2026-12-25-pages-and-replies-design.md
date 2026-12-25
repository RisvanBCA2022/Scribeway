# Listing pages and replies: phase 3

Status: the owner asked for this phase on 25 December 2026. The choices below are the builder's and can be changed.

## Why

Formats, topics and authors only exist as search filters, so search engines and shared links have nothing solid to point at. Comments stop at 200 characters and nobody can answer one.

## Pages

| Page | Address |
| --- | --- |
| Format | `/reviews`, `/guides`, `/tutorials`, `/essays`, `/articles` |
| Topic | `/topics/gaming` |
| Author | `/authors/username` |

- The server sends each page with its heading, stories, title, description and canonical address. The browser then takes over without loading the list again.
- Older stories have their own address (`?after=`), so search engines can follow them. "Load more stories" adds them in place.
- The menu, home topics, article headings and bylines link to these pages. The sitemap lists every page that has a public post.
- A topic or author with no public posts is a 404. A format page with none stays available but is marked noindex.
- Existing `/search` links keep working. Combined filters stay on search.
- Author pages use the username. Changing a username changes the address. `/authors/` followed by an account ID redirects to the current name.

## Comments

- Up to 2,000 characters, with line breaks kept.
- Replies are one level deep. Answering a reply adds to the same thread and says who it answers.
- Comments show newest first, replies oldest first. Three replies show at once, with a button for the rest.
- Deleting a comment that has replies leaves "Comment removed" so the replies still make sense. The text and the link to its author are erased. It disappears with its last reply.
- The count covers comments and replies.

## Constraints

- The older array response of the comments API stays, and includes replies.
- Published-only, session and ownership checks apply to replies as they do to comments.
- No new dependencies.

## Not included

Notifications for replies, formatting in comments, feeds per topic.
