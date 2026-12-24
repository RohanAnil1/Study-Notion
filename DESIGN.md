---
name: Study-Notion
description: A YouTube course drawn as a programme guide, one row per hour, each lecture as wide as it is long.
colors:
  yellow: "#ffc51f"
  on-yellow: "#14181f"
  ground: "#f3f5f4"
  raised: "#ffffff"
  ink: "#14181f"
  muted: "#4b535f"
  line: "#c9cfcd"
  todo: "#dde3e8"
  todo-hover: "#ccd5dc"
  fits: "#ffe48a"
  fits-edge: "#14181f"
  danger: "#a3201d"
  good: "#0b6b46"
  on-course: "#ffffff"
  course-0-magenta: "#b3266e"
  course-1-blue: "#1f4fd8"
  course-2-green: "#0b7a50"
  course-3-rust: "#b5410f"
  course-4-teal: "#0b6e80"
  ground-dark: "#11151a"
  raised-dark: "#1a2027"
  ink-dark: "#eef1ef"
  muted-dark: "#a9b2bc"
  line-dark: "#353e48"
  todo-dark: "#28303a"
  todo-hover-dark: "#36404c"
  fits-dark: "#5a4a12"
  fits-edge-dark: "#ffe48a"
  danger-dark: "#ff9c96"
  good-dark: "#5fd0a0"
  course-0-fill-dark: "#c02c78"
  course-1-fill-dark: "#2f60ea"
  course-0-text-dark: "#ff93c4"
  course-1-text-dark: "#8facff"
  course-2-text-dark: "#5fd0a0"
  course-3-text-dark: "#ff9d6e"
  course-4-text-dark: "#5cc8dc"
typography:
  display:
    fontFamily: "Archivo, sans-serif"
    fontSize: "clamp(3rem, 7.2vw, 6rem)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "-0.025em"
    fontVariation: "'wdth' 72"
  lecture-number:
    fontFamily: "Archivo, sans-serif"
    fontSize: "8.25rem"
    fontWeight: 800
    lineHeight: 0.8
    letterSpacing: "-0.03em"
    fontVariation: "'wdth' 75"
  headline:
    fontFamily: "Archivo, sans-serif"
    fontSize: "2.125rem"
    fontWeight: 700
    lineHeight: 1.1
    fontVariation: "'wdth' 85"
  title:
    fontFamily: "Archivo, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
  title-small:
    fontFamily: "Archivo, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Archivo, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  block:
    fontFamily: "Archivo, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "34px"
    fontVariation: "'wdth' 80"
  label:
    fontFamily: "Archivo, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
  wordmark:
    fontFamily: "Archivo, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    fontVariation: "'wdth' 80"
rounded:
  none: "0"
  base: "4px"
spacing:
  tight: "0.5rem"
  control: "0.75rem"
  gutter-phone: "1rem"
  group: "1.5rem"
  gutter: "2rem"
  page-top: "2.5rem"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0 1.25rem"
    height: "44px"
  button-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  button-primary:
    backgroundColor: "{colors.course-1-blue}"
    textColor: "{colors.on-course}"
    rounded: "{rounded.base}"
    padding: "0 1.25rem"
    height: "44px"
  button-primary-no-course:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  button-primary-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.ground}"
  field:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0.5rem 0.75rem"
    height: "44px"
  notice:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.base}"
    padding: "0.75rem 1rem"
  notice-bad:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.danger}"
  header-bar:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.on-yellow}"
    padding: "0 2rem"
    height: "64px"
  segment-selected:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.on-yellow}"
    height: "44px"
  block-watched:
    backgroundColor: "{colors.course-1-blue}"
    textColor: "{colors.on-course}"
    typography: "{typography.block}"
    rounded: "{rounded.none}"
    height: "34px"
  block-next:
    backgroundColor: "{colors.yellow}"
    textColor: "{colors.on-yellow}"
    height: "34px"
  block-fits:
    backgroundColor: "{colors.fits}"
    textColor: "{colors.ink}"
    height: "34px"
  block-todo:
    backgroundColor: "{colors.todo}"
    textColor: "{colors.ink}"
    height: "34px"
  time-link:
    backgroundColor: "{colors.fits}"
    textColor: "{colors.ink}"
    padding: "0.1em 0.35em"
---

# Design System: Study-Notion

## Overview

**Creative North Star: "The Listings Page"**

A course is drawn like a page of TV listings. Each row is one hour, each lecture is a block as wide as it is long, and the whole course is on one page. The learner sees what comes next, what fits in the time they have, and how far is left.

The look is flat and compact: a yellow bar, a pale cool ground, ink text, condensed Archivo, thin ink outlines and one strong colour for the course. Rules, columns and space organise the page. The type does the work that pictures and icons do elsewhere.

The system covers the Next.js app in `web/`. Tokens live in `web/app/globals.css`. Light is the default; dark is set by `data-theme="dark"` on the root element and has the same structure.

**Key Characteristics:**
- Time is the grid: width always means length.
- Yellow points to where you are, what you picked and what comes next.
- One flat colour per course, the same on every page.
- States differ by fill, outline and weight as well as colour.
- Flat surfaces, thin outlines, 4px corners, no elevation.

