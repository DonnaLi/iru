/**
 * Optional voiceover: narrates the hook + each shot's coaching instruction
 * with ElevenLabs text-to-speech. Off by default — set ELEVENLABS_API_KEY
 * (or VOICE_PROVIDER=elevenlabs) to turn it on. Returns null when disabled,
 * so stitch() falls back to a silent video exactly as before.
 */

export type VoiceProvider = 'off' | 'elevenlabs';
export const VOICE_PROVIDER = (process.env.VOICE_PROVIDER ?? (process.env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'off')) as VoiceProvider;

const DEFAULT_VOICE_ID = '21m00Tcm4TlvDq8ikWAM'; // "Rachel", a premade ElevenLabs voice

export async function generateVoiceover(text: string): Promise<Buffer | null> {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (VOICE_PROVIDER === 'off' || !clean) return null;
  return withRetry(() => elevenlabs(clean));
}

async function elevenlabs(text: string): Promise<Buffer> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error('VOICE_PROVIDER=elevenlabs needs ELEVENLABS_API_KEY in pipeline/.env (get one at https://elevenlabs.io/app/home)');
  const voiceId = process.env.ELEVENLABS_VOICE_ID ?? DEFAULT_VOICE_ID;
  const model = process.env.ELEVENLABS_MODEL_ID ?? 'eleven_turbo_v2_5';

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: 'POST',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.75 } }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new HttpError(res.status, `ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  if (!res.headers.get('content-type')?.startsWith('audio/')) throw new Error('ElevenLabs returned a non-audio response');
  return Buffer.from(await res.arrayBuffer());
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 0;
      const retryable = status === 0 || status === 429 || status >= 500;
      if (!retryable || i >= attempts) throw err;
      const wait = 1500 * 2 ** (i - 1) + Math.random() * 1000;
      console.warn(`voiceover request failed (${(err as Error).message.slice(0, 80)}); retrying in ${Math.round(wait / 1000)}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}
