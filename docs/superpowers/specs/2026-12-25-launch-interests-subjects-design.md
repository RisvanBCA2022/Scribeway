# Launch items, interests and subject pages

Status: the owner asked for all three on 25 December 2026. No paid service.

## Launch items

- Every public page sends its own title, description, address and share picture. The home page names the site for Google. Search results and account screens are `noindex`.
- `SITE_URL` is the site's own address once it has a domain. Pages, feeds and email links use it, and page visits to the Render address move there permanently. Without it nothing changes.
- The owner writes privacy and terms text in Site settings, starting from a draft that describes what this app stores. Text with unfilled `[PARTS]` cannot be saved. The page then lives at `/privacy` or `/terms`, and replaces an outside link if there was one. Drafts are a starting point and not legal advice.
- Signed-in readers can report someone else's comment once. The owner sees reports above the comment table and deletes the comment or dismisses the report. The writer is never told who reported them.

## Interests

- Optional choices of topics and formats in Reading settings, kept in the browser and in the account when signed in.
- The home page keeps its lead stories and Latest for everyone. For you adds up to three more stories matching any choice. Google and new visitors get the ordinary page.

## Subject pages

- `/subjects/the-witcher-3-wild-hunt` gathers public posts that share a Subject, whatever the capitals or punctuation. It shows the newest review score and groups posts by format.
- The address is worked out from existing Subject text, so old posts need no change.
- A page with a single post is `noindex` and left out of the sitemap, because it would add nothing over the post itself.
