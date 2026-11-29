import type { CreateJobRequest, JobStatusResponse, Platform, ShotSpec } from '../../pipeline/types.ts';
import { type Draft, type Render, timings } from '../shared.ts';

/**
 * Turns a draft into a pipeline job (see ../../pipeline/CONTRACT.md).
 * With PIPELINE_URL set, jobs go to the real pipeline (AI stills + ffmpeg).
 * Without it, a mock "renders" for ~6 s and returns a sample clip, so the
 * whole flow can be demoed with no keys and no ffmpeg.
 */

const PIPELINE_URL = process.env.PIPELINE_URL?.replace(/\/$/, '');
export const renderMode: 'mock' | 'pipeline' = PIPELINE_URL ? 'pipeline' : 'mock';

const SAMPLE_VIDEO = process.env.MOCK_VIDEO_URL ?? 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
const MOCK_RENDER_MS = 6000;

const PLATFORM: Record<string, Platform> = { tiktok: 'TikTok', reels: 'Instagram Reels', shorts: 'YouTube Shorts' };

function sentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+["”]?|[^.!?]+$/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
}

function shortText(s: string, words = 5): string {
  const w = s.replace(/["“”]/g, '').replace(/^(one|two|three|first|second|third)[:,]\s*/i, '').split(/\s+/);
  return w.slice(0, words).join(' ').replace(/[,.;:]+$/, '');
}

/** Build the pipeline request: hook shot, one shot per teaching point (max 3), CTA shot. */
export function buildJob(d: Draft, creatorName: string): CreateJobRequest {
  const t = timings(d.script);
  const who = d.presenter === 'self' ? 'The coach' : 'A fitness coach';
  const points = sentences(d.script.teach);
  const groups: string[][] = [[], [], []];
  points.forEach((p, i) => groups[Math.min(2, Math.floor((i * 3) / Math.max(points.length, 1)))].push(p));
  const teachShots = groups.filter((g) => g.length).map((g) => g.join(' '));
  const teachLen = t.teach[1] - t.teach[0];

  const shots: ShotSpec[] = [
    { description: `${who} talking to camera in a gym, setting up the topic: ${d.topic}`, onScreenText: d.script.overlay || shortText(d.script.hook), durationSec: t.hook[1] },
    ...teachShots.map((s) => ({ description: s, onScreenText: shortText(s), durationSec: Math.max(2, Math.round(teachLen / teachShots.length)) })),
    { description: `${who} smiling to camera, pointing down at the link, gym in the background`, onScreenText: 'Book a free call', durationSec: t.cta[1] - t.cta[0] },
  ];

  return {
    proposalId: d.id,
    variantIndex: 0,
    variantLabel: d.presenter === 'self' ? 'Filmed by coach' : 'AI presenter',
    hook: d.script.hook,
    style: d.presenter === 'self' ? 'Raw handheld' : 'Cinematic',
    format: { platform: PLATFORM[d.platforms[0] ?? 'tiktok'], aspectRatio: '9:16', lengthSec: t.total },
    shots,
    caption: d.caption,
    creator: { name: creatorName, niche: 'strength', tone: 'educational' },
  };
}

export async function startRender(d: Draft, creatorName: string): Promise<Render> {
  if (!PIPELINE_URL) return { status: 'queued', mode: 'mock', jobId: `mock-${Date.now()}` };
  const res = await fetch(`${PIPELINE_URL}/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildJob(d, creatorName)),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Pipeline rejected the job (${res.status})`);
  const { jobId } = (await res.json()) as { jobId: string };
  return { status: 'queued', mode: 'pipeline', jobId };
}

/** Check an in-flight render. Returns the render unchanged if it isn't in flight. */
export async function refreshRender(r: Render): Promise<Render> {
  if (!r.jobId || (r.status !== 'queued' && r.status !== 'rendering')) return r;
  if (r.mode === 'mock') {
    const elapsed = Date.now() - Number(r.jobId.split('-')[1]);
    if (elapsed < 1500) return { ...r, status: 'queued' };
    if (elapsed < MOCK_RENDER_MS) return { ...r, status: 'rendering' };
    return { ...r, status: 'done', videoUrl: SAMPLE_VIDEO };
  }
  if (!PIPELINE_URL) return { ...r, status: 'failed', error: 'PIPELINE_URL is no longer set' };
  try {
    const res = await fetch(`${PIPELINE_URL}/jobs/${encodeURIComponent(r.jobId)}`, { signal: AbortSignal.timeout(5_000) });
    if (res.status === 404) return { ...r, status: 'failed', error: 'The pipeline restarted and lost this render. Try again.' };
    if (!res.ok) return r;
    const job = (await res.json()) as JobStatusResponse;
    return { ...r, status: job.status, videoUrl: job.videoUrl, thumbnailUrl: job.thumbnailUrl, error: job.error };
  } catch {
    return r; // pipeline briefly unreachable: keep polling
  }
}
