import { api } from '../api';
import { toLocalInput, whenLabel } from '../format';
import { aiBadge, background, esc, icon, inFlight, renderTile, toast, topBar } from '../ui';
import { PLATFORMS, type Draft, type PlatformId } from '../../../server/shared';

/** Figma: "Mobile · Publish" (step 3 of 3). Also used to edit a scheduled post. */

export async function renderPublish(root: HTMLElement, id: string): Promise<() => void> {
  let draft = await api.draft(id);
  let poll: number | undefined;
  const editingScheduled = draft.status === 'scheduled';

  const thumb = () => `${aiBadge(draft, true)}${renderTile(draft.render, 'Render video')}`;

  const whenRow = () => `
    ${icon('icon-clock', 18)}
    <span class="when-value">${esc(whenLabel(draft.scheduledAt))}</span>
    ${draft.scheduledAt === draft.suggestedAt ? `<span class="tag tag--accent">Your best time</span>` : ''}`;

  root.innerHTML = `${background('publish')}
  <div class="content content--publish">
    ${topBar({ back: editingScheduled ? '#/' : `#/script/${id}`, title: editingScheduled ? 'Edit post' : 'Post it', step: editingScheduled ? '' : 'Step 3 of 3' })}

    <div class="caption-row">
      <div class="thumb">${thumb()}</div>
      <div class="caption">
        <label class="caption-label" for="caption">Caption</label>
        <textarea id="caption" class="caption-input" maxlength="2200">${esc(draft.caption)}</textarea>
      </div>
    </div>

    <section class="group group--tight">
      <label class="label" for="link">Where should viewers go?</label>
      <div class="field field--icon">${icon('icon-link', 18)}<input id="link" autocomplete="url" placeholder="Book a free call · [your booking link]" value="${esc(draft.link)}" /></div>
      <p class="hint">We count calls booked from this link, so you see which videos bring clients.</p>
    </section>

    <section class="group group--tight">
      <h2 class="label">Post to</h2>
      <div class="platforms">
        ${PLATFORMS.map((p) => {
          const on = draft.platforms.includes(p.id);
          return `<button class="platform${on ? ' is-selected' : ''}" aria-pressed="${on}" data-platform="${p.id}">${on ? icon('icon-check-white', 14) : ''}<span>${p.name}</span></button>`;
        }).join('')}
      </div>
    </section>

    <section class="group group--tight">
      <h2 class="label">When</h2>
      <label class="field field--icon when">${whenRow()}<input id="when" type="datetime-local" value="${toLocalInput(draft.scheduledAt)}" aria-label="Post time" /></label>
    </section>

    ${
      draft.presenter === 'self'
        ? ''
        : `<div class="note">${icon('icon-lock', 18)}<p>“Made with AI” label is always on. ${
            draft.presenter === 'ai-twin' ? 'Your AI twin is built from your own recording, and only you can use it.' : 'The AI host is clearly labelled as AI in every post.'
          }</p></div>`
    }

    <div class="spacer"></div>
    <button class="cta cta--accent" data-action="schedule">${editingScheduled ? 'Save changes' : 'Schedule video'}</button>
  </div>`;

  const refreshThumb = () => {
    root.querySelector('.thumb')!.innerHTML = thumb();
  };

  const watchRender = () => {
    window.clearInterval(poll);
    if (!inFlight(draft.render)) return;
    poll = window.setInterval(async () => {
      try {
        draft = { ...draft, render: (await api.draft(id)).render };
        refreshThumb();
        if (!inFlight(draft.render)) window.clearInterval(poll);
      } catch {
        /* try again next tick */
      }
    }, 1500);
  };
  watchRender();

  const save = async (patch: Parameters<typeof api.update>[1]) => {
    try {
      draft = { ...(await api.update(id, patch)), render: draft.render };
    } catch (err) {
      toast((err as Error).message);
    }
  };

  root.onchange = async (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'caption') save({ caption: t.value });
    if (t.id === 'link') save({ link: t.value });
    if (t.id === 'when' && t.value) {
      await save({ scheduledAt: new Date(t.value).toISOString() });
      const label = root.querySelector('.when')!;
      label.querySelectorAll(':scope > :not(input)').forEach((n) => n.remove());
      label.insertAdjacentHTML('afterbegin', whenRow());
      t.value = toLocalInput(draft.scheduledAt);
    }
  };

  root.onclick = async (e) => {
    const target = e.target as HTMLElement;
    if (target.closest('.when') && !(target instanceof HTMLInputElement)) {
      const input = root.querySelector<HTMLInputElement>('#when')!;
      try {
        input.showPicker();
      } catch {
        input.focus();
      }
      return;
    }
    const el = target.closest<HTMLElement>('button');
    if (!el) return;
    try {
      if (el.dataset.platform) {
        const p = el.dataset.platform as PlatformId;
        const next = draft.platforms.includes(p) ? draft.platforms.filter((x) => x !== p) : [...draft.platforms, p];
        if (!next.length) return toast('Pick at least one platform');
        await save({ platforms: next });
        const on = draft.platforms.includes(p);
        el.classList.toggle('is-selected', on);
        el.setAttribute('aria-pressed', String(on));
        el.innerHTML = `${on ? icon('icon-check-white', 14) : ''}<span>${PLATFORMS.find((x) => x.id === p)!.name}</span>`;
      } else if (el.dataset.action === 'render') {
        draft = await api.render(id);
        refreshThumb();
        watchRender();
      } else if (el.dataset.action === 'play') {
        const v = root.querySelector<HTMLVideoElement>('.tile-video');
        if (v) v.paused ? v.play() : v.pause();
      } else if (el.dataset.action === 'schedule') {
        el.setAttribute('disabled', '');
        const caption = root.querySelector<HTMLTextAreaElement>('#caption')!.value;
        const link = root.querySelector<HTMLInputElement>('#link')!.value;
        await api.update(id, { caption, link });
        const d: Draft = await api.schedule(id, draft.scheduledAt);
        location.hash = editingScheduled ? '#/' : `#/done/${d.id}`;
        if (editingScheduled) toast('Changes saved');
      }
    } catch (err) {
      el.removeAttribute('disabled');
      toast((err as Error).message);
    }
  };

  return () => window.clearInterval(poll);
}
