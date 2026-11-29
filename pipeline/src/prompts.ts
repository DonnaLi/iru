import type { CreateJobRequest, ShotSpec } from '../types.ts';

/**
 * Final image prompt = the planner's subject/action prompt + a shared style
 * suffix, so every shot in a variant looks consistent.
 */

const LOOKS: Record<string, string> = {
  'Clean studio': 'bright seamless studio, soft even key light, crisp detail',
  Cinematic: 'cinematic lighting, moody contrast, film grain',
  'Raw handheld':
    'handheld selfie framing shot at arm\'s length, phone-camera depth of field, natural available light, visible skin texture and pores, authentic unpolished gym UGC, slight motion blur, candid phone-camera realism',
  'High-energy cuts': 'punchy saturated colors, dynamic angle, high contrast',
  'Minimal text-led': 'clean minimal composition, generous negative space, muted palette',
};

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export function imagePrompt(req: CreateJobRequest, subject: string): string {
  const orientation = req.format.aspectRatio === '9:16' ? 'vertical' : req.format.aspectRatio === '16:9' ? 'horizontal' : 'square';
  return clip(
    [
      subject.replace(/\.$/, ''),
      `${orientation} ${req.format.aspectRatio} fitness photo, ${LOOKS[req.style] ?? `${req.style} style`}`,
      'photorealistic, correct exercise form, anatomically correct, whole body in frame, no text, no letters, no watermark',
    ].join('. '),
    900,
  );
}

/** Shots to render. Falls back to a single hook shot if the proposal has none. */
export function shotsFor(req: CreateJobRequest): ShotSpec[] {
  const shots = req.shots.filter((s) => s.description?.trim() || s.onScreenText?.trim());
  if (shots.length) return shots;
  return [{ description: req.hook, onScreenText: '', durationSec: Math.min(req.format.lengthSec || 5, 15) }];
}
