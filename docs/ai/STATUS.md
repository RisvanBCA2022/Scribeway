# Current handoff

Phases 1 to 4 of the Blocks redesign are built: the [look, formats and reading settings](../superpowers/specs/2026-12-25-blocks-redesign-design.md), [reviews and guides](../superpowers/specs/2026-12-25-reviews-and-guides-design.md), [listing pages and replies](../superpowers/specs/2026-12-25-pages-and-replies-design.md), and [owner and site settings](../superpowers/specs/2026-12-25-site-settings-design.md). Backend tests, lint, the client build, `test:release` and `features-check` passed on Node 22 against temporary databases. The optional restore drill was not run. Existing posts still need formats chosen. The page explaining the review scale stays hidden until the owner writes it in Site settings. New accounts need the owner's approval to write, and newly approved writers [submit posts for review](../superpowers/specs/2026-12-25-post-review-design.md). Readers can [ask to write](../superpowers/specs/2026-12-25-write-requests-and-scoring-design.md). A [notification bell](../superpowers/specs/2026-12-25-notifications-design.md) covers requests, reviews and comment replies. There are no emails for them. New images can go to [Cloudinary](../superpowers/specs/2026-12-25-image-storage-design.md), because Firebase Storage no longer has a free plan. The owner added `CLOUDINARY_URL` locally and the Site settings test passed on the real account. The owner confirmed a real upload works locally. The variable on Render is still to be added. Articles support [galleries, videos, coloured code and larger photos](../superpowers/specs/2026-12-25-rich-articles-design.md), and search ranks the best match first. Real YouTube and Vimeo playback has not been checked. [Search details, policy pages, comment reports, reader interests and subject pages](../superpowers/specs/2026-12-25-launch-interests-subjects-design.md) are built. The owner still has to finish and publish the privacy and terms text. Email notifications and a newsletter wait on the owner. Public site creation and payments are not planned yet.

## Earlier work

See [development progress](../../DEVELOPMENT_PROGRESS.md) for the December 2026 publishing and reading-list changes, checks and open work. Release timing and editor workflows were exercised against isolated MongoDB and Chrome. The Node 24 pass adds linked series, cursor pagination, reusable images, owner activity and atomic reactions. See the handoff for measured query costs, current test evidence and remaining staging gaps.

## Earlier baseline

No unfinished implementation task was identified during documentation initialization. The [platform audit](../platform-audit.md) records implemented capabilities, known limits, and proposed extensions. Its suggestions are not scheduled commitments.

Live deployment, provider sign-in, email delivery, bucket permissions, and recovery objectives are unverified by this checkout. For release work, use the staging and operator checks in the [launch guide](../launch.md).

## When leaving significant work unfinished

Replace the opening handoff with the current objective, completed and remaining work, relevant source paths, decisions, checks actually run and their results, blockers, and the next concrete step. Remove the entry when it is resolved.
