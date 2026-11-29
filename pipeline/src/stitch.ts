import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import sharp from 'sharp';

/**
 * Stitches still images into one video with ffmpeg, locally and for free:
 * each shot gets a slow zoom or pan (Ken Burns), its on-screen text, and a
 * short crossfade into the next shot.
 */

export interface StitchShot {
  imagePath: string;
  durationSec: number;
  /** Large text near the top (used for the hook on shot 1). */
  title?: string;
  /** Bold label in the lower third, e.g. "Wrong: rounded back". */
  headline?: string;
  /** Coaching cue under the headline, e.g. "Brace and keep the bar close". */
  instruction?: string;
}

const FPS = 30;
const FADE = 0.4;

export function ffmpegPath(): string | null {
  const candidates = [process.env.FFMPEG_PATH, optionalFfmpegStatic(), 'ffmpeg'].filter(Boolean) as string[];
  for (const bin of candidates) {
    if (spawnSync(bin, ['-version'], { stdio: 'ignore' }).status === 0) return bin;
  }
  return null;
}

function optionalFfmpegStatic(): string | undefined {
  try {
    return createRequire(import.meta.url)('ffmpeg-static') as string;
  } catch {
    return undefined;
  }
}

/** Drop emoji/symbols the font can't draw, then hard-wrap into lines. */
function wrap(text: string, maxChars: number): string[] {
  const clean = text.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  const lines: string[] = [];
  let line = '';
  for (const word of clean.split(' ')) {
    if (line && (line + ' ' + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Renders a shot's text as a transparent full-frame PNG (via sharp's SVG
 * renderer), which ffmpeg then overlays. This avoids ffmpeg's drawtext
 * filter, which many builds (including current Homebrew) don't include.
 */
async function textOverlay(shot: StitchShot, w: number, h: number, file: string): Promise<boolean> {
  const size = Math.round(w / 13);
  const blocks: string[] = [];

  /** A box of text runs (each run: lines at one size/weight/color), top-anchored or bottom-anchored. */
  type Run = { text?: string; fontSize: number; maxChars: number; weight: string; color: string };
  const block = (runs: Run[], anchor: { top: number } | { bottom: number }) => {
    const laid = runs
      .map((r) => ({ ...r, lines: r.text ? wrap(r.text, r.maxChars) : [], lineH: Math.round(r.fontSize * 1.22) }))
      .filter((r) => r.lines.length);
    if (!laid.length) return;
    const pad = Math.round(size * 0.45);
    const gap = Math.round(size * 0.2);
    // Rough width estimate for a bold sans-serif; the box only needs to be close.
    const textW = Math.max(...laid.flatMap((r) => r.lines.map((l) => l.length * r.fontSize * 0.58)));
    const boxW = Math.min(w - 32, textW + pad * 2);
    const boxH = laid.reduce((sum, r) => sum + r.lines.length * r.lineH, 0) + gap * (laid.length - 1) + pad * 2;
    const top = Math.round('top' in anchor ? anchor.top : anchor.bottom - boxH);
    const out = [`<rect x="${(w - boxW) / 2}" y="${top}" width="${boxW}" height="${boxH}" rx="${pad / 2}" fill="black" fill-opacity="0.55"/>`];
    let y = top + pad;
    for (const r of laid) {
      for (const l of r.lines) {
        out.push(
          `<text x="${w / 2}" y="${y + r.fontSize * 0.95}" font-size="${r.fontSize}" font-weight="${r.weight}" fill="${r.color}" text-anchor="middle">${xml(l)}</text>`,
        );
        y += r.lineH;
      }
      y += gap;
    }
    blocks.push(...out);
  };

  block([{ text: shot.title, fontSize: size, maxChars: 20, weight: 'bold', color: 'white' }], { top: h * 0.08 });
  block(
    [
      { text: shot.headline, fontSize: Math.round(size * 0.9), maxChars: 22, weight: 'bold', color: '#FFD84D' },
      { text: shot.instruction, fontSize: Math.round(size * 0.72), maxChars: 28, weight: 'bold', color: 'white' },
    ],
    { bottom: h * 0.8 },
  );
  if (!blocks.length) return false;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g font-family="${FONT}">${blocks.join('')}</g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
  return true;
}

const FONT = process.env.FONT_FAMILY ?? 'Helvetica Neue, Arial, DejaVu Sans, sans-serif';

function motion(i: number, frames: number, w: number, h: number): string {
  const s = `s=${w}x${h}:fps=${FPS}:d=${frames}`;
  switch (i % 3) {
    case 0: // slow push-in
      return `zoompan=z='1+0.15*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':${s}`;
    case 1: // slow pull-out
      return `zoompan=z='1.15-0.15*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':${s}`;
    default: // gentle drift left→right
      return `zoompan=z=1.12:x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':${s}`;
  }
}

export async function stitch(
  shots: StitchShot[],
  out: string,
  size: { w: number; h: number },
  workDir: string,
  audioPath?: string,
): Promise<void> {
  const bin = ffmpegPath();
  if (!bin) throw new Error('ffmpeg not found. Install it (brew install ffmpeg) or set FFMPEG_PATH');
  if (shots.length === 0) throw new Error('No shots to stitch');
  const { w, h } = size;

  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];
  const filters: string[] = [];
  let input = 0;

  for (const [i, shot] of shots.entries()) {
    const src = input++;
    const isLast = i === shots.length - 1;
    // Non-last clips get +FADE so the crossfades don't shorten the total.
    const len = Math.max(1, shot.durationSec) + (isLast ? 0 : FADE);
    const frames = Math.round(len * FPS);

    // Upscale 2x first so zoompan's integer crop steps don't jitter.
    args.push('-i', shot.imagePath);
    const moving = `[${src}:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},${motion(i, frames, w, h)},setsar=1`;

    const overlayFile = join(workDir, `text-${i}.png`);
    if (await textOverlay(shot, w, h, overlayFile)) {
      const txt = input++;
      args.push('-i', overlayFile);
      filters.push(`${moving}[m${i}]`, `[m${i}][${txt}:v]overlay=0:0,format=yuv420p[v${i}]`);
    } else {
      filters.push(`${moving},format=yuv420p[v${i}]`);
    }
  }

  // Crossfade chain: offset_k = sum of the requested durations before shot k.
  let last = 'v0';
  let offset = 0;
  for (let k = 1; k < shots.length; k++) {
    offset += Math.max(1, shots[k - 1].durationSec);
    filters.push(`[${last}][v${k}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(2)}[x${k}]`);
    last = `x${k}`;
  }

  // JPEG inputs are full-range; convert to standard TV-range yuv420p for browser/phone playback.
  filters.push(`[${last}]scale=out_range=tv,format=yuv420p[out]`);

  let audioIdx: number | undefined;
  if (audioPath) {
    const videoDuration = shots.reduce((sum, s) => sum + Math.max(1, s.durationSec), 0);
    // -t on the input caps a long narration at the video's length, without ever
    // shortening the video itself; a short narration just plays once and the
    // video continues silent (ffmpeg doesn't truncate video to match audio here).
    args.push('-t', videoDuration.toFixed(2), '-i', audioPath);
    audioIdx = input++;
  }

  args.push(
    '-filter_complex', filters.join(';'),
    '-map', '[out]',
    '-color_range', 'tv',
    '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
  );
  if (audioIdx !== undefined) {
    args.push('-map', `${audioIdx}:a`, '-c:a', 'aac', '-b:a', '160k');
  } else {
    args.push('-an');
  }
  args.push(out);

  await new Promise<void>((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${err.slice(-500)}`))));
  });
}
