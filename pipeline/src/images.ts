import type { AspectRatio } from '../types.ts';
import { submit, waitFor } from './higgsfield.ts';

/**
 * Text-to-image providers. Pick with IMAGE_PROVIDER:
 *   pollinations  free, no key, rate-limited, best-effort (default; good for dev)
 *   fal           FLUX.1 schnell, ~$0.003/image, needs FAL_KEY
 *   higgsfield    SOUL V2, uses Higgsfield credits, needs HF_API_KEY_ID/SECRET
 * Every provider returns raw image bytes; stitching crops to the exact frame size.
 */

export type Provider = 'pollinations' | 'fal' | 'higgsfield';
export const PROVIDER = (process.env.IMAGE_PROVIDER ?? 'pollinations') as Provider;

const SIZES: Record<AspectRatio, { w: number; h: number; fal: string }> = {
  '9:16': { w: 720, h: 1280, fal: 'portrait_16_9' },
  '1:1': { w: 1024, h: 1024, fal: 'square_hd' },
  '16:9': { w: 1280, h: 720, fal: 'landscape_16_9' },
};

export async function generateImage(prompt: string, aspect: AspectRatio, seed: number): Promise<Buffer> {
  return limit(() => withRetry(() => providers[PROVIDER](prompt, aspect, seed)));
}

const providers: Record<Provider, (p: string, a: AspectRatio, seed: number) => Promise<Buffer>> = {
  async pollinations(prompt, aspect, seed) {
    const { w, h } = SIZES[aspect];
    const token = keyUsable() ? process.env.POLLINATIONS_TOKEN : undefined;
    // Keys (sk_…) only work on the gen.* API; the legacy host is the anonymous free tier.
    const url = new URL(
      token
        ? `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}`
        : `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}`,
    );
    url.search = new URLSearchParams({ width: String(w), height: String(h), seed: String(seed), model: 'flux', nologo: 'true' }).toString();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
    if (res.status === 402 || res.status === 429) {
      const body = await res.text();
      if (token && /INSUFFICIENT_BALANCE|Balance too low/i.test(body)) {
        // The key's pollen is used up: drop to the anonymous free tier (slower, watermarked)
        // for a while instead of retrying a request that can't succeed.
        keyExhaustedUntil = Date.now() + 30 * 60_000;
        console.warn('⚠ Pollinations key balance too low: using the free anonymous tier (1 image / 45 s, watermark) for 30 min. Top up or complete a quest at enter.pollinations.ai');
        throw new HttpError(429, 'Pollinations key balance too low', 0);
      }
      // Anonymous free tier: "1 image every 45 seconds per IP. Retry after 33s"
      const secs = Number(/Retry after (\d+)s/i.exec(body)?.[1] ?? 45);
      throw new HttpError(429, `Pollinations rate limit: ${body.slice(0, 200)}`, (secs + 1) * 1000);
    }
    if (!res.ok) throw new HttpError(res.status, `Pollinations ${res.status}: ${(await res.text()).slice(0, 200)}`);
    if (!res.headers.get('content-type')?.startsWith('image/')) throw new Error('Pollinations returned a non-image response');
    return Buffer.from(await res.arrayBuffer());
  },

  async fal(prompt, aspect, seed) {
    const key = process.env.FAL_KEY;
    if (!key) throw new Error('IMAGE_PROVIDER=fal needs FAL_KEY in pipeline/.env');
    const res = await fetch('https://fal.run/fal-ai/flux/schnell', {
      method: 'POST',
      headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, image_size: SIZES[aspect].fal, num_images: 1, seed, enable_safety_checker: true }),
    });
    if (!res.ok) throw new HttpError(res.status, `fal ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const out = (await res.json()) as { images?: { url: string }[] };
    if (!out.images?.[0]?.url) throw new Error('fal returned no image');
    return download(out.images[0].url);
  },

  async higgsfield(prompt, aspect, seed) {
    const req = await submit(
      process.env.HF_IMAGE_MODEL ?? 'higgsfield-ai/soul/v2/standard',
      { prompt, aspect_ratio: aspect, resolution: '720p', batch_size: 1, seed: (seed % 1_000_000) + 1 },
      `img-${seed}-${hash(prompt)}`,
    );
    const done = await waitFor(req);
    const url = done.images?.[0]?.url;
    if (!url) throw new Error('Higgsfield returned no image');
    return download(url);
  },
};

export class HttpError extends Error {
  readonly status: number;
  readonly retryAfterMs?: number;
  constructor(status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export async function download(url: string, headers: Record<string, string> = {}): Promise<Buffer> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new HttpError(res.status, `Image download ${res.status} from ${new URL(url).host}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.startsWith('image/')) throw new Error(`Expected an image from ${new URL(url).host}, got ${type || 'unknown type'}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Retry rate limits, 5xx and network errors with backoff; fail fast on other 4xx. */
async function withRetry<T>(fn: () => Promise<T>, attempts = 8): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      const retryable = status === 0 || status === 429 || status >= 500;
      if (!retryable || i >= attempts) throw err;
      const wait = ((err as HttpError).retryAfterMs ?? 2000 * 2 ** (i - 1)) + Math.random() * 3000; // jitter so parallel retries don't collide
      console.warn(`image request failed (${(err as Error).message.slice(0, 80)}); retrying in ${Math.round(wait / 1000)}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

/**
 * Global queue: caps concurrency and spaces out request starts.
 * Anonymous Pollinations allows 1 image / 45 s per IP, so it runs one at a time, 46 s apart.
 */
let keyExhaustedUntil = 0;
const keyUsable = () => !!process.env.POLLINATIONS_TOKEN && Date.now() >= keyExhaustedUntil;
const anonPollinations = () => PROVIDER === 'pollinations' && !keyUsable();
const maxConcurrent = () => Number(process.env.IMAGE_CONCURRENCY ?? (anonPollinations() ? 1 : 3));
const gapMs = () => Number(process.env.IMAGE_MIN_INTERVAL_MS ?? (anonPollinations() ? 46_000 : 0));
let active = 0;
let nextStart = 0;
const waiting: (() => void)[] = [];
async function limit<T>(fn: () => Promise<T>): Promise<T> {
  while (active >= maxConcurrent()) await new Promise<void>((r) => waiting.push(r));
  active++;
  try {
    const wait = nextStart - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    nextStart = Date.now() + gapMs();
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const frameSize = (aspect: AspectRatio) => SIZES[aspect];
export const falImageSize = (aspect: AspectRatio) => SIZES[aspect].fal;

/** Run any image request through the same concurrency limiter and retry policy as generateImage. */
export function queued<T>(fn: () => Promise<T>): Promise<T> {
  return limit(() => withRetry(fn));
}
