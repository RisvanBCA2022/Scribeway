# Reviews and guides: phase 2

Status: the owner asked on 25 December 2026 to continue with the later phases. The look comes from the approved Blocks prototypes for the review, guide and home pages. The smaller decisions below are the builder's and can be changed.

## Why

A review should give its verdict at a glance, and a guide should remember what the reader has finished. These are the features the owner first asked for.

## What readers get

- **Reviews:** a panel with the score out of 10, a short verdict, a score breakdown, good and not so good points, platforms, what it was tested on, and where the copy came from. The score also shows on home tiles, the Latest list and story cards.
- **Guides:** checklists inside the article, with a progress bar on each list and counts in the contents. Ticks save in the browser. Signed-in readers keep them on their account.
- **Home:** "Pick up where you left off" lists unfinished checklists. It is hidden when there are none.
- **Any post:** spoiler boxes that stay closed until opened, and note boxes for things that are easy to miss.
- **Subject:** a review or guide can name what it is about, such as a game. Posts with the same subject link to each other.
- **Search engines:** scored reviews carry Review markup.

## Decisions

| Decision | Reason |
| --- | --- |
| Checklists, notes and spoilers are written in the article body | Authors can put several in one guide, next to the text they belong to. A separate form would split the guide in two. |
| Review details are optional fields, including the score | A draft can be saved half finished. Without a score there is no number and no Review markup. |
| Scores run from 0 to 10 with one decimal | Matches the prototype. |
| A tick is stored by its section heading and item text | Reordering or adding items keeps ticks. Rewording an item clears that one tick. |
| Ticks made signed out join the account at sign-in | Nothing a reader ticked is lost. After that the account copy is used. |
| Spoiler text is left out of excerpts, descriptions and the contents list | A closed box is no use if a card gives it away. |

## Constraints

- Review fields, subject and checked version follow every path other editorial fields do: private copies, history, restore, duplicate and tab recovery.
- Only published posts accept or list progress. A reader can read and change only their own.
- No new dependencies.

## Not included

A page explaining how scores work, which needs the owner's own words. Reader ratings, galleries, maps, and progress on anything other than checklists.
