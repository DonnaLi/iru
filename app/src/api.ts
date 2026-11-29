import type { AppState, CreateDraftRequest, Draft, UpdateDraftRequest } from '../../server/shared';

/** Client for the IRU API (server/). In dev, Vite proxies /api to it. */

const tz = () => new Date().getTimezoneOffset();

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  state: () => call<AppState>('GET', `/state?tz=${tz()}`),
  createDraft: (req: Omit<CreateDraftRequest, 'tzOffset'>) => call<Draft>('POST', '/drafts', { ...req, tzOffset: tz() }),
  draft: (id: string) => call<Draft>('GET', `/drafts/${id}`),
  update: (id: string, patch: UpdateDraftRequest) => call<Draft>('PATCH', `/drafts/${id}`, patch),
  newHook: (id: string) => call<Draft>('POST', `/drafts/${id}/hook`),
  render: (id: string) => call<Draft>('POST', `/drafts/${id}/render`),
  schedule: (id: string, scheduledAt?: string) => call<Draft>('POST', `/drafts/${id}/schedule`, { scheduledAt }),
  reset: () => call<{ ok: true }>('POST', '/reset'),
};
