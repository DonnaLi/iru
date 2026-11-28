import type { CreateJobRequest } from '../../pipeline/types';
import { STYLES } from './generator';
import { createJob, getJob } from './pipeline/client';
import { store } from './store';
import type { Proposal, Video } from './types';
import { LETTERS, uid } from './util';

export interface VariantPlan {
  label: string;
  hook: string;
  style: string;
}

/** Decide what each variant looks like, based on the proposal's variant settings. */
export function planVariants(p: Proposal): VariantPlan[] {
  const hooks = p.hooks.map((h) => h.trim()).filter(Boolean);
  if (hooks.length === 0) hooks.push(p.title);
  const baseStyle = Math.max(0, STYLES.indexOf(p.style as (typeof STYLES)[number]));

  return Array.from({ length: p.variantCount }, (_, i) => {
    const hookIdx = p.variantAxis === 'style' ? 0 : i % hooks.length;
    const style = p.variantAxis === 'hook' ? p.style : STYLES[(baseStyle + i) % STYLES.length];
    const parts = [];
    if (p.variantAxis !== 'style') parts.push(`Hook ${LETTERS[hookIdx]}`);
    parts.push(style);
    return { label: parts.join(' · '), hook: hooks[hookIdx], style };
  });
}

function buildRequest(p: Proposal, plan: VariantPlan, variantIndex: number): CreateJobRequest {
  const profile = store.get().profile;
  return {
    proposalId: p.id,
    variantIndex,
    variantLabel: plan.label,
    hook: plan.hook,
    style: plan.style,
    format: { platform: p.platform, aspectRatio: p.aspectRatio, lengthSec: p.lengthSec },
    shots: p.shots.map(({ description, onScreenText, durationSec }) => ({ description, onScreenText, durationSec })),
    caption: `${p.caption}\n\n${p.cta}\n\n${p.hashtags.join(' ')}`.trim(),
    creator: { name: profile?.name ?? '', niche: profile?.niche ?? '', tone: profile?.tone ?? '' },
  };
}

async function submit(videoId: string, request: CreateJobRequest) {
  try {
    const { jobId } = await createJob(request);
    store.updateVideo(videoId, { jobId, status: 'queued' });
  } catch (err) {
    store.updateVideo(videoId, { status: 'failed', error: (err as Error).message });
  }
}

/** Create one pipeline job per variant of an approved proposal. */
export function generateVideos(p: Proposal) {
  const videos: Video[] = planVariants(p).map((plan, i) => ({
    id: uid('v'),
    proposalId: p.id,
    variantIndex: i,
    variantLabel: plan.label,
    request: buildRequest(p, plan, i),
    status: 'submitting',
    review: 'pending',
    createdAt: Date.now(),
  }));
  store.addVideos(videos);
  store.saveProposal({ ...p, status: 'generated' });
  videos.forEach((v) => submit(v.id, v.request));
}

/** Re-send the same request for a video; the pipeline returns a fresh job. */
export function regenerateVideo(video: Video) {
  store.updateVideo(video.id, { status: 'submitting', jobId: undefined, videoUrl: undefined, error: undefined, review: 'pending' });
  submit(video.id, video.request);
}

/** Poll in-flight jobs. Call once at startup. */
export function startPolling(intervalMs = 1500) {
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    const inFlight = store.get().videos.filter((v) => v.jobId && (v.status === 'queued' || v.status === 'rendering'));
    await Promise.all(
      inFlight.map(async (v) => {
        try {
          const job = await getJob(v.jobId!);
          if (job.status !== v.status) {
            store.updateVideo(v.id, { status: job.status, videoUrl: job.videoUrl, error: job.error });
          }
        } catch {
          /* transient — try again next tick */
        }
      }),
    );
    busy = false;
  }, intervalMs);
}
