import { api } from '../api';
import { dayLabel, timeLabel } from '../format';
import { background, esc, icon, toast } from '../ui';
import { platformNames, type AppState, type Idea } from '../../../server/shared';

/** Figma: "Mobile · Home" */

const CARD_STYLES = [
  { card: 'idea-card--accent', btn: 'round-btn--ink', plus: 'icon-plus-white' },
  { card: 'idea-card--ink', btn: 'round-btn--accent', plus: 'icon-plus-dark' },
  { card: 'idea-card--surface', btn: 'round-btn--ink', plus: 'icon-plus-white' },
];

function ideaCard(idea: Idea, i: number): string {
  const s = CARD_STYLES[i % CARD_STYLES.length];
  return `<article class="idea-card ${s.card}">
    <p class="idea-question">“${esc(idea.question)}”</p>
    <footer class="idea-footer">
      <span class="idea-count">Asked ${idea.askedCount} ${idea.askedCount === 1 ? 'time' : 'times'}</span>
      <a class="round-btn ${s.btn}" href="#/create?idea=${encodeURIComponent(idea.id)}" aria-label="Make a video about this">${icon(s.plus, 16)}</a>
    </footer>
  </article>`;
}

function scheduledRows(state: AppState): string {
  if (!state.scheduled.length) {
    return `<div class="empty">Nothing scheduled yet. Tap + to make your first video.</div>`;
  }
  return state.scheduled
    .map(
      (d) => `<div class="mobile-row">
        <div class="row-thumb">${icon('icon-play-white-sm', 14)}</div>
        <div class="row-text">
          <p class="row-title">${esc(d.topic)}</p>
          <p class="row-meta">${esc(dayLabel(d.scheduledAt))}, ${esc(timeLabel(d.scheduledAt))} · ${esc(platformNames(d.platforms).join(', '))}</p>
        </div>
        <a class="pill pill--accent" href="#/publish/${d.id}">Edit</a>
      </div>`,
    )
    .join('');
}

export function navHtml(): string {
  return `<nav class="bottom-nav" aria-label="Main">
    <a class="nav-home" href="#/" aria-current="page">${icon('icon-nav-home', 20)}<span>Home</span></a>
    <button class="nav-btn" data-action="calendar" aria-label="Calendar">${icon('icon-nav-calendar', 22)}</button>
    <a class="nav-new" href="#/create" aria-label="New video">${icon('icon-nav-plus', 24)}</a>
    <button class="nav-btn" data-action="soon" data-label="Results" aria-label="Results">${icon('icon-nav-results', 22)}</button>
    <button class="nav-btn" data-action="soon" data-label="Profile" aria-label="Profile">${icon('icon-nav-profile', 22)}</button>
  </nav>`;
}

export async function renderHome(root: HTMLElement) {
  const state = await api.state();
  const count = state.scheduled.length;

  root.innerHTML = `${background('home')}
  <div class="content content--home">
    <header class="topbar">
      <div class="menu-wrap">
        <button class="circle-btn" data-action="menu" aria-label="Menu" aria-expanded="false">${icon('icon-menu', 20)}</button>
        <div class="menu" hidden>
          <button data-action="reset">Reset demo data</button>
          <p class="menu-note">Scripts: ${state.scriptWriter === 'llm' ? 'AI' : 'templates'} · Renders: ${state.renderMode === 'pipeline' ? 'pipeline' : 'mock'}</p>
        </div>
      </div>
      <h1 class="topbar-title">Home</h1>
      <button class="circle-btn" data-action="soon" data-label="Notifications" aria-label="Notifications">${icon('icon-bell', 20)}</button>
      <button class="circle-btn" data-action="soon" data-label="Search" aria-label="Search">${icon('icon-search', 20)}</button>
    </header>

    <div class="greeting">
      <p class="hello">Hi, ${esc(state.creator.name)}.</p>
      <h2 class="heading">This week's content</h2>
    </div>

    <div class="section-head">
      <h3>Ideas from your clients</h3>
      ${state.ideas.length > 2 ? `<button class="text-btn" data-action="view-all">View all</button>` : ''}
    </div>
    ${
      state.ideas.length
        ? `<div class="ideas">${state.ideas.map(ideaCard).join('')}</div>`
        : `<div class="empty">No client questions yet. When clients text you questions, they show up here.</div>`
    }

    <div class="section-head" id="scheduled">
      <h3>Scheduled</h3>
      <span class="section-meta">${count} ${count === 1 ? 'video' : 'videos'}</span>
    </div>
    <div class="rows">${scheduledRows(state)}</div>
  </div>`;

  root.onclick = async (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'view-all') {
      const ideas = root.querySelector('.ideas')!;
      const expanded = ideas.classList.toggle('ideas--all');
      el.textContent = expanded ? 'Show less' : 'View all';
    } else if (action === 'menu') {
      const menu = root.querySelector<HTMLElement>('.menu')!;
      menu.hidden = !menu.hidden;
      el.setAttribute('aria-expanded', String(!menu.hidden));
    } else if (action === 'reset') {
      await api.reset();
      toast('Demo data reset');
      renderHome(root);
    }
  };
}
