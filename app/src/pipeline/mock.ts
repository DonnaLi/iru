import type { CreateJobRequest, CreateJobResponse, JobStatusResponse } from '../../../pipeline/types';

/**
 * Fake pipeline so the app works without the real one.
 * The job's creation time is encoded in its id, so it survives page reloads
 * with no server state: queued for 2s, rendering until 7s, then done.
 */

const SAMPLE_VIDEO = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';

export async function createJob(_req: CreateJobRequest): Promise<CreateJobResponse> {
  await delay(300);
  const jitter = Math.floor(Math.random() * 3000);
  return { jobId: `mock-${Date.now() + jitter}-${Math.random().toString(36).slice(2, 6)}` };
}

export async function getJob(jobId: string): Promise<JobStatusResponse> {
  await delay(100);
  const started = Number(jobId.split('-')[1]);
  const elapsed = Date.now() - started;
  if (elapsed < 2000) return { jobId, status: 'queued' };
  if (elapsed < 7000) return { jobId, status: 'rendering' };
  return { jobId, status: 'done', videoUrl: SAMPLE_VIDEO };
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
