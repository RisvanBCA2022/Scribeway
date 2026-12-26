# Images, galleries, videos, coloured code and search

Status: the owner asked for this on 25 December 2026, with no new paid service or API key. Email features wait.

## Images

- Writers can pick files of up to 25 MB. The browser shrinks JPEG, PNG, WebP and AVIF files over 500 KB to at most 2560 pixels on the long side (800 for profile photos) and saves them as WebP. It keeps the original if that is smaller.
- Shrinking would freeze an animation, so animated files are sent as they are, up to the stored limit of 8 MB for articles and 2 MB for profile photos.
- Images go in at the cursor on their own line. Writers can use the toolbar, paste or drag them in. Up to 12 can be added at once, as a gallery or one below another.
- Clicking an image in the editor opens its description, size and remove options. Sizes are a third, half or full width, and phones always use full width.
- A gallery is one paragraph with the `box-gallery` class, so it stays readable without scripts. Inside a spoiler or note box, images keep that box instead.
- Readers can enlarge any article image and step through a gallery with buttons or arrow keys.

## Videos

- A line that holds only a YouTube or Vimeo link, or an https link to an .mp4 or .webm file, becomes a player. A link with its own wording stays a link.
- Articles store the plain link, never an embed. The YouTube or Vimeo player loads after the reader presses play. YouTube's preview picture loads with the page.

## Code

Code blocks are coloured in the reader's browser. The language is detected, and a block stays plain when the guess is weak. The library loads only on articles that contain code.

## Search

Every word must appear in the title, subject, tags, summary or text. The search page puts the best match first, with title matches ahead of text matches. Latest and oldest order stay available, and the API keeps its date order unless `sort=relevance` is sent. HTML tag names no longer count as matches.

## Left out

Unused image cleanup would delete files through the Cloudinary API, and a wrong guess would break an article. It is not worth that risk while there are few images.
