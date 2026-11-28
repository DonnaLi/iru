import { regenerateVideo } from '../generate';
import { pipelineMode } from '../pipeline/client';
import { store } from '../store';
import type { Video } from '../types';
import { esc } from '../util';

const STATUS_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'rendering', label: 'Rendering' },
  { id: 'review', label: 'Needs review' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'failed', label: 'Failed' },
] as const;

type Filter = (typeof STATUS_FILTERS)[number]['id'];

function matches(v: Video, f: Filter): boolean {
  switch (f) {
    case 'all':
      return true;
    case 'rendering':
      return v.status === 'submitting' || v.status === 'queued' || v.status === 'rendering';
    case 'review':
      return v.status === 'done' && v.review === 'pending';
    case 'approved':
    case 'rejected':
      return v.review === f;
    case 'failed':
      return v.status === 'failed';
  }
}

export function renderLibrary(root: HTMLElement, params: URLSearchParams) {
  const { proposals, videos } = store.get();
  const ideaFilter = params.get('idea') ?? 'all';
  const statusFilter = (params.get('status') ?? 'all') as Filter;

  const groups = proposals
    .filter((p) => ideaFilter === 'all' || p.id === ideaFilter)
    .map((p) => ({
      p,
      vids: videos
        .filter((v) => v.proposalId === p.id && matches(v, statusFilter))
        .sort((a, b) => a.createdAt - b.createdAt || a.variantIndex - b.variantIndex),
    }))
    .filter((g) => g.vids.length);

  const withVideos = proposals.filter((p) => videos.some((v) => v.proposalId === p.id));

  root.innerHTML = `
    <section class="page">
      <div class="page-head">
        <div>
          <h1>Library</h1>
          <p class="muted">${videos.length} videos · pipeline: <span class="chip ${pipelineMode}">${pipelineMode}</span></p>
        </div>
        <div class="row filters">
          <label>Idea
            <select id="f-idea">
              <option value="all">All ideas</option>
              ${withVideos.map((p) => `<option value="${p.id}"${p.id === ideaFilter ? ' selected' : ''}>${esc(p.title)}</option>`).join('')}
            </select>
          </label>
          <label>Status
            <select id="f-status">
              ${STATUS_FILTERS.map((s) => `<option value="${s.id}"${s.id === statusFilter ? ' selected' : ''}>${s.label}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>

      ${
        groups.length === 0
          ? `<div class="card empty"><p class="muted">${videos.length ? 'No videos match these filters.' : 'No videos yet. Approve a proposal and generate videos to fill your library.'}</p>
             <a class="btn" href="#/ideas">Go to ideas</a></div>`
          : groups
              .map(
                ({ p, vids }) => `
          <div class="group">
            <div class="group-head">
              <h2>${esc(p.title)}</h2>
              <a class="muted small" href="#/proposal/${p.id}">Open proposal →</a>
            </div>
            <div class="grid videos">${vids.map(videoCard).join('')}</div>
          </div>`,
              )
              .join('')
      }
    </section>`;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === 'all') next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    location.hash = `#/library${qs ? `?${qs}` : ''}`;
  };
  root.querySelector<HTMLSelectElement>('#f-idea')!.onchange = (e) => setParam('idea', (e.target as HTMLSelectElement).value);
  root.querySelector<HTMLSelectElement>('#f-status')!.onchange = (e) => setParam('status', (e.target as HTMLSelectElement).value);

  root.onclick = (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-video]');
    if (!btn) return;
    const video = store.get().videos.find((v) => v.id === btn.dataset.video);
    if (!video) return;
    if (btn.dataset.action === 'approve') store.updateVideo(video.id, { review: 'approved' });
    if (btn.dataset.action === 'reject') store.updateVideo(video.id, { review: 'rejected' });
    if (btn.dataset.action === 'regenerate') regenerateVideo(video);
  };
}

function videoCard(v: Video): string {
  const ratio = v.request.format.aspectRatio.replace(':', '/');
  const busy = v.status === 'submitting' || v.status === 'queued' || v.status === 'rendering';

  const media =
    v.status === 'done' && v.videoUrl
      ? `<video src="${esc(v.videoUrl)}" muted loop playsinline controls preload="metadata"></video>
         <div class="overlay">${esc(v.request.hook)}</div>`
      : v.status === 'failed'
        ? `<div class="placeholder failed">Render failed<br><span class="small">${esc(v.error ?? '')}</span></div>`
        : `<div class="placeholder"><span class="spinner"></span>${v.status === 'rendering' ? 'Rendering…' : v.status === 'queued' ? 'Queued…' : 'Submitting…'}</div>`;

  return `
    <article class="card video ${v.review}">
      <div class="media" style="aspect-ratio:${ratio}">${media}</div>
      <div class="video-meta">
        <div class="video-title">
          <strong>Video ${v.variantIndex + 1}</strong>
          ${v.review !== 'pending' ? `<span class="badge ${v.review}">${v.review}</span>` : ''}
        </div>
        <div class="muted small">${esc(v.variantLabel)}</div>
      </div>
      <div class="actions">
        <button class="btn small" data-video="${v.id}" data-action="approve" ${v.status !== 'done' || v.review === 'approved' ? 'disabled' : ''}>Approve</button>
        <button class="btn small" data-video="${v.id}" data-action="reject" ${v.status !== 'done' || v.review === 'rejected' ? 'disabled' : ''}>Reject</button>
        <button class="btn small" data-video="${v.id}" data-action="regenerate" ${busy ? 'disabled' : ''}>Regenerate</button>
      </div>
    </article>`;
}
