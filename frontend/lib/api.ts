const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const SKIP_REFRESH_PATHS = new Set([
  '/auth/refresh',
  '/auth/login',
  '/auth/register',
]);

let refreshPromise: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

async function request(path: string, opts: RequestInit = {}): Promise<Response> {
  return fetch(`${API}${path}`, {
    ...opts,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...opts.headers,
    },
  });
}

export async function api(
  path: string,
  opts: RequestInit = {},
): Promise<Response> {
  const res = await request(path, opts);

  if (res.status === 401 && !SKIP_REFRESH_PATHS.has(path)) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return request(path, opts);
    }
  }

  return res;
}
