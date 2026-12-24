import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { getDb } from './db/index.ts';
import * as schema from './db/schema.ts';

export const googleSignIn = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/** Test accounts exist only under `next dev`. A production build always has NODE_ENV=production. */
export const testSignIn = process.env.NODE_ENV === 'development';

/** On Vercel the live address is known, so BETTER_AUTH_URL is only needed for a custom domain. */
const live = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const siteUrl = process.env.BETTER_AUTH_URL || (live ? `https://${live}` : 'http://localhost:3000');

async function create() {
  if (process.env.NODE_ENV === 'production' && !process.env.BETTER_AUTH_SECRET)
    throw new Error('BETTER_AUTH_SECRET is not set.');

  return betterAuth({
    appName: 'Study-Notion',
    secret: process.env.BETTER_AUTH_SECRET || 'only-for-local-development-not-a-real-secret',
    baseURL: siteUrl,
    database: drizzleAdapter(await getDb(), { provider: 'pg', schema }),
    advanced: { database: { generateId: 'uuid' } },
    user: { additionalFields: { adultConfirmedAt: { type: 'date', required: false, input: false } } },
    socialProviders: googleSignIn
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {},
    emailAndPassword: { enabled: testSignIn, disableSignUp: true },
    plugins: [nextCookies()], // must stay last
  });
}

let auth: ReturnType<typeof create> | undefined;
export const getAuth = () => (auth ??= create());
