/**
 * Shared between /server and /app: API types plus a few pure helpers.
 * No imports here, so both Node (type stripping) and Vite can load it.
 */

export type FormatId = 'exercise-demo' | 'quick-tip' | 'client-story' | 'program-promo';
export type PresenterId = 'ai-twin' | 'ai-host' | 'self';
export type VoiceId = 'mine' | 'ai';
export type PlatformId = 'tiktok' | 'reels' | 'shorts';
export type DraftStatus = 'draft' | 'scheduled' | 'posted';
export type RenderStatus = 'idle' | 'queued' | 'rendering' | 'done' | 'failed';

export const FORMATS: { id: FormatId; name: string; description: string }[] = [
  { id: 'exercise-demo', name: 'Exercise demo', description: 'Show a move and the common mistakes' },
  { id: 'quick-tip', name: 'Quick tip', description: 'One hook, one lesson, under 30s' },
  { id: 'client-story', name: 'Client story', description: 'A real client, their words, with consent' },
  { id: 'program-promo', name: 'Program promo', description: 'Sell your program with one clear offer' },
];

export const PRESENTERS: { id: PresenterId; name: string; description: string; badge: string }[] = [
  { id: 'ai-twin', name: 'Your AI twin', description: 'Your face and voice, from a one-time recording', badge: 'AI · Your twin' },
  { id: 'ai-host', name: 'AI host', description: 'Labelled as AI on every post', badge: 'AI · Host' },
  { id: 'self', name: 'Film it myself', description: 'We write the script and cut the clips', badge: '' },
];

export const PLATFORMS: { id: PlatformId; name: string }[] = [
  { id: 'tiktok', name: 'TikTok' },
  { id: 'reels', name: 'Reels' },
  { id: 'shorts', name: 'Shorts' },
];

export interface Idea {
  id: string;
  /** A question clients keep asking, in their words. */
  question: string;
  askedCount: number;
  lastAskedAt: string;
}

export interface Script {
  hook: string;
  teach: string;
  cta: string;
  /** Short line burned into the video, e.g. "Stop rounding your back". */
  overlay: string;
}

export interface Render {
  status: RenderStatus;
  mode?: 'mock' | 'pipeline';
  jobId?: string;
  videoUrl?: string;
  thumbnailUrl?: string;
  error?: string;
}

export interface Draft {
  id: string;
  format: FormatId;
  topic: string;
  presenter: PresenterId;
  ideaId?: string;
  voice: VoiceId;
  script: Script;
  /** Alternative opening lines; "New hook" cycles through them. */
  hooks: string[];
  caption: string;
  link: string;
  platforms: PlatformId[];
  /** ISO time. */
  scheduledAt: string;
  /** The time we recommended, so the UI can show "Your best time". */
  suggestedAt: string;
  status: DraftStatus;
  render: Render;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  creator: { name: string };
  ideas: Idea[];
  scheduled: Draft[];
  renderMode: 'mock' | 'pipeline';
  scriptWriter: 'llm' | 'templates';
}

export interface CreateDraftRequest {
  format: FormatId;
  topic: string;
  presenter: PresenterId;
  ideaId?: string;
  /** Minutes from Date.getTimezoneOffset(), so "best time" lands in the creator's evening. */
  tzOffset?: number;
}

export type UpdateDraftRequest = Partial<Pick<Draft, 'voice' | 'script' | 'caption' | 'link' | 'platforms' | 'scheduledAt'>>;

/* ---------- helpers ---------- */

const WORDS_PER_SEC = 2.6;

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const sentenceCount = (text: string) => Math.max(1, (text.match(/[.!?]+/g) ?? []).length);

/**
 * Section timings. Hooks are said fast; the teach section also holds the
 * demo footage (~3.5 s per point); the CTA is said slowly and clearly.
 */
export function timings(script: Script) {
  const hookEnd = Math.max(3, Math.round(words(script.hook) / 4.5));
  const teachEnd = hookEnd + Math.max(4, Math.round(words(script.teach) / WORDS_PER_SEC + 3.5 * sentenceCount(script.teach)));
  const ctaEnd = teachEnd + Math.max(3, Math.round(words(script.cta) / 2));
  return { hook: [0, hookEnd], teach: [hookEnd, teachEnd], cta: [teachEnd, ctaEnd], total: ctaEnd } as const;
}

export function formatDuration(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function formatName(id: FormatId): string {
  return FORMATS.find((f) => f.id === id)?.name ?? id;
}

export function platformNames(ids: PlatformId[]): string[] {
  return PLATFORMS.filter((p) => ids.includes(p.id)).map((p) => p.name);
}
