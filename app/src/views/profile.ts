import { NICHES, TONES, generateIdeas } from '../generator';
import { store } from '../store';
import type { NicheId, Profile, Tone } from '../types';
import { esc, options } from '../util';

const DEFAULTS: Profile = { name: '', niche: 'strength', tone: 'educational', audience: '', product: '' };

export function renderProfile(root: HTMLElement) {
  const existing = store.get().profile;
  const p = existing ?? DEFAULTS;

  root.innerHTML = `
    <section class="page narrow">
      <h1>Creator profile</h1>
      <p class="muted">Tell IRU who you are and who you make content for. Ideas are tailored to this.</p>
      <form id="profile-form" class="card form">
        <label>Name or handle
          <input name="name" required placeholder="@samlifts" value="${esc(p.name)}" />
        </label>
        <div class="row">
          <label>Niche <select name="niche">${options(NICHES, p.niche)}</select></label>
          <label>Tone <select name="tone">${options(TONES, p.tone)}</select></label>
        </div>
        <label>Who's your audience?
          <input name="audience" placeholder="Busy women in their 30s getting into lifting" value="${esc(p.audience)}" />
        </label>
        <label>Product or link to promote <span class="muted">(optional)</span>
          <input name="product" placeholder="My 12-week program" value="${esc(p.product)}" />
        </label>
        <div class="actions">
          <button class="btn primary" type="submit">${existing ? 'Save & refresh ideas' : 'Generate video ideas'}</button>
        </div>
        ${existing ? '<p class="muted small">Refreshing replaces draft ideas. Approved and generated ideas are kept.</p>' : ''}
      </form>
      <p class="muted small reset"><button class="link" id="reset" type="button">Reset prototype data</button></p>
    </section>`;

  const form = root.querySelector<HTMLFormElement>('#profile-form')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const profile: Profile = {
      name: String(fd.get('name')).trim(),
      niche: fd.get('niche') as NicheId,
      tone: fd.get('tone') as Tone,
      audience: String(fd.get('audience')).trim(),
      product: String(fd.get('product')).trim(),
    };
    store.setProfile(profile);
    store.replaceDraftIdeas(generateIdeas(profile));
    location.hash = '#/ideas';
  });

  root.querySelector('#reset')!.addEventListener('click', () => {
    if (confirm('Delete the profile, all ideas and all videos?')) {
      store.reset();
      location.hash = '#/profile';
      renderProfile(root);
    }
  });
}
