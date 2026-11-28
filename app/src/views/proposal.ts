import { generateVideos, planVariants } from '../generate';
import { ASPECTS, PLATFORMS, STYLES } from '../generator';
import { store } from '../store';
import type { Proposal, VariantAxis } from '../types';
import { LETTERS, esc, options, uid } from '../util';

const AXES: { id: VariantAxis; label: string }[] = [
  { id: 'hook', label: 'Hook' },
  { id: 'style', label: 'Visual style' },
  { id: 'both', label: 'Hook + style' },
];

export function renderProposal(root: HTMLElement, id: string) {
  const found = store.getProposal(id);
  if (!found) {
    root.innerHTML = `<section class="page narrow empty"><h1>Idea not found</h1><a class="btn" href="#/ideas">Back to ideas</a></section>`;
    return;
  }

  let draft: Proposal = structuredClone(found);

  const paint = () => {
    const locked = draft.status !== 'draft';
    const dis = locked ? 'disabled' : '';
    const total = draft.shots.reduce((s, x) => s + (Number(x.durationSec) || 0), 0);
    const videoCount = store.get().videos.filter((v) => v.proposalId === draft.id).length;

    root.innerHTML = `
      <section class="page proposal">
        <a class="back muted" href="#/ideas">← All ideas</a>
        <div class="page-head">
          <div>
            <span class="chip">${esc(draft.templateLabel)}</span>
            <span class="badge ${draft.status}">${draft.status}</span>
            <h1>${esc(draft.title)}</h1>
          </div>
          <div class="actions">${actionButtons(draft, videoCount)}</div>
        </div>
        ${locked ? `<p class="notice">This proposal is approved and locked. Unlock it to make changes.</p>` : ''}

        <form id="proposal-form" class="stack">
          <fieldset class="card" ${dis}>
            <legend>1 · Concept</legend>
            <label>Title <input name="title" value="${esc(draft.title)}" /></label>
            <label>Angle <textarea name="angle" rows="2">${esc(draft.angle)}</textarea></label>
            <label>Why it works for your audience <textarea name="whyItWorks" rows="2">${esc(draft.whyItWorks)}</textarea></label>
          </fieldset>

          <fieldset class="card" ${dis}>
            <legend>2 · Format</legend>
            <div class="row four">
              <label>Platform <select name="platform">${options(PLATFORMS, draft.platform)}</select></label>
              <label>Length (s) <input name="lengthSec" type="number" min="5" max="180" value="${draft.lengthSec}" /></label>
              <label>Aspect ratio <select name="aspectRatio">${options(ASPECTS, draft.aspectRatio)}</select></label>
              <label>Base style <select name="style" data-repaint>${options(STYLES, draft.style)}</select></label>
            </div>
          </fieldset>

          <fieldset class="card" ${dis}>
            <legend>3 · Hook options</legend>
            <p class="muted small">The first 2 seconds. Variants can each test a different hook.</p>
            ${draft.hooks
              .map(
                (h, i) => `<label class="inline"><span class="letter">${LETTERS[i]}</span>
                  <input name="hook-${i}" value="${esc(h)}" /></label>`,
              )
              .join('')}
          </fieldset>

          <fieldset class="card" ${dis}>
            <legend>4 · Shot list</legend>
            <p class="muted small">Total ${total}s of ${draft.lengthSec}s target
              ${total !== draft.lengthSec ? `<span class="warn">(${total > draft.lengthSec ? '+' : ''}${total - draft.lengthSec}s)</span>` : '✓'}</p>
            <ol class="shots">
              ${draft.shots
                .map(
                  (s, i) => `
                <li class="shot">
                  <span class="shot-n">${i + 1}</span>
                  <div class="shot-fields">
                    <input name="shot-${i}-desc" placeholder="What happens on camera" value="${esc(s.description)}" />
                    <div class="row">
                      <input name="shot-${i}-text" placeholder="On-screen text" value="${esc(s.onScreenText)}" />
                      <input name="shot-${i}-dur" type="number" min="1" max="60" value="${s.durationSec}" class="dur" aria-label="Seconds" />
                    </div>
                  </div>
                  ${
                    locked
                      ? ''
                      : `<div class="shot-tools">
                    <button type="button" class="icon" data-action="up" data-i="${i}" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button>
                    <button type="button" class="icon" data-action="down" data-i="${i}" ${i === draft.shots.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
                    <button type="button" class="icon" data-action="remove" data-i="${i}" ${draft.shots.length <= 1 ? 'disabled' : ''} title="Remove">✕</button>
                  </div>`
                  }
                </li>`,
                )
                .join('')}
            </ol>
            ${locked ? '' : `<button type="button" class="btn small" data-action="add">+ Add shot</button>`}
          </fieldset>

          <fieldset class="card" ${dis}>
            <legend>5 · Caption &amp; CTA</legend>
            <label>Caption <textarea name="caption" rows="3">${esc(draft.caption)}</textarea></label>
            <div class="row">
              <label>Hashtags <input name="hashtags" value="${esc(draft.hashtags.join(' '))}" /></label>
              <label>Call to action <input name="cta" value="${esc(draft.cta)}" /></label>
            </div>
          </fieldset>

          <fieldset class="card" ${dis}>
            <legend>6 · Variants</legend>
            <div class="row">
              <label>Number of videos <input name="variantCount" type="number" min="1" max="5" value="${draft.variantCount}" data-repaint /></label>
              <label>Vary by <select name="variantAxis" data-repaint>${options(AXES, draft.variantAxis)}</select></label>
            </div>
            <ul class="variants">
              ${planVariants(draft)
                .map((v, i) => `<li><strong>Video ${i + 1}</strong> · ${esc(v.label)}<br><span class="muted">"${esc(v.hook)}"</span></li>`)
                .join('')}
            </ul>
          </fieldset>
        </form>

        <div class="actions footer">${actionButtons(draft, videoCount)}</div>
      </section>`;
  };

  /** Copy form values into the draft (only while editable). */
  const collect = () => {
    if (draft.status !== 'draft') return;
    const f = root.querySelector<HTMLFormElement>('#proposal-form')!;
    const val = (n: string) => (f.elements.namedItem(n) as HTMLInputElement | null)?.value ?? '';
    draft = {
      ...draft,
      title: val('title'),
      angle: val('angle'),
      whyItWorks: val('whyItWorks'),
      platform: val('platform') as Proposal['platform'],
      lengthSec: clamp(Number(val('lengthSec')), 5, 180),
      aspectRatio: val('aspectRatio') as Proposal['aspectRatio'],
      style: val('style'),
      hooks: draft.hooks.map((_, i) => val(`hook-${i}`)),
      shots: draft.shots.map((s, i) => ({
        ...s,
        description: val(`shot-${i}-desc`),
        onScreenText: val(`shot-${i}-text`),
        durationSec: clamp(Number(val(`shot-${i}-dur`)), 1, 60),
      })),
      caption: val('caption'),
      hashtags: val('hashtags')
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((t) => (t.startsWith('#') ? t : `#${t}`)),
      cta: val('cta'),
      variantCount: clamp(Number(val('variantCount')), 1, 5),
      variantAxis: val('variantAxis') as VariantAxis,
    };
  };

  const save = (patch: Partial<Proposal> = {}) => {
    collect();
    draft = { ...draft, ...patch };
    store.saveProposal(draft);
    paint();
  };

  root.onclick = (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-action]');
    if (!btn) return;
    const i = Number(btn.dataset.i);
    switch (btn.dataset.action) {
      case 'save':
        return save();
      case 'approve':
        return save({ status: 'approved' });
      case 'unlock':
        return save({ status: 'draft' });
      case 'generate':
        generateVideos(draft);
        location.hash = `#/library?idea=${draft.id}`;
        return;
      case 'add':
        collect();
        draft.shots.push({ id: uid('s'), description: '', onScreenText: '', durationSec: 5 });
        break;
      case 'remove':
        collect();
        draft.shots.splice(i, 1);
        break;
      case 'up':
      case 'down': {
        collect();
        const j = btn.dataset.action === 'up' ? i - 1 : i + 1;
        [draft.shots[i], draft.shots[j]] = [draft.shots[j], draft.shots[i]];
        break;
      }
      default:
        return;
    }
    paint();
  };

  // Refresh derived bits (variant preview, shot totals) when a relevant field is committed.
  root.onchange = (e) => {
    const t = e.target as HTMLElement;
    if (t.matches('[data-repaint], input[name$="-dur"], input[name="lengthSec"], input[name^="hook-"]')) {
      collect();
      paint();
    }
  };

  paint();
}

function actionButtons(p: Proposal, videoCount: number): string {
  if (p.status === 'draft') {
    return `<button class="btn" data-action="save">Save draft</button>
            <button class="btn primary" data-action="approve">Approve proposal</button>`;
  }
  return `<button class="btn" data-action="unlock">Unlock to edit</button>
          ${videoCount ? `<a class="btn" href="#/library?idea=${p.id}">View ${videoCount} videos</a>` : ''}
          <button class="btn primary" data-action="generate">Generate ${p.variantCount} video${p.variantCount > 1 ? 's' : ''}</button>`;
}

function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : min;
}
