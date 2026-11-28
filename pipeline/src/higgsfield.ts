/**
 * Minimal Higgsfield REST client (no SDK), used only when IMAGE_PROVIDER=higgsfield.
 * Docs: https://docs.higgsfield.ai
 *
 * Every generation is async: POST to a model endpoint → { request_id, status_url },
 * then poll GET /requests/{id}/status until a terminal status.
 */

const BASE = (process.env.HF_BASE_URL ?? 'https://api.higgsfield.ai').replace(/\/$/, '');

function credentials(): string {
  const combined = process.env.HF_CREDENTIALS;
  if (combined) return combined;
  const id = process.env.HF_API_KEY_ID;
  const secret = process.env.HF_API_KEY_SECRET;
  if (id && secret) return `${id}:${secret}`;
  throw new Error('Higgsfield credentials missing: set HF_API_KEY_ID and HF_API_KEY_SECRET in pipeline/.env');
}

export type HfStatus = 'queued' | 'in_progress' | 'completed' | 'failed' | 'nsfw' | 'canceled';

export interface HfRequest {
  status: HfStatus;
  request_id: string;
  status_url?: string;
  error?: string;
  images?: { url: string }[];
  video?: { url: string };
}

async function hf<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Key ${credentials()}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...init.headers,
    },
  });
  const text = await res.text();
  if (!res.ok) {
    const hint =
      res.status === 401 ? ' (check your API key)' :
      res.status === 402 ? ' (out of credits?)' :
      [404, 423, 503].includes(res.status) ? ' (model not available to this account?)' : '';
    throw new Error(`Higgsfield ${res.status}${hint}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as T;
}

/** Submit a generation. `endpoint` is a model path like "higgsfield-ai/soul/v2/standard". */
export function submit(endpoint: string, body: unknown, idempotencyKey: string): Promise<HfRequest> {
  return hf<HfRequest>(`${BASE}/${endpoint.replace(/^\//, '')}`, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

/** Poll until completed. Calls onStatus on every change. Throws on failed/nsfw/canceled/timeout. */
export async function waitFor(
  req: HfRequest,
  onStatus: (s: HfStatus) => void = () => {},
  { intervalMs = 3000, timeoutMs = 15 * 60_000 } = {},
): Promise<HfRequest> {
  const url = req.status_url ?? `${BASE}/requests/${encodeURIComponent(req.request_id)}/status`;
  const deadline = Date.now() + timeoutMs;
  let last: HfStatus | undefined;
  let cur = req;
  for (;;) {
    if (cur.status !== last) onStatus((last = cur.status));
    if (cur.status === 'completed') return cur;
    if (cur.status === 'failed') throw new Error(`Higgsfield generation failed${cur.error ? `: ${cur.error}` : ''}`);
    if (cur.status === 'nsfw') throw new Error('Higgsfield flagged the output as NSFW (credits refunded); try rewording the shot');
    if (cur.status === 'canceled') throw new Error('Higgsfield request was canceled');
    if (Date.now() > deadline) throw new Error(`Higgsfield timed out after ${Math.round(timeoutMs / 60000)} min`);
    await new Promise((r) => setTimeout(r, intervalMs));
    try {
      cur = await hf<HfRequest>(url);
    } catch (err) {
      // Transient network/5xx errors: keep polling. Auth errors are fatal.
      if (/Higgsfield 40[134]/.test((err as Error).message)) throw err;
    }
  }
}