## Colors

Cool neutrals, one loud yellow, and a single strong colour that belongs to the course on screen.

### Primary
- **Listings Yellow** (yellow): the top bar, the phone's bottom bar, the next lecture, and the selected time, tab, study day or rating. The public home page also uses it for its opening and closing bands. Text on it is always the fixed dark ink (on-yellow), in both themes.
- **Pale Listings Yellow** (fits, with fits-edge): lectures that fit the chosen time, the "needs work" stripe, the current transcript line, and links that jump to a minute.

### Secondary
- **Course colours** (course-0-magenta, course-1-blue, course-2-green, course-3-rust, course-4-teal): the course's id modulo 5 picks one, through `data-colour`. It fills watched blocks and the primary button, with white text. The big lecture number uses the same colour; in dark mode it switches to the lighter matching text shade (course-N-text-dark). The magenta and blue fills are slightly lighter in dark mode (course-N-fill-dark), so every fill keeps at least 3:1 against the page.

### Neutral
- **Cool Ground** (ground) and **Raised** (raised): the page, and the few surfaces that sit on it (fields, notices, side panel, flashcard, menu).
- **Ink** (ink): text, outlines, focus, section rules, and the primary button where no course applies.
- **Muted Slate** (muted): supporting text, hour labels, minute marks, placeholders.
- **Hairline** (line): 1px lines between rows of a list.
- **To-go Grey** (todo, todo-hover): lectures still to watch, and hover on rows and choices.
- **Danger** and **Good** (danger, good): real failures, deleting, wrong and right answers. Recording also uses danger.

### Named Rules
**The Yellow Points Rule.** Full yellow is only for navigation, "next", and the option the learner has selected. It is never a general accent, a course colour or an action button. Small exceptions already in the build: selected text, search matches, hover on a minute link, and the wordmark on a certificate.

**The One Course, One Colour Rule.** A page about a course uses that course's colour and no other. Lists of courses may show several, one per course. Course colour never signals success, failure or importance.

**The Two Themes Rule.** Every colour comes from a token with a value for both themes. Normal text keeps at least 4.5:1. White on the course fills measures 5.3:1 to 6.6:1, muted text on the ground 7.1:1 light and 8.5:1 dark, and ink on yellow 11.2:1.

## Typography

**Display Font:** Archivo (with sans-serif)
**Body Font:** Archivo (with sans-serif)

**Character:** One variable font, bundled with its licence in `web/app/fonts`. Narrow widths give it the voice of a listings page; body text stays at normal width. Set width with `font-stretch`.

### Hierarchy
- **Display** (800, clamp(3rem, 7.2vw, 6rem), 0.92, 72% wide): the public home page's main heading only. Its section headings are clamp(2rem, 4vw, 3.25rem) at 76%.
- **Lecture number** (800, 8.25rem, 0.8, 75% wide): beside the next lecture on Home, 5rem on phones. The lecture page uses 6rem and 4rem.
- **Headline** (700, 2.125rem, 1.1, 85% wide): the page heading; 1.625rem on phones.
- **Title** (700, 1.25rem, 1.3): main sections, the grid's title and quiz questions. A flashcard's question is 1.5rem at 90% wide.
- **Small title** (700, 1rem, 1.3): side lists and the time choice.
- **Body** (400, 0.9375rem, 1.45): everything else. Longer text stops at 65ch to 70ch.
- **Block** (400, 0.8125rem, 80% wide): titles inside the grid. The number is bold.
- **Label** (400, 0.75rem): hour names and minute marks only.

### Named Rules
**The Number Leads Rule.** The lecture number is the largest thing on a study page. It sits beside the title, never above it.

**The Plain Heading Rule.** A heading starts its own section. No small label, category or counter goes above it, and supporting text goes below. Text is in sentence case, never spaced capitals.

**The Steady Figures Rule.** Times, counts and lengths use tabular figures.

## Layout

Pages run the full width with 2rem side gutters, 1rem on phones. Text and form pages have a maximum width and stay on the left. Lists use rows and rules, with room between groups.

Home has three columns: the next lecture, the time choice (400px) and what else is waiting (300px), then the full-width grid. Below 1160px the next lecture takes its own row. The lecture page puts the study panel in a fixed 420px column beside the video; below 1100px it moves under the video.

At 719px and below, everything becomes one column. The main links move to a yellow bar fixed at the bottom, and pages leave room for it and the phone's safe area.

**The Fit-the-Course Rule.** Layouts must hold from one lecture to about 300. Long titles are cut off inside blocks on desktop and wrap on phones.

## Elevation & Depth

There are no drop shadows, gradients, glass or blur. Raised surfaces are told apart by a slightly different fill and a 1.5px ink outline.

In code, `box-shadow: inset` draws outlines inside grid blocks and the bar under the current link, so they take no space. It is not elevation. The ring around the microphone while recording is a status signal.

**The Flat Page Rule.** Nothing floats. The "needs work" stripe is the only patterned fill, because it has to read without colour.

## Shapes

