import { NICHES } from '../generator';
import { store } from '../store';
import { esc } from '../util';

export function renderIdeas(root: HTMLElement) {
  const { profile, proposals, videos } = store.get();

  if (!profile) {
    root.innerHTML = `
      <section class="page narrow empty">
        <h1>Welcome to IRU</h1>
        <p class="muted">Set up your creator profile and IRU will suggest video ideas for your audience.</p>
        <a class="btn primary" href="#/profile">Create profile</a>
      </section>`;
    return;
  }

  const niche = NICHES.find((n) => n.id === profile.niche)?.label ?? profile.niche;

  root.innerHTML = `
    <section class="page">
      <div class="page-head">
        <div>
          <h1>Video ideas</h1>
          <p class="muted">For ${esc(profile.name)} · ${esc(niche)} · ${esc(profile.tone)} tone</p>
        </div>
        <a class="btn" href="#/profile">Edit profile</a>
      </div>
      <div class="grid">
        ${proposals
          .map((p) => {
            const vids = videos.filter((v) => v.proposalId === p.id);
            const approved = vids.filter((v) => v.review === 'approved').length;
            return `
              <a class="card idea" href="#/proposal/${p.id}">
                <div class="idea-top">
                  <span class="chip">${esc(p.templateLabel)}</span>
                  <span class="badge ${p.status}">${p.status}</span>
                </div>
                <h3>${esc(p.title)}</h3>
                <p class="muted">${esc(p.angle)}</p>
                <div class="idea-foot muted small">
                  <span>${esc(p.platform)} · ${p.lengthSec}s</span>
                  <span>${vids.length ? `${vids.length} videos · ${approved} approved` : `${p.variantCount} variants planned`}</span>
                </div>
              </a>`;
          })
          .join('')}
      </div>
    </section>`;
}
