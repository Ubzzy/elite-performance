# 0009. No third-party exercise photos or videos (diagram and technique guide instead)

- Status: Accepted
- Date: 2026-12-26

## Context

Exercise apps usually show photos, GIFs or embedded videos. Good media is expensive to produce, third-party media comes with licence terms that are easy to break in a public repository, and embedding video platforms adds tracking and third-party requests. Inaccurate or mismatched media is worse than none.

## Decision

The exercise detail view (`src/components/training/exercise-detail-dialog.tsx`) shows:

- a body diagram that highlights the exercise's primary and secondary muscles, reusing the original muscle-map figure ([0008](0008-svg-muscle-map-weighted-activity.md));
- a written technique guide and common mistakes, written for this project, plus the muscles worked, substitutes, the movement limitations it should be avoided with, and the user's own history with the exercise;
- a note that the guides are written for this app and that an exercise causing pain should be stopped.

No exercise images, GIFs or video embeds are included.

## Alternatives considered

- **Licensed stock media.** Cost and licence tracking per asset.
- **Embedding public videos.** Third-party requests and tracking, links that can disappear, and no control over quality.
- **Generating illustrations.** Quality and accuracy can't be guaranteed for technique instruction.

## Consequences

- No media licences to manage, no third-party requests from the library, and a small bundle.
- Users who learn best from video must look elsewhere; the app doesn't link out.
- The text has not been reviewed by a certified coach; it is written to be conservative.
