import type { CreateJobRequest, CreateJobResponse, JobStatusResponse } from '../../../pipeline/types';
import * as mock from './mock';

/**
 * Pipeline client. Uses the mock unless VITE_PIPELINE_URL is set.
 * Contract: ../../../pipeline/CONTRACT.md
 */

const BASE = import.meta.env.VITE_PIPELINE_URL?.replace(/\/$/, '');
export const pipelineMode: 'mock' | 'live' = BASE ? 'live' : 'mock';

export async function createJob(req: CreateJobRequest): Promise<CreateJobResponse> {
  if (!BASE) return mock.createJob(req);
  const res = await fetch(`${BASE}/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`Pipeline rejected job (${res.status})`);
  return res.json();
}

export async function getJob(jobId: string): Promise<JobStatusResponse> {
  if (!BASE) return mock.getJob(jobId);
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(jobId)}`);
  if (!res.ok) throw new Error(`Pipeline status check failed (${res.status})`);
  return res.json();
}
