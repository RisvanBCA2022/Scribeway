# Blocks redesign: phase 1

Status: approved by the owner on 25 December 2026.
Prototypes: https://claude.ai/artifact/WMyRCXE4JE7eZsZXRGBXtB (private to the owner)

## Why

Scribeway should have its own look. The current cream, coral and serif design reads as a mix of Claude and Medium. The menu lists topics only, so a review, a guide and an essay look alike. The owner wants something distinctive that stays easy to read, with reader-controlled fonts, and room for subjects beyond games and tech.

## Phases

1. **This document:** the new look, post formats, navigation, reading settings, and two fixes.
2. Review and guide features: scores, good and bad points, platforms, spoilers, checklists, saved progress, review markup for Google.
3. Server-rendered format, topic and author pages. Longer comments with replies.
4. SaaS groundwork: owner identity and site settings in the database.

Each later phase gets its own design.

## Goals

- Every page uses the Blocks look in light, dark and dim themes, from phone to desktop.
- A visitor can tell a post's format from its colour and its written label.
- Readers choose theme, font, text size and line width once, and it applies on every page.
- The workspace has grouped side navigation in place of the row of tabs.

## Not in phase 1

Scores, checklists, progress tracking, spoilers, galleries, custom formats, new block types in the editor, owner-set site defaults, billing. The home page leaves out the score and "Pick up where you left off" until phase 2. No placeholder or disabled controls stand in for them.

## This would be a failure if

- Article text sits on a coloured background or becomes harder to read.
- Existing article links, search links, RSS or drafts break.
- Colour is the only way to tell formats apart.

## Approaches considered

| Approach | Trade-off |
| --- | --- |
| **Restyle in place, page by page (chosen)** | Keep the React components and class names, replace the tokens and layouts. Existing browser checks keep working. Old CSS has to be removed carefully. |
| Rebuild the frontend from scratch | Cleaner CSS, but rewrites the editor, recovery and private-copy flows that already work. |
| Change colours and fonts only | Quick, but leaves the topic-only menu and identical cards, which is half of the complaint. |

The owner chose Blocks over the Ledger and Desk directions.

## Formats

A post gains an optional `format`: `article`, `review`, `guide`, `tutorial` or `essay`.

| Format | Tile colour | Text on it |
| --- | --- | --- |
| Review | `#FFC53D` yellow | `#15171C` |
| Guide | `#1B7048` green | white |
| Tutorial | `#2349B8` blue | white |
| Essay | `#F5BCD3` pink | `#15171C` |
| Article | `#A7C4D9` steel blue | `#15171C` |

- Format says what kind of post it is. Topic (the existing section) says what it is about. Tech is a topic, so the prototype's "Tech" menu item becomes "Tutorials". A keyboard test is a review with the topic Technology.
- A post without a format is an Article. No migration runs and nothing guesses a format from the title or section. The owner sets formats in the editor.
- The list lives in one file under `shared/`, used by server and client. An unknown value is rejected with a 400.
- Format travels everywhere other editorial fields do: private working copies, published history and restore, duplicate, tab recovery, workspace rows, story cards, and the first-load article data.
- Story cards can be filtered with `format=`. Asking for `article` also returns posts with no format. It combines with the existing filters and cursors.

## Look

- **Type:** Bricolage Grotesque for headings, Hanken Grotesk for interface and default reading text.
- **Light:** ground `#F1F3F6`, surface white, ink `#15171C`, muted `#555B66`, links `#2349B8`.
- **Dark:** ground `#14161B`, surface `#20232B`, ink `#EEF0F4`, muted `#B2B9C5`, links `#A9BCFF`.
- **Dim:** ground `#26303A`, surface `#313D49`, ink `#F0F3F5`, muted `#C0CAD3`, links `#B9C9FF`.
- Tile colours are the same in every theme. Corners are square. No shadows or gradients.
- Text contrast is at least 4.5:1. Controls are at least 44 px tall. Focus outlines stay visible on every tile colour.

## Pages

- **Header:** Home (the wordmark), Reviews, Guides, Tutorials, Essays, Everything, then search, reading settings ("Aa") and account. Each format has its colour square. A format appears once it has a public post. On phones the formats collapse into the existing menu button. About moves to the footer.
- **Home:** one large lead tile and two smaller tiles, then a Latest list and a topics list. The lead follows today's featured rule and the next two newest posts fill the side tiles. With fewer than three posts, the available tiles fill the row.
- **Tiles:** a real cover image sits above the coloured panel. A post with no cover gets a simple geometric drawing for its format. The special event-loop artwork is removed.
- **Search and listings:** the filters stay, with Format added. Results keep the card grid, with a colour band on each card.
- **Article:** a coloured heading band, then text on a plain surface. Save, copy link, contents, series, tags, related posts and comments all stay.
- **Workspace:** side navigation in three groups. Write: Articles, Reading list. Community: Comments, Users. Site: Overview, Readership, Activity, Profile. Readers and creators see only what they can use today. Links such as `/dashboard?tab=posts` keep working. On narrow screens the navigation sits above the content.
- **Editor:** a format picker at the top. Everything else keeps its behaviour and is restyled.
- **Account, About, error and empty pages:** same tokens, no layout rethink.
- **Projects:** the empty page is removed and `/projects` redirects to the home page.

## Reading settings

- A public page at `/settings`, reached from "Aa", with a live preview.
- Theme: match device, light, dark, dim. Font: Hanken Grotesk, Literata, Atkinson Hyperlegible Next, system font. Size: 17, 19, 22 or 26 px. Line width: narrow, normal, wide.
- The font applies to all body and interface text. Headings in tiles keep Bricolage Grotesque. Size and width apply to article text.
- Choices save in the browser and apply before the page first paints, so there is no flash of the wrong theme. An existing light or dark choice carries over. New visitors start on "match device".
- Signed-in readers also save to their account. On sign-in, saved account settings win. If the account has none, the browser's settings are saved to it. If saving fails, the browser copy still applies and the page says the account copy did not save.
- Invalid or missing stored values fall back to defaults. Only the selected reading font is downloaded.
- The editor's draft preview follows the same settings.

## Fixes included

- **Blank page:** a browser holding the 2024 saved session must load the site signed out. The migration drops the old user record entirely and does not leave an undefined one behind.
- **Dependency advisory:** update `websocket-driver` in both lockfiles without major version changes elsewhere.

`TRUST_PROXY_HOPS` is a Render setting for the owner to verify, as described in the launch guide. It is not a code change.

## Constraints

- Follow `AGENTS.md`: public URLs, posts with no status, server-side roles, sanitizing and API contracts stay as they are.
- Browser checks rely on class names such as `.story-card`, `.reader-lead`, `.workspace-nav`, `.editor-grid` and `.results-grid`. Keep them unless a check has to change with the behaviour.
- No new runtime dependencies.
- Stop shipping the old `client/design` preview in production builds.

## How we will know it works

- Backend tests: format validation, missing format treated as Article, filtering with cursors, and format surviving private copies, history and restore.
- A browser check that the 2024 saved session loads the home page.
- Lint, build, and both existing browser suites. Those create and drop a disposable local database, so they need the owner's go-ahead first.
- Screens reviewed at 375, 768 and 1280 px in all three themes, with keyboard navigation and 200% zoom.

## Left to the builder

File layout, CSS organisation, order of pages, the geometric drawings, and exact spacing within the prototypes' proportions.
