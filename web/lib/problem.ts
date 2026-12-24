/** Something went wrong in a way the learner can act on. The message is safe to show as it is. */
export class Problem extends Error {}

/** The message to show for any error, without leaking internal details. */
export function explain(error: unknown, otherwise: string): string {
  if (error instanceof Problem) return error.message;
  console.error(error);
  return otherwise;
}