Corners are small and even (4px) on buttons, fields, notices, choices and the panel. Grid blocks, bars and page bands have square corners. Joined controls round only their outer corners.

Lines have two weights: 1.5px ink for controls and major sections, and 1px hairline between list rows. The current link gets a thick ink bar. Icons are few, simple line drawings that take the text colour.

## Components

### Buttons
- **Shape:** 4px corners, at least 44px tall, bold text, 1.25rem side padding.
- **Primary:** the course colour with white text, or ink where there is no course.
- **Secondary:** transparent with a 1.5px ink outline.
- **Hover / Focus:** both turn ink with ground-coloured text over 150ms. Focus is a 3px outline, 2px away.
- **Busy:** faded to 60%, and the label says what is happening, such as "Creating the course…".
- **On yellow:** use the fixed dark fill with white text, as in "Import a playlist".

### Inputs / Fields
- **Style:** raised fill, 1.5px ink outline, 4px corners, at least 44px tall. The label is above the field, in weight 600.
- **Focus:** the same 3px outline as everything else.
- **Error:** a notice near the field says what went wrong and what to do.

### Choices
The time choice is one joined control with four equal parts; study days and ratings are separate squares. They are real radio buttons or checkboxes. The selected part is yellow and weight 800. Hover is grey or a stronger outline.

### Navigation
A 64px yellow bar with the wordmark, main links, import, theme and account. The current page has an ink bar under its link. On phones the top bar is 56px and four links sit at the bottom, with the current bar along their top edge. Pages outside the app keep a plain yellow bar with only the wordmark.

### Hour grid
The signature of the product, used on Home, the course page and the public home page.

- **Scale:** one 36px row per hour, with minutes 0 to 60 along the top. Block width is the lecture's length.
- **Crossing the hour:** the lecture splits into two pieces. The wider piece carries the title, the accessible name and the keyboard stop.
- **Watched:** course colour, white text, no outline.
- **Next:** yellow, 3px ink outline, weight 800.
- **Fits:** pale yellow, 1.5px outline.
- **To go:** grey, no outline.
- **What you know:** "Known well" is solid course colour, "Getting there" is outlined with a thick base line, "Needs work" is striped with an outline and bold text, and "Not practised" is grey.
- **Legend:** always names the states in use. Screen readers hear the lecture, its length and its state. High-contrast mode gets its own borders.
- **Narrow blocks:** the title goes first, then the number. Both stay available to screen readers and in the tooltip.
- **Phone:** a list grouped by hour, with rows at least 48px tall. A 4px line shows each lecture's length. Full hours already watched fold into one button. Watched lectures in the current hour shrink to 44px number squares.

**The One Moment Rule.** Choosing a time lights the lectures that fit, one after another: 180ms each, 35ms apart. It plays only after the learner chooses, never on page load. This is the only authored motion. The pulse while recording and short button colour changes are feedback. Reduced motion removes them all, and the result is still shown and announced.

### Course shape
A small version of the grid without words, for the library, import and certificates. Watched lectures are solid course colour and the rest are a 34% tint. Rows get thinner in long courses.

### Study panel
An outlined panel with three tabs: Tutor, Practice and Transcript. The selected tab is yellow. The panel follows the page on desktop and scrolls inside itself. Links to a minute are bold on pale yellow.

### Quiz and flashcards
- **Answers:** full-width outlined rows, at least 48px tall. The right answer gets a thick solid green outline and a tick; a wrong choice gets a thick dashed red outline and a cross. The explanation follows in words. The question comes first, with its place in the quiz below it.
- **Flashcard:** one outlined surface, because it stands for a real card. Four equal buttons grade it and say when it returns.

### Notices
Outlined in ink on the raised fill. Only a real failure turns the outline and text red.

**The Limits Are Not Errors Rule.** Reaching a daily limit is shown as a neutral notice. It says when more arrives, how to continue, and what still works. The learner's unsent question is kept.

## Do's and Don'ts

### Do:
- **Do** draw lecture length to scale wherever a course is shown.
- **Do** give every state a second sign besides colour: fill pattern, outline, weight, mark or words.
- **Do** make controls at least 44px tall, and 48px for lecture rows on phones. A minute link standing alone looks smaller but has a 44px touch area.
- **Do** keep focus at 3:1 or more against whatever it sits on, in both themes. On yellow it is the fixed dark ink, on a course fill it is white, and on the next lecture it sits inside that block's own outline.
- **Do** check new colours in both themes before adding a token.
- **Do** show real numbers from the learner's course, including how much is left.
- **Do** use plain words after a gap, such as "Last sitting, 4 days ago".

### Don't:
- **Don't** use yellow for decoration or for action buttons.
- **Don't** give a course a second colour or use a course colour for a state.
- **Don't** put small labels above headings.
- **Don't** add shadows, gradients, glass or a second pattern.
- **Don't** use cards to lay out a page. Use rows, rules and columns.
- **Don't** invent numbers, testimonials or activity, and don't add streaks or guilt messages.
- **Don't** show a daily limit in red.
- **Don't** add entrance effects or a second authored animation.
- **Don't** cover the video with AI prompts.
