import { api } from '../api';
import { background, esc, icon, toast, topBar } from '../ui';
import { FORMATS, PRESENTERS, type FormatId, type Idea, type PresenterId } from '../../../server/shared';

/** Figma: "Mobile · Create" (step 1 of 3) */

interface Form {
  format: FormatId;
  topic: string;
  presenter: PresenterId;
  ideaId?: string;
}

const blank = (): Form => ({ format: 'exercise-demo', topic: '', presenter: 'ai-twin' });

/**
 * #/create            fresh form
 * #/create?idea=<id>  topic from a client question
 * #/create?draft=<id> back from the script screen: keep the earlier choices
 */
export async function renderCreate(root: HTMLElement, params: URLSearchParams) {
  const draftId = params.get('draft');
  const [state, prev] = await Promise.all([api.state(), draftId ? api.draft(draftId).catch(() => undefined) : undefined]);
  const idea = state.ideas.find((i) => i.id === params.get('idea'));

  let form = blank();
  if (prev) form = { format: prev.format, topic: prev.topic, presenter: prev.presenter, ideaId: prev.ideaId };
  else if (idea) form = { ...form, topic: idea.question, ideaId: idea.id, format: 'quick-tip' };

  const draw = () => {
    root.innerHTML = `${background('create')}
    <div class="content content--create">
      ${topBar({ back: '#/', title: 'New video', step: 'Step 1 of 3' })}

      <section class="group group--format">
        <h2 class="label">What kind of video?</h2>
        <div class="format-grid" role="radiogroup" aria-label="Video format">
          ${FORMATS.map(
            (f) => `<button class="format-card${f.id === form.format ? ' is-selected' : ''}" role="radio" aria-checked="${f.id === form.format}" data-format="${f.id}">
              ${icon(f.id === form.format ? 'dot-selected' : 'dot-unselected', 10)}
              <span class="format-name">${esc(f.name)}</span>
              <span class="format-desc">${esc(f.description)}</span>
            </button>`,
          ).join('')}
        </div>
      </section>

      <section class="group">
        <label class="label" for="topic">What's it about?</label>
        <input id="topic" class="field" autocomplete="off" maxlength="200" placeholder="3 hinge mistakes killing your deadlift" value="${esc(form.topic)}" />
        <button class="suggestion" data-action="ideas" aria-expanded="false">${icon('icon-sparkle-muted', 14)}<span>Or pick an idea your clients keep asking about</span></button>
        <div class="idea-chips" hidden>
          ${state.ideas
            .map((i: Idea) => `<button class="chip${i.id === form.ideaId ? ' is-selected' : ''}" data-idea="${i.id}">${esc(i.question)} <span>${i.askedCount}×</span></button>`)
            .join('')}
        </div>
      </section>

      <section class="group">
        <h2 class="label">Who's on camera?</h2>
        <div class="options" role="radiogroup" aria-label="Presenter">
          ${PRESENTERS.map(
            (p) => `<button class="option${p.id === form.presenter ? ' is-selected' : ''}" role="radio" aria-checked="${p.id === form.presenter}" data-presenter="${p.id}">
              ${icon(p.id === form.presenter ? 'radio-on' : 'radio-off', 20)}
              <span class="option-text"><span class="option-name">${esc(p.name)}</span><span class="option-desc">${esc(p.description)}</span></span>
            </button>`,
          ).join('')}
        </div>
      </section>

      <div class="spacer"></div>
      <button class="cta cta--ink" data-action="write">${icon('icon-sparkle-white', 18)}<span>Write my script</span></button>
    </div>`;
  };

  draw();

  root.oninput = (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'topic') form = { ...form, topic: t.value, ideaId: undefined };
  };

  root.onclick = async (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!el) return;
    if (el.dataset.format) {
      form.format = el.dataset.format as FormatId;
      draw();
    } else if (el.dataset.presenter) {
      form.presenter = el.dataset.presenter as PresenterId;
      draw();
    } else if (el.dataset.idea) {
      const i = state.ideas.find((x) => x.id === el.dataset.idea);
      if (i) form = { ...form, topic: i.question, ideaId: i.id };
      draw();
    } else if (el.dataset.action === 'ideas') {
      const chips = root.querySelector<HTMLElement>('.idea-chips')!;
      chips.hidden = !chips.hidden;
      el.setAttribute('aria-expanded', String(!chips.hidden));
    } else if (el.dataset.action === 'write') {
      const topic = form.topic.trim();
      if (!topic) {
        const input = root.querySelector<HTMLInputElement>('#topic')!;
        input.focus();
        input.classList.add('field--error');
        toast('Add a topic first, or pick a client idea');
        return;
      }
      el.setAttribute('disabled', '');
      el.querySelector('span')!.textContent = 'Writing your script…';
      try {
        const draft = await api.createDraft({ format: form.format, topic, presenter: form.presenter, ideaId: form.ideaId });
        location.hash = `#/script/${draft.id}`;
      } catch (err) {
        toast((err as Error).message);
        el.removeAttribute('disabled');
        el.querySelector('span')!.textContent = 'Write my script';
      }
    }
  };
}
