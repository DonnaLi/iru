import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import type { AspectRatio, CreateJobRequest } from '../types.ts';
import { download, falImageSize, hash, HttpError, queued } from './images.ts';

/**
 * Consistent AI persona: the same person in every shot of every video.
 *
 *   1. Base face   one reference portrait per creator (generated once, or drop in your own face.jpg)
 *   2. Nano Banana each shot = an edit of that face into the scene (fal-ai/nano-banana/edit)
 *   3. LoRA        optional: `npm run persona -- train "<creator>"` trains a LoRA on the persona;
 *                  once persona.json has a loraUrl, shots use fal-ai/flux-lora instead
 *
 * Turn on with PERSONA=on (needs FAL_KEY). Files live in PERSONA_DIR/<creator-slug>/:
 *   face.jpg       the reference face (replace it with a real photo, with that person's consent)
 *   persona.json   { description, triggerWord?, loraUrl? }
 */

export const PERSONA_ENABLED = process.env.PERSONA === 'on';
export const PERSONA_DIR = process.env.PERSONA_DIR ?? join(import.meta.dirname, '..', 'personas');

const FACE_MODEL = process.env.PERSONA_FACE_MODEL ?? 'fal-ai/flux/dev';

export interface Persona {
  slug: string;
  dir: string;
  facePath: string;
  /** Plain-words description of the athlete, reused in every prompt. */
  description: string;
  /** Set by `npm run persona -- train`. */
  triggerWord?: string;
  loraUrl?: string;
}

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'creator';

const defaultDescription = (niche: string) =>
  process.env.PERSONA_DESCRIPTION ??
  `a fit ${niche || 'fitness'} athlete in their late twenties with an athletic build, wearing a black fitted training top and charcoal shorts`;

/** Load the creator's persona, creating the base face the first time. */
export async function getPersona(creator: CreateJobRequest['creator']): Promise<Persona> {
  const slug = slugify(creator.name);
  const dir = join(PERSONA_DIR, slug);
  const facePath = join(dir, 'face.jpg');
  await mkdir(dir, { recursive: true });

  const metaPath = join(dir, 'persona.json');
  let meta: Omit<Persona, 'slug' | 'dir' | 'facePath'>;
  try {
    meta = JSON.parse(await readFile(metaPath, 'utf8'));
  } catch {
    meta = { description: defaultDescription(creator.niche) };
    await writeFile(metaPath, JSON.stringify(meta, null, 2));
  }

  const persona: Persona = { ...meta, slug, dir, facePath };
  const hasFace = await readFile(facePath).then(() => true, () => false);
  if (!hasFace) {
    console.log(`[persona ${slug}] generating base face with ${FACE_MODEL}`);
    const bytes = await generateFace(persona.description, hash(slug) % 1_000_000);
    await writeFile(facePath, await sharp(bytes).jpeg({ quality: 92 }).toBuffer());
  }
  return persona;
}

/** Step 1: a clean, front-facing reference portrait. */
async function generateFace(description: string, seed: number): Promise<Buffer> {
  const prompt = `Head and shoulders portrait photo of ${description}. Facing the camera, neutral relaxed expression, plain light grey background, soft even studio light, sharp focus on the face, photorealistic, natural skin texture, no text`;
  const out = await falRun<{ images?: { url: string }[] }>(FACE_MODEL, {
    prompt,
    image_size: 'square_hd',
    num_images: 1,
    seed,
    enable_safety_checker: true,
  });
  if (!out.images?.[0]?.url) throw new Error('Base face: fal returned no image');
  return download(out.images[0].url);
}

/** Steps 2/3: one shot image showing this persona. Uses the LoRA once it exists, else Nano Banana. */
export function personaImage(persona: Persona, prompt: string, aspect: AspectRatio, seed: number): Promise<Buffer> {
  return queued(async () => {
    if (persona.loraUrl && persona.triggerWord) {
      const out = await falRun<{ images?: { url: string }[] }>('fal-ai/flux-lora', {
        prompt: `photo of ${persona.triggerWord}, ${persona.description}. ${prompt}`,
        loras: [{ path: persona.loraUrl, scale: 1 }],
        image_size: falImageSize(aspect),
        seed,
        num_images: 1,
        enable_safety_checker: true,
      });
      if (!out.images?.[0]?.url) throw new Error('flux-lora returned no image');
      return download(out.images[0].url);
    }
    return nanoBananaEdit(persona, prompt, aspect, seed);
  });
}

export async function nanoBananaEdit(persona: Persona, prompt: string, aspect: AspectRatio, seed: number): Promise<Buffer> {
  const out = await falRun<{ images?: { url: string }[] }>('fal-ai/nano-banana/edit', {
    prompt: `Use the exact same person as in the reference photo: same face, hair and skin tone. ${prompt}`,
    image_urls: [await faceDataUri(persona)],
    aspect_ratio: aspect,
    num_images: 1,
    seed,
    output_format: 'jpeg',
  });
  if (!out.images?.[0]?.url) throw new Error('Nano Banana returned no image');
  return download(out.images[0].url);
}

/** Small JPEG data URI of the face, so it can be sent inline without a separate upload. */
const faceCache = new Map<string, string>();
async function faceDataUri(persona: Persona): Promise<string> {
  const cached = faceCache.get(persona.facePath);
  if (cached) return cached;
  const jpeg = await sharp(await readFile(persona.facePath)).resize(768, 768, { fit: 'inside' }).jpeg({ quality: 88 }).toBuffer();
  const uri = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
  faceCache.set(persona.facePath, uri);
  return uri;
}

/** Synchronous fal call (https://fal.run/<model>). Throws HttpError so queued() retries 429/5xx. */
export async function falRun<T>(model: string, input: Record<string, unknown>): Promise<T> {
  const key = process.env.FAL_KEY;
  if (!key) throw new Error('PERSONA=on needs FAL_KEY in pipeline/.env');
  const res = await fetch(`https://fal.run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new HttpError(res.status, `fal ${model} ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}
