# Study-Notion

Turns a YouTube playlist into a course you can finish. Next.js, TypeScript and Postgres.

## Run it on your computer

You need Node 24 or newer. Run these in `web/`:

```
npm install
npm run db:seed
npm run dev
```

Then open http://localhost:3000 and pick a test account. `npm run dev` trusts the same certificates as your system, because antivirus programs such as Kaspersky re-sign secure connections and Node would otherwise refuse them. The database is a local Postgres in `.data/`, so there is nothing else to install.

`db:seed` copies the two courses from the Flask app's `instance/app.db`, which it only reads. It won't touch an existing local database unless you add `-- --reset`.

## Keys

Copy `.env.example` to `.env.local` and fill in what you need. The file says where to get each key.

## Checks

```
npm test                # logic, data access, sign-in safety
npm run typecheck
npm run test:browser    # every main flow in Microsoft Edge, with stand-ins for YouTube, Gemini and Groq
```

With real keys in `.env.local`:

```
npm run check:keys -- "https://www.youtube.com/playlist?list=..."   # takes one short lecture through every service
npm run check:transcripts                                           # reads a short, a medium and a 54-minute lecture
```

## Launch on Vercel

Vercel builds a new project from `main`, so the app has to be on `main` first.

1. In Vercel, import the repository, set **Root Directory** to `web`, and add the names from `.env.example` as environment variables. Leave out `DATABASE_URL`, and `BETTER_AUTH_URL` unless you have your own domain. Use a different long random text for each of the three secrets.
2. Deploy. This first build stops at the database step, because there is no database yet.
3. Install Neon from the Vercel Marketplace and connect it to the project, for the Production environment only. Otherwise preview builds would change the live tables. It sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Pick the region closest to the functions.
4. In Google Cloud, create an OAuth client for a web application. Its redirect address is `https://YOUR-ADDRESS/api/auth/callback/google`. Add its ID and secret in Vercel.
5. Redeploy. The build creates or updates the tables first, then builds the app.

Google sign-in works at the live address only, not on preview deployments. The daily job in `vercel.json` reads lectures that were left waiting.

Limits to know about: Vercel's free plan is for non-commercial use, and offering the app in the EEA, UK or Switzerland needs Gemini's paid plan.

## Where things are

| Folder | What it holds |
|---|---|
| `app/` | Pages and server actions |
| `components/` | The course grid, header and small controls |
| `lib/study.ts` | Next lecture, what fits, and the hour grid |
| `lib/courses.ts`, `lib/catalog.ts` | Courses and progress, always limited to what the signed-in learner may see |
| `lib/ai/` | The only place that calls Groq or Gemini for text, plus daily limits and learners' own keys |
| `lib/tutor/`, `lib/practice/`, `lib/voice/` | Tutor answers and their minutes, quizzes and cards, speech |
| `lib/transcripts/` | Turning a YouTube link into timed text |
| `lib/db/` | Schema and connection. After changing the schema, run `npm run db:generate` |
| `proxy.ts` | The security policy sent with every page |
