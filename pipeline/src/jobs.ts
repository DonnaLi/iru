import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CreateJobRequest, JobStatusResponse } from '../types.ts';
import { frameSize, generateImage, hash, PROVIDER } from './images.ts';
import { getPersona, PERSONA_ENABLED, personaImage } from './persona.ts';
import { planShots } from './planner.ts';
import { imagePrompt, shotsFor } from './prompts.ts';
import { stitch } from './stitch.ts';

/**
 * One job = one video variant:
 *   1. plan each shot with an LLM (planner.ts): exercise-specific image prompt + coaching cue
 *   2. one cheap still image per shot (see images.ts for providers)
 *   3. stitch them locally with ffmpeg: motion, text overlays, crossfades
 * No video-model calls, so a video costs only its images (free on Pollinations).
 *
 * Jobs live in memory; rendered files live in OUTPUT_DIR and are served at /files/.
 */

export const OUTPUT_DIR = process.env.OUTPUT_DIR ?? join(import.meta.dirname, '..', 'output');
const PUBLIC_URL = (process.env.PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 8000}`).replace(/\/$/, '');

const jobs = new Map<string, JobStatusResponse>();

export function getJob(id: string): JobStatusResponse | undefined {
  return jobs.get(id);
}

export function createJob(req: CreateJobRequest): string {
  const jobId = `job_${randomUUID()}`;
  jobs.set(jobId, { jobId, status: 'queued' });
  run(jobId, req).catch((err: Error) => {
    console.error(`[${jobId}] failed: ${err.message}`);
    update(jobId, { status: 'failed', error: err.message });
  });
  return jobId;
}

function update(jobId: string, patch: Partial<JobStatusResponse>) {
  jobs.set(jobId, { ...jobs.get(jobId)!, ...patch });
}

async function run(jobId: string, req: CreateJobRequest) {
  const log = (msg: string) => console.log(`[${jobId}] ${msg}`);
  const work = join(OUTPUT_DIR, `${jobId}.work`);
  await mkdir(work, { recursive: true });

  try {
    const shots = shotsFor(req);
    // Same seed for every shot in a variant keeps the look consistent; Regenerate gets a new one.
    const seed = hash(`${req.proposalId}:${req.variantIndex}:${jobId}`) % 1_000_000;
    update(jobId, { status: 'rendering' });

    // Consistent persona (PERSONA=on): the same AI athlete in every shot and every video.
    const persona = PERSONA_ENABLED ? await getPersona(req.creator) : undefined;
    if (persona) log(`persona "${persona.slug}" via ${persona.loraUrl ? 'LoRA' : 'Nano Banana'}`);

    // 1. Plan: turn camera directions into exercise-specific image prompts + coaching cues.
    const plan = await planShots(req, shots, persona?.description);
    log(`plan (${plan.source}): exercise="${plan.exercise}"`);
    plan.shots.forEach((p, i) => log(`  shot ${i + 1}: [${p.headline}] ${p.instruction}`));

    // 2. Images. Requests go through the provider's concurrency limiter.
    const imagePaths = await Promise.all(
      shots.map(async (_shot, i) => {
        const prompt = imagePrompt(req, plan.shots[i].imagePrompt);
        log(`image ${i + 1}/${shots.length} ← ${persona ? 'persona' : PROVIDER}: ${prompt}`);
        const bytes = persona
          ? await personaImage(persona, prompt, req.format.aspectRatio, seed)
          : await generateImage(prompt, req.format.aspectRatio, seed);
        const path = join(work, `shot-${i}.img`);
        await writeFile(path, bytes);
        return path;
      }),
    );

    const thumb = `${jobId}.jpg`;
    await copyFile(imagePaths[0], join(OUTPUT_DIR, thumb));
    update(jobId, { thumbnailUrl: `${PUBLIC_URL}/files/${thumb}` });

    // 3. Stitch.
    const video = `${jobId}.mp4`;
    log(`stitching ${shots.length} shots`);
    await stitch(
      shots.map((s, i) => ({
        imagePath: imagePaths[i],
        durationSec: s.durationSec || 3,
        title: i === 0 ? req.hook : undefined,
        headline: plan.shots[i].headline,
        instruction: plan.shots[i].instruction,
      })),
      join(OUTPUT_DIR, video),
      frameSize(req.format.aspectRatio),
      work,
    );
    update(jobId, { status: 'done', videoUrl: `${PUBLIC_URL}/files/${video}` });
    log(`done: ${PUBLIC_URL}/files/${video}`);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
