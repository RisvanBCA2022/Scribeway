# Current handoff

Phases 1 to 4 of the Blocks redesign are built: the [look, formats and reading settings](../superpowers/specs/2026-12-25-blocks-redesign-design.md), [reviews and guides](../superpowers/specs/2026-12-25-reviews-and-guides-design.md), [listing pages and replies](../superpowers/specs/2026-12-25-pages-and-replies-design.md), and [owner and site settings](../superpowers/specs/2026-12-25-site-settings-design.md). Backend tests, lint, the client build, `test:release` and `features-check` passed on Node 22 against temporary databases. The optional restore drill was not run. Existing posts still need formats chosen. A page explaining the review scale needs the owner's words. New accounts need the owner's approval to write. Public site creation and payments are not planned yet.

## Earlier work

See [development progress](../../DEVELOPMENT_PROGRESS.md) for the December 2026 publishing and reading-list changes, checks and open work. Release timing and editor workflows were exercised against isolated MongoDB and Chrome. The Node 24 pass adds linked series, cursor pagination, reusable images, owner activity and atomic reactions. See the handoff for measured query costs, current test evidence and remaining staging gaps.

## Earlier baseline

No unfinished implementation task was identified during documentation initialization. The [platform audit](../platform-audit.md) records implemented capabilities, known limits, and proposed extensions. Its suggestions are not scheduled commitments.

Live deployment, provider sign-in, email delivery, bucket permissions, and recovery objectives are unverified by this checkout. For release work, use the staging and operator checks in the [launch guide](../launch.md).

## When leaving significant work unfinished

Replace the opening handoff with the current objective, completed and remaining work, relevant source paths, decisions, checks actually run and their results, blockers, and the next concrete step. Remove the entry when it is resolved.
