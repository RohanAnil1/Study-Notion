---
version: 1
slug: "web-app-study-page-tsx"
primary_target: "web/app/(study)/page.tsx"
related_targets: ["web/components/course-guide.tsx","web/app/globals.css"]
---

# Home (learner's guide)

Mode: Operate. Audience: a self-learner returning to a long playlist, often after a gap, with limited time.
Task: start the next lecture; see what fits in this sitting; see how much is left.
Content: real lecture titles and lengths. Range: 1 to about 300 lectures, 3 to 54 minutes each, one or a few courses.
Constraints: Next.js app in web/, CSS Modules with tokens in web/app/globals.css. No guilt messages, no ranking. Controls appear only once they work.
States: no courses, not started, returning after a gap, finished, lecture longer than the sitting, unknown length, out of order.
Full plan: docs/design-brief.md

## Direction contract

THESIS: The course is a programme guide. Every lecture is a block as wide as it is long, so the learner sees what fits tonight. Refuses the dashboard of equal course cards with progress bars.

OWN-WORLD: Listings yellow for navigation and "next"; one flat channel colour per course; pale cool ground, ink text; Archivo in condensed widths; square 4px corners; 1.5px ink outlines; no shadows, gradients or glass. Watched, next, planned and to-go differ by fill, outline and weight.

STORY: "This is my next lecture, these fit in the time I have, and this is the whole distance." Then press play.

FIRST VIEWPORT: Yellow bar on top. Below it three columns: lecture number at about 130px with title and Play; the time choice with its result; what else is waiting. Under them the full-width grid, one 36px row per hour, minutes along the top. Primary action sits under the title at left. Signature interaction: choosing a time lights the lectures that fit, in order.

FORM: The Listings Page, position 3 on the grounded list. seed:d821533d82dd7120. Approved sketch: .impeccable/mocks/decision/listings.html

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
