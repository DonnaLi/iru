import { api } from '../api';
import { postingPhrase, timeLabel } from '../format';
import { background, esc, icon } from '../ui';
import { platformNames } from '../../../server/shared';

/** Figma: "Mobile · Scheduled" */

export async function renderDone(root: HTMLElement, id: string) {
  const d = await api.draft(id);
  const tags = platformNames(d.platforms).map((p) => `<span class="tag tag--dark">${esc(p)}</span>`);
  if (d.link.trim()) tags.push(`<span class="tag tag--accent">Book-a-call link</span>`);

  root.innerHTML = `${background('done')}
  <div class="content content--done">
    <div class="done-top"></div>
    <div class="success">${icon('icon-check-accent', 40)}</div>
    <section class="result">
      <h1 class="result-heading">Scheduled for ${esc(timeLabel(d.scheduledAt))}</h1>
      <p class="result-sub">${esc(postingPhrase(d.scheduledAt))} We'll let you know when someone books a call from this video.</p>
      <div class="summary">
        <div class="summary-thumb">${icon('icon-play-white-16', 16)}</div>
        <div class="summary-text">
          <p class="summary-title">${esc(d.topic)}</p>
          <div class="tags">${tags.join('')}</div>
        </div>
      </div>
    </section>
    <div class="spacer"></div>
    <a class="cta cta--ink" href="#/create">${icon('icon-sparkle-white', 18)}<span>Make another video</span></a>
    <a class="cta cta--outline" href="#/">Back to home</a>
  </div>`;
}
