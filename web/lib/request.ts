import 'server-only';

/** True when a request comes from this site's own pages. Browsers always send Origin on a POST. */
export function fromThisSite(request: Request): boolean {
  const origin = request.headers.get('origin');
  try {
    return origin !== null && new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

export const refuse = (status: number, message: string) => Response.json({ message }, { status });
