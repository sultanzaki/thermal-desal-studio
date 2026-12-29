/** `keepOnExpiry`: do not navigate to /login on 401 (used while editing, so unsaved work is never thrown away). */
export async function api<T = unknown>(method: string, url: string, body?: unknown, opts: { keepOnExpiry?: boolean } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  } catch { throw new Error('Cannot reach the server. Check your connection and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/') && !opts.keepOnExpiry) { window.location.assign('/login'); }
    if (res.status === 401 && opts.keepOnExpiry) throw Object.assign(new Error('Your session has expired. Sign in again in another tab, then click Save — your changes are still here.'), { status: 401 });
    throw Object.assign(new Error(data.error || `Request failed (${res.status}).`), { status: res.status });
  }
  return data as T;
}

/** Shows a short confirmation/error message (rendered by <Toaster/>). */
export function toast(text: string, kind: 'ok' | 'error' = 'ok') {
  window.dispatchEvent(new CustomEvent('ui:toast', { detail: { text, kind } }));
}
