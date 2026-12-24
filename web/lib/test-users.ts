/** Accounts for local development only. See `testSignIn` in lib/auth.ts. */
export const TEST_PASSWORD = 'local-test-only';

export const TEST_USERS = [
  { key: 'you', email: 'you@study-notion.test', name: 'You', about: 'Your own courses, copied from the Flask app' },
  { key: 'returning', email: 'returning@study-notion.test', name: 'Returning learner', about: '31 lectures in, last studied 4 days ago' },
  { key: 'new', email: 'new@study-notion.test', name: 'New learner', about: 'No courses yet' },
  { key: 'finished', email: 'finished@study-notion.test', name: 'Finished learner', about: 'Every HTML & CSS lecture watched' },
  { key: 'long', email: 'long@study-notion.test', name: 'Long lecture next', about: 'The next lecture runs 54 minutes' },
] as const;
