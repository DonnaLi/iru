import { api } from '../api';
import { aiBadge, background, esc, icon, inFlight, renderTile, toast, topBar } from '../ui';
import { formatDuration, formatName, timings, type Draft, type Script } from '../../../server/shared';

/** Figma: "Mobile · Script" (step 2 of 3) */

const sec = ([a, b]: readonly [number, number]) => `${a}–${b}s`;

export async function renderScript(root: HTMLElement, id: string): Promise<() => void> {
  let draft = await api.draft(id);
  let editing = false;
  let poll: number | undefined;

  const tile = () => `${aiBadge(draft)}${renderTile(draft.render)}<p class="tile-caption">${esc(draft.script.overlay)}</p>`;

  const section = (key: keyof Omit<Script, 'overlay'>, label: string, extra = '') => {
    const text = draft.script[key];
    return `<section class="script-card script-card--${key}">
      <header class="script-head"><span class="script-label">${label}</span>${extra}</header>
      ${
        editing
          ? `<textarea class="script-edit" data-key="${key}" rows="3" aria-label="${esc(label)}">${esc(text)}</textarea>`
          : `<p class="script-body">“${esc(text)}”</p>`
      }
    </section>`;
  };

  const draw = () => {
    const t = timings(draft.script);
    root.innerHTML = `${background('script')}
    <div class="content content--script">
      ${topBar({ back: `#/create?draft=${id}`, title: 'Script', step: 'Step 2 of 3' })}

      <div class="preview">
        <div class="video-tile">${tile()}</div>
        <div class="details">
          <p class="details-meta">${esc(formatName(draft.format))} · ${formatDuration(t.total)}</p>
          <p class="details-title">${esc(draft.topic)}</p>
          <div class="spacer"></div>
          <p class="details-label">Voice</p>
          <div class="segmented" role="radiogroup" aria-label="Voice">
            <button class="${draft.voice === 'mine' ? 'is-selected' : ''}" role="radio" aria-checked="${draft.voice === 'mine'}" data-voice="mine">My voice</button>
            <button class="${draft.voice === 'ai' ? 'is-selected' : ''}" role="radio" aria-checked="${draft.voice === 'ai'}" data-voice="ai">AI voice</button>
          </div>
        </div>
      </div>

      ${section('hook', `HOOK  (${sec(t.hook)})`, editing ? '' : `<button class="new-hook" data-action="hook">${icon('icon-refresh', 14)}<span>New hook</span></button>`)}
      ${section('teach', `TEACH · ${sec(t.teach)}`)}
      ${section('cta', `CALL TO ACTION · ${sec(t.cta)}`)}

      <div class="spacer"></div>
      <div class="actions">
        <button class="cta cta--outline" data-action="edit">${editing ? 'Save' : 'Edit'}</button>
        <button class="cta cta--ink cta--grow" data-action="make">${icon('icon-sparkle-white', 18)}<span>Make video</span></button>
      </div>
    </div>`;
    root.querySelectorAll<HTMLTextAreaElement>('.script-edit').forEach(autosize);
  };

  const refreshTile = () => {
    const el = root.querySelector('.video-tile');
    if (el) el.innerHTML = tile();
  };

  const watchRender = () => {
    window.clearInterval(poll);
    if (!inFlight(draft.render)) return;
    poll = window.setInterval(async () => {
      try {
        draft = { ...draft, render: (await api.draft(id)).render };
        refreshTile();
        if (!inFlight(draft.render)) window.clearInterval(poll);
      } catch {
        /* try again next tick */
      }
    }, 1500);
  };

  const saveEdits = async () => {
    const script = { ...draft.script };
    root.querySelectorAll<HTMLTextAreaElement>('.script-edit').forEach((ta) => {
      script[ta.dataset.key as keyof Script] = ta.value.replace(/^[“"]|[”"]$/g, '').trim();
    });
    draft = await api.update(id, { script });
  };

  draw();
  watchRender();

  root.oninput = (e) => {
    const t = e.target as HTMLTextAreaElement;
    if (t.classList.contains('script-edit')) autosize(t);
  };

  root.onclick = async (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el) return;
    try {
      if (el.dataset.voice) {
        draft = await api.update(id, { voice: el.dataset.voice as Draft['voice'] });
        draw();
      } else if (el.dataset.action === 'hook') {
        draft = await api.newHook(id);
        draw();
      } else if (el.dataset.action === 'edit') {
        if (editing) await saveEdits();
        editing = !editing;
        draw();
        if (editing) root.querySelector<HTMLTextAreaElement>('.script-edit')?.focus();
      } else if (el.dataset.action === 'render') {
        draft = await api.render(id);
        refreshTile();
        watchRender();
      } else if (el.dataset.action === 'play') {
        const video = root.querySelector<HTMLVideoElement>('.tile-video');
        if (!video) return;
        if (video.paused) {
          video.muted = false;
          await video.play().catch(() => video.play());
          el.classList.add('is-playing');
        } else {
          video.pause();
          el.classList.remove('is-playing');
        }
      } else if (el.dataset.action === 'make') {
        el.setAttribute('disabled', '');
        if (editing) {
          await saveEdits();
          editing = false;
        }
        await api.render(id);
        location.hash = `#/publish/${id}`;
      }
    } catch (err) {
      el.removeAttribute('disabled');
      toast((err as Error).message);
    }
  };

  return () => window.clearInterval(poll);
}

function autosize(ta: HTMLTextAreaElement) {
  ta.style.height = 'auto';
  ta.style.height = `${ta.scrollHeight}px`;
}
