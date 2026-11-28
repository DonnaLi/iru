/**
 * IRU pipeline contract — the ONLY link between /app and /pipeline.
 *
 * The app imports these types directly (type-only), so this file is the
 * single source of truth. Change it here, and both sides stay in sync.
 * See CONTRACT.md for the HTTP endpoints.
 */

export type JobStatus = 'queued' | 'rendering' | 'done' | 'failed';

export type Platform = 'TikTok' | 'Instagram Reels' | 'YouTube Shorts';
export type AspectRatio = '9:16' | '1:1' | '16:9';

export interface ShotSpec {
  /** What happens on camera, e.g. "Side angle of a deadlift, slow-mo on lockout". */
  description: string;
  /** Text overlay shown during this shot. May be empty. */
  onScreenText: string;
  durationSec: number;
}

/** POST /jobs — body */
export interface CreateJobRequest {
  proposalId: string;
  /** 0-based index of this variant within the proposal's batch. */
  variantIndex: number;
  /** Human label, e.g. "Hook B · Cinematic". */
  variantLabel: string;
  /** Opening line for this variant (spoken and/or on-screen). */
  hook: string;
  /** Visual style for this variant, e.g. "Cinematic", "Raw handheld". */
  style: string;
  format: {
    platform: Platform;
    aspectRatio: AspectRatio;
    lengthSec: number;
  };
  shots: ShotSpec[];
  caption: string;
  creator: {
    name: string;
    niche: string;
    tone: string;
  };
}

/** POST /jobs — response */
export interface CreateJobResponse {
  jobId: string;
}

/** GET /jobs/:id — response */
export interface JobStatusResponse {
  jobId: string;
  status: JobStatus;
  /** Present when status === 'done'. Must be playable in a <video> tag. */
  videoUrl?: string;
  thumbnailUrl?: string;
  /** Present when status === 'failed'. */
  error?: string;
}
