import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import './style.css';
import { errorView, toast } from './ui';
import { renderCreate } from './views/create';
import { renderDone } from './views/done';
import { navHtml, renderHome } from './views/home';
import { renderPublish } from './views/publish';
import { renderScript } from './views/script';

/**
 * Hash router for the mobile flow (Figma: UGC Platform for Coaches — UI):
 *   #/                 Home
 *   #/create           New video, step 1   (?idea=<id> pre-fills the topic)
 *   #/script/:id       Script, step 2
 *   #/publish/:id      Post it, step 3 (also "Edit" for scheduled posts)
 *   #/done/:id         Scheduled
 */

const screen = document.getElementById('screen')!;
const nav = document.getElementById('nav')!;
let cleanup: (() => void) | void;
let token = 0;

async function route() {
  const mine = ++token;
  cleanup?.();
  cleanup = undefined;
  screen.onclick = screen.oninput = screen.onchange = null;

  const [path, query = ''] = (location.hash.slice(1) || '/').split('?');
  const [, page = '', id = ''] = path.split('/');
  const params = new URLSearchParams(query);

  nav.innerHTML = page === '' ? navHtml() : '';
  screen.dataset.page = page || 'home';
  screen.scrollTop = 0;

  try {
    let result: (() => void) | void;
    if (page === 'create') result = await renderCreate(screen, params);
    else if (page === 'script' && id) result = await renderScript(screen, id);
    else if (page === 'publish' && id) result = await renderPublish(screen, id);
    else if (page === 'done' && id) result = await renderDone(screen, id);
    else result = await renderHome(screen);
    // A newer navigation started while this one was loading.
    if (mine !== token) result?.();
    else cleanup = result;
  } catch (err) {
    if (mine !== token) return;
    const msg = (err as Error).message;
    screen.innerHTML = errorView(
      msg.includes('Failed to fetch') || msg.includes('(5') ? "Can't reach the IRU server. Is it running? (npm run dev in server/)" : msg,
    );
  }
}

nav.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  if (el.dataset.action === 'calendar') document.getElementById('scheduled')?.scrollIntoView({ behavior: 'smooth' });
  else toast(`${el.dataset.label ?? 'That'} isn't in this prototype yet`);
});

// "Coming soon" buttons inside screens.
screen.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action="soon"]');
  if (el) toast(`${el.dataset.label ?? 'That'} isn't in this prototype yet`);
});

window.addEventListener('hashchange', route);
route();
