import type { AspectRatio, CreateJobRequest, JobStatus, Platform } from '../../pipeline/types';

export type NicheId = 'strength' | 'running' | 'yoga' | 'hyrox' | 'calisthenics';
export type Tone = 'hype' | 'educational' | 'chill';

export interface Profile {
  name: string;
  niche: NicheId;
  tone: Tone;
  audience: string;
  product: string;
}

export interface Shot {
  id: string;
  description: string;
  onScreenText: string;
  durationSec: number;
}

export type ProposalStatus = 'draft' | 'approved' | 'generated';
export type VariantAxis = 'hook' | 'style' | 'both';

/** A video idea, expanded into an editable plan. */
export interface Proposal {
  id: string;
  templateId: string;
  templateLabel: string;
  // Concept
  title: string;
  angle: string;
  whyItWorks: string;
  // Format
  platform: Platform;
  lengthSec: number;
  aspectRatio: AspectRatio;
  style: string;
  // Content
  hooks: string[];
  shots: Shot[];
  caption: string;
  hashtags: string[];
  cta: string;
  // Variants
  variantCount: number;
  variantAxis: VariantAxis;
  status: ProposalStatus;
  updatedAt: number;
}

export type ReviewState = 'pending' | 'approved' | 'rejected';

/** One rendered (or rendering) video variant of a proposal. */
export interface Video {
  id: string;
  proposalId: string;
  variantIndex: number;
  variantLabel: string;
  request: CreateJobRequest;
  jobId?: string;
  /** 'submitting' = request not yet accepted by the pipeline. */
  status: JobStatus | 'submitting';
  videoUrl?: string;
  error?: string;
  review: ReviewState;
  createdAt: number;
}
