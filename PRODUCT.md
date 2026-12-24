# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Self-learners working through long YouTube playlists on their own, without a teacher, a class, or a deadline to keep them going. Their job is to get to the end of a course they chose for themselves.

Everyone must be 18 or over, because Gemini's terms require it. Any learner can also publish a course for others.

## Product Purpose

Study-Notion turns a YouTube playlist into a course a learner can finish. Success means the learner reaches the last lecture. The tutor, practice and voice study support that by knowing what is said in each lecture, minute by minute.

## Positioning

A playlist only lists videos. Study-Notion keeps the learner's place in it: which lecture is next, how much is done, how much is left, and what is due for review.

## Operating Context

- Source material is YouTube. Lectures are embedded videos with the title, description and duration taken from the playlist.
- Courses are long and lectures are short: the two real courses have 93 and 37 lectures, averaging about 8 minutes, from 3 to 54 minutes.
- Study happens in repeated sittings, so returning after a gap is the normal case, not an exception.

## Capabilities and Constraints

There are two versions in this repository. The Flask app in the root is kept as a reference. The new version is the Next.js app in `web/`, and everything below is about that one.

Built:

- Home: next lecture, what fits in 15 to 60 minutes, a finish date from the learner's own study days, and the whole course as a grid.
- Any learner can import a playlist. The import is private to them unless they share it in the library.
- The video resumes at the exact second. Finishing a lecture can be undone.
- Lecture text is read automatically by Gemini from the YouTube link, with pasting as the fallback.
- A tutor beside the video that cites minutes; quizzes, flashcards and a map of what the learner knows; asking and answering aloud.
- Library, course page with "find where something was explained", reviews, certificates, account, privacy page and public home page.
- The site's Groq key gives each learner a small daily allowance. Learners can add their own key for more.
- Light and dark themes and phone layouts throughout.

Tested with real services on 2026-12-24: Gemini reading lectures (compared with YouTube's own transcript at 75 points, up to 54 minutes in: 72 matched, each within 5 seconds), Groq tutor, quizzes, marking and speech, and the YouTube player. Built but only tested with stand-ins: YouTube playlist imports, Google sign-in.

Left behind from the Flask app: leaderboard and XP, the media manager, module and lesson screens, separate instructor accounts.

Constraints:

- Next.js on Vercel's free plan: 5 minutes per request, one scheduled job a day, non-commercial use only. Postgres on Neon.
- Groq's free plan allows about 100 requests a day per model for the whole site, so anything made from a video is made once and shared.
- Gemini's free plan reads 8 hours of public YouTube video a day. Offering the app in the EEA, UK or Switzerland needs its paid plan.
- Watching, progress and saved practice must keep working when an AI limit is reached.

Undecided: pricing, and whether imported playlists can be shared by link.

## Brand Commitments

- Name: Study-Notion.
- The look is the programme guide in `docs/design-brief.md`. The Flask app's look (near-black, violet and cyan gradients, glass cards) is not binding.

## Evidence on Hand

- Two real imported courses, copied from the Flask app: "Python tutorial for beginners" (93 lectures) and "HTML & CSS tutorial for beginners" (37 lectures).
- No testimonials, user numbers, partner logos, completion rates or press. Do not invent any.

## Product Principles

1. The next lecture is always one action away.
2. Show the whole distance honestly: what is done and what is left, even when what is left is a lot.
3. Coming back after a gap is normal. Never punish it.
4. AI supports studying; it never stands between the learner and the lecture.
5. Progress belongs to the learner. Ranking against others is opt-in viewing.
