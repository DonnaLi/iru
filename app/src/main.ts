import './style.css';
import { startPolling } from './generate';
import { store } from './store';
import { renderIdeas } from './views/ideas';
import { renderLibrary } from './views/library';
import { renderProfile } from './views/profile';
import { renderProposal } from './views/proposal';

const app = document.getElementById('app')!;
const nav = document.getElementById('nav')!;

interface Route {
  page: 'profile' | 'ideas' | 'proposal' | 'library';
  id?: string;
  params: URLSearchParams;
}

function parse(): Route {
  const [path, query = ''] = (location.hash.slice(1) || '/ideas').split('?');
  const [, page, id] = path.split('/');
  const params = new URLSearchParams(query);
  if (page === 'profile' || page === 'library') return { page, params };
  if (page === 'proposal' && id) return { page, id, params };
  return { page: 'ideas', params };
}

function renderNav(route: Route) {
  const { proposals, videos } = store.get();
  const toReview = videos.filter((v) => v.status === 'done' && v.review === 'pending').length;
  const link = (href: string, label: string, active: boolean, count?: number) =>
    `<a href="${href}" class="${active ? 'active' : ''}">${label}${count ? ` <span class="count">${count}</span>` : ''}</a>`;
  nav.innerHTML = [
    link('#/profile', 'Profile', route.page === 'profile'),
    link('#/ideas', 'Ideas', route.page === 'ideas' || route.page === 'proposal', proposals.length),
    link('#/library', 'Library', route.page === 'library', toReview),
  ].join('');
}

function render() {
  const route = parse();
  renderNav(route);
  app.onclick = app.oninput = app.onchange = null;
  if (route.page === 'profile') renderProfile(app);
  else if (route.page === 'proposal') renderProposal(app, route.id!);
  else if (route.page === 'library') renderLibrary(app, route.params);
  else renderIdeas(app);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);

// Keep nav counts and the library live as renders progress.
// Other pages are not re-rendered so in-progress form edits aren't lost.
store.subscribe(() => {
  const route = parse();
  renderNav(route);
  if (route.page === 'library') {
    const y = window.scrollY;
    renderLibrary(app, route.params);
    window.scrollTo(0, y);
  }
});

startPolling();
render();
