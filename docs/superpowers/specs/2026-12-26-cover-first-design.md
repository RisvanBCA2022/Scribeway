# Cover first

Status: chosen by the owner on 26 December 2026 from three mock-ups, "A with cover colours". It replaces the large areas of format colour from the Blocks look. Type, square blocks, themes and page structure stay. Commit `4badeb7` is the last version with the earlier look.

## Decisions

- Cover art fills the lead stories and the top of every article, with the headline over a dark gradient. A post without a cover uses its format drawing in the same place.
- Format colours remain as small squares beside the format name, in the menus and in the placeholders. They no longer fill whole blocks.
- A score is a ring on the cover. The ring's colour follows the score: green from 8, amber from 6, red below. The number is always written, so colour is never the only signal.
- An article takes its accent from its cover: rating bars, quotations, the reading bar and the shade behind the headline. The browser finds one main colour when the writer sets a cover, and only that colour is stored, as `imageColor`. Greyscale covers and older posts use the ordinary accent.
- The stored colour is never used as it is. `shared/coverColor.js` moves its lightness until text reaches a contrast of 4.5 to 1 on the lightest and darkest surfaces it can sit on.

## Limits

A picture chosen from another site's address gets a colour only if that site allows reading it. Firebase images do not.
