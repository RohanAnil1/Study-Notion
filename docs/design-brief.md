# Design brief: Study-Notion as a programme guide

Approved 2026-12-23, and carried over to the Next.js version the same day. Product facts live in [PRODUCT.md](../PRODUCT.md).

**Job.** A self-learner sits down with a limited amount of time and a long playlist. They need to know what to watch now, what fits, and how far is left. Success is reaching the last lecture.

**Central idea.** Lectures are drawn as wide as they are long, on a grid with one row per hour. Choosing "45 min" lights up the lectures that fit.

## Look

- Yellow means navigation and "next". Each course keeps its own colour. A pale, cool background sits behind everything.
- Condensed, compact type, with the lecture number set very large.
- Watched, next, planned and to-go differ by outline and weight as well as colour.
- Light by default, with a matching dark theme on the existing toggle.

## Screens, in build order

1. **Home:** next lecture, time choice, cards due, then the full grid.
2. **Lecture:** video with the tutor, quiz and flashcards in one fixed side column. The current sitting runs below. Finishing a lecture offers the next.
3. **Import:** paste a link, check the videos and total hours, start studying.
4. **Course:** full grid, description, reviews. **Library:** your courses first, then published ones with search and categories.
5. **Review:** flashcards due.
6. **Account menu:** profile, certificates, your Groq key.
7. **Public home:** a real course on the grid, then sign-up.

On phones the grid becomes a list grouped by hour, with a length bar per lecture and the next lecture pinned on top.

## States

No courses yet; back after a gap; course finished; next lecture longer than the time chosen; lectures watched out of order; no known length; failed import; removed video; AI unavailable.

## App changes

- Learners can import playlists. An import is private unless published, and enrols its owner.
- Lecture lengths are stored in seconds everywhere.
- The app works out the next lecture and what fits in the time chosen.

## Will not do

Invented user numbers or testimonials, streaks or guilt messages, AI pop-ups over the video.

## Assumptions

45 minutes is the default sitting. Courses run up to about 300 lectures. Text meets WCAG AA contrast.
