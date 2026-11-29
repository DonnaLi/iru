import type { Draft, Render } from '../../server/shared';
import { PRESENTERS } from '../../server/shared';

/** Small view helpers shared by every screen. Assets in /public/figma are exported from the Figma file. */

export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function icon(name: string, size: number): string {
  return `<img class="icon" src="/figma/${name}.svg" width="${size}" height="${size}" alt="" />`;
}

interface Glow {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Blurred glow shapes behind each screen, positioned as in Figma (390 × 844 frame). */
const GLOWS: Record<string, Glow[]> = {
  home: [
    { file: 'home-glow-ring', x: 76, y: 0, w: 314, h: 264 },
    { file: 'home-glow-a', x: 0, y: 0, w: 220, h: 250 },
    { file: 'home-glow-b', x: 160, y: 50, w: 230, h: 290 },
  ],
  create: [
    { file: 'create-glow-ring', x: 119, y: 0, w: 271, h: 181 },
    { file: 'create-glow', x: 0, y: 0, w: 170, h: 190 },
  ],
  script: [
    { file: 'script-glow-ring', x: 0, y: 0, w: 230, h: 437 },
    { file: 'script-glow', x: 150, y: 0, w: 240, h: 190 },
  ],
  publish: [
    { file: 'publish-glow-ring', x: 99, y: 0, w: 291, h: 181 },
    { file: 'publish-glow', x: 0, y: 0, w: 200, h: 180 },
  ],
  done: [
    { file: 'done-glow-ring-a', x: 0, y: 0, w: 372, h: 289 },
    { file: 'done-glow-ring-b', x: 21.31, y: 69.78, w: 369, h: 349 },
    { file: 'done-glow-a', x: 0, y: 190, w: 210, h: 300 },
    { file: 'done-glow-b', x: 170, y: 560, w: 220, h: 284 },
  ],
};

export function background(screen: keyof typeof GLOWS): string {
  return `<div class="bg" aria-hidden="true">${GLOWS[screen]
    .map((g) => `<img src="/figma/${g.file}.svg" alt="" style="left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px" />`)
    .join('')}</div>`;
}

export function topBar(opts: { back?: string; title: string; step?: string }): string {
  return `<header class="topbar">
    ${opts.back ? `<a class="circle-btn" href="${opts.back}" aria-label="Back">${icon('icon-back', 20)}</a>` : ''}
    <h1 class="topbar-title">${esc(opts.title)}</h1>
    ${opts.step ? `<span class="step">${esc(opts.step)}</span>` : ''}
  </header>`;
}

export function aiBadge(d: Draft, short = false): string {
  const p = PRESENTERS.find((x) => x.id === d.presenter);
  if (!p?.badge) return '';
  return `<span class="ai-badge${short ? ' ai-badge--short' : ''}">${short ? 'AI' : esc(p.badge)}</span>`;
}

/** Video tile contents for a render: the clip when done, otherwise progress / play. */
export function renderTile(r: Render, playLabel = 'Make a preview'): string {
  if (r.status === 'done' && r.videoUrl) {
    return `<video class="tile-video" src="${esc(r.videoUrl)}" ${r.thumbnailUrl ? `poster="${esc(r.thumbnailUrl)}"` : ''} playsinline loop muted preload="metadata"></video>
      <button class="play" data-action="play" aria-label="Play">${icon('icon-play-dark', 18)}</button>`;
  }
  if (r.status === 'queued' || r.status === 'rendering') {
    return `<div class="tile-status"><span class="spinner"></span><span>${r.status === 'queued' ? 'Queued…' : 'Rendering…'}</span></div>`;
  }
  if (r.status === 'failed') {
    return `<button class="tile-status tile-status--error" data-action="render" title="${esc(r.error ?? '')}">Render failed · Retry</button>`;
  }
  return `<button class="play" data-action="render" aria-label="${esc(playLabel)}">${icon('icon-play-dark', 18)}</button>`;
}

export const inFlight = (r: Render) => r.status === 'queued' || r.status === 'rendering';

let toastTimer: number | undefined;
export function toast(message: string) {
  const el = document.getElementById('toast')!;
  el.textContent = message;
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 2600);
}

export function errorView(message: string): string {
  return `<div class="content"><div class="empty">${esc(message)}<br /><a href="#/">Back to home</a></div></div>`;
}
